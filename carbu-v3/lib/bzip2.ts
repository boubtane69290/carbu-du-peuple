// Décompression bzip2 : le fichier d'OpenStreetMap France n'existe que dans ce format, que Node ne lit pas.

/** Lève une erreur si le fichier est abîmé ou dépasse `max` octets une fois décompressé. */
export function decompresserBz2(src: Uint8Array, max: number): Uint8Array {
  let pos = 0;
  let tampon = 0;
  let reste = 0;
  const bits = (n: number): number => {
    let v = 0;
    while (n > 0) {
      if (reste === 0) {
        if (pos >= src.length) throw new Error("bz2 : fichier coupé");
        tampon = src[pos++];
        reste = 8;
      }
      const k = Math.min(n, reste);
      v = v * 2 ** k + ((tampon >> (reste - k)) & ((1 << k) - 1));
      reste -= k;
      n -= k;
    }
    return v;
  };
  let sortie = new Uint8Array(Math.min(max, src.length * 12 + 1024));
  let taille = 0;
  const ecrire = (o: number, fois: number) => {
    if (taille + fois > sortie.length) {
      if (taille + fois > max) throw new Error("bz2 : fichier trop gros");
      const plus = new Uint8Array(Math.min(max, Math.max(sortie.length * 2, taille + fois)));
      plus.set(sortie);
      sortie = plus;
    }
    sortie.fill(o, taille, taille + fois);
    taille += fois;
  };

  while (pos < src.length) {
    if (bits(24) !== 0x425a68) throw new Error("bz2 : format inconnu"); // "BZh"
    const niveau = bits(8) - 48;
    if (niveau < 1 || niveau > 9) throw new Error("bz2 : format inconnu");
    const bloc = new Uint32Array(niveau * 100_000);
    for (;;) {
      const a = bits(24);
      const b = bits(24);
      bits(32); // somme de contrôle : la lecture du CSV refusera un contenu abîmé
      if (a === 0x177245 && b === 0x385090) break;
      if (a !== 0x314159 || b !== 0x265359) throw new Error("bz2 : bloc inconnu");
      if (bits(1)) throw new Error("bz2 : bloc mélangé");
      const origine = bits(24);

      // Symboles présents dans le bloc
      const groupes = bits(16);
      const symboles: number[] = [];
      for (let i = 0; i < 16; i++) if (groupes & (1 << (15 - i))) {
        const m = bits(16);
        for (let j = 0; j < 16; j++) if (m & (1 << (15 - j))) symboles.push(i * 16 + j);
      }
      const nbTables = bits(3);
      const nbSel = bits(15);
      if (symboles.length === 0 || nbTables < 2 || nbTables > 6 || nbSel < 1) throw new Error("bz2 : bloc abîmé");
      const ordre = Array.from({ length: nbTables }, (_, i) => i);
      const selecteurs = new Uint8Array(nbSel);
      for (let i = 0; i < nbSel; i++) {
        let j = 0;
        while (bits(1)) if (++j >= nbTables) throw new Error("bz2 : bloc abîmé");
        const [t] = ordre.splice(j, 1);
        ordre.unshift(t);
        selecteurs[i] = t;
      }

      // Tables de Huffman
      const nbSymb = symboles.length + 2;
      const tables = Array.from({ length: nbTables }, () => {
        const longueurs = new Uint8Array(nbSymb);
        let l = bits(5);
        for (let i = 0; i < nbSymb; i++) {
          for (;;) {
            if (l < 1 || l > 20) throw new Error("bz2 : bloc abîmé");
            if (!bits(1)) break;
            l += bits(1) ? -1 : 1;
          }
          longueurs[i] = l;
        }
        const compte = new Int32Array(22);
        for (const x of longueurs) compte[x]++;
        const premier = new Int32Array(22); // premier code de chaque longueur
        const indice = new Int32Array(22); // position du premier symbole de cette longueur
        let code = 0;
        let k = 0;
        for (let x = 1; x <= 20; x++) {
          premier[x] = code;
          indice[x] = k;
          code = (code + compte[x]) << 1;
          k += compte[x];
        }
        const parCode: number[] = [];
        for (let x = 1; x <= 20; x++) for (let i = 0; i < nbSymb; i++) if (longueurs[i] === x) parCode.push(i);
        return { compte, premier, indice, parCode };
      });

      // Huffman, répétitions et « déplacer en tête »
      const pile = symboles.slice();
      const freq = new Int32Array(256);
      let n = 0;
      let rep = 0;
      let poids = 1;
      let sel = 0;
      let dans = 0;
      let t = tables[0];
      for (;;) {
        if (dans === 0) {
          if (sel >= nbSel) throw new Error("bz2 : bloc abîmé");
          t = tables[selecteurs[sel++]];
          dans = 50;
        }
        dans--;
        let code = 0;
        let x = 0;
        let s = -1;
        while (s < 0) {
          if (++x > 20) throw new Error("bz2 : code inconnu");
          code = (code << 1) | bits(1);
          const d = code - t.premier[x];
          if (d >= 0 && d < t.compte[x]) s = t.parCode[t.indice[x] + d];
        }
        if (s <= 1) {
          rep += poids << s;
          poids <<= 1;
          if (rep > bloc.length) throw new Error("bz2 : bloc trop long");
          continue;
        }
        if (rep) {
          if (n + rep > bloc.length) throw new Error("bz2 : bloc trop long");
          bloc.fill(pile[0], n, n + rep);
          freq[pile[0]] += rep;
          n += rep;
          rep = 0;
          poids = 1;
        }
        if (s === nbSymb - 1) break;
        const [o] = pile.splice(s - 1, 1);
        pile.unshift(o);
        if (n >= bloc.length) throw new Error("bz2 : bloc trop long");
        bloc[n++] = o;
        freq[o]++;
      }
      if (origine >= n) throw new Error("bz2 : bloc abîmé");

      // Transformée de Burrows-Wheeler inverse
      const debut = new Int32Array(256);
      for (let i = 0, c = 0; i < 256; i++) {
        debut[i] = c;
        c += freq[i];
      }
      for (let i = 0; i < n; i++) bloc[debut[bloc[i] & 255]++] |= i << 8;
      let p = bloc[origine] >>> 8;
      let suite = 0;
      let avant = -1;
      for (let i = 0; i < n; i++) {
        const v = bloc[p];
        const o = v & 255;
        p = v >>> 8;
        if (suite === 4) {
          ecrire(avant, o); // après 4 octets égaux, le suivant est un nombre de répétitions
          suite = 0;
          avant = -1;
          continue;
        }
        suite = o === avant ? suite + 1 : 1;
        avant = o;
        ecrire(o, 1);
      }
    }
    reste = 0; // un autre morceau peut suivre, aligné sur un octet
  }
  return sortie.subarray(0, taille);
}
