// Prépare une photo ou une capture d'écran pour la lecture : noir sur blanc, ombres et traits de tableau effacés.

/** `gris` : un octet par pixel. Renvoie la même image éclaircie et sans traits. */
export function nettoyer(gris: Uint8Array, l: number, h: number): Uint8Array {
  // Un pixel est de l'encre s'il est nettement plus sombre que ce qui l'entoure : une ombre ne gêne pas.
  const somme = new Uint32Array((l + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let ligne = 0;
    for (let x = 0; x < l; x++) {
      ligne += gris[y * l + x];
      somme[(y + 1) * (l + 1) + x + 1] = somme[y * (l + 1) + x + 1] + ligne;
    }
  }
  const r = Math.max(12, Math.round(Math.max(l, h) / 70));
  const s = new Uint8Array(l * h).fill(255);
  for (let y = 0; y < h; y++) {
    const [a, b] = [Math.max(0, y - r), Math.min(h, y + r + 1)];
    for (let x = 0; x < l; x++) {
      const [c, d] = [Math.max(0, x - r), Math.min(l, x + r + 1)];
      const total = somme[b * (l + 1) + d] - somme[a * (l + 1) + d] - somme[b * (l + 1) + c] + somme[a * (l + 1) + c];
      if (gris[y * l + x] * (b - a) * (d - c) < total * 0.82) s[y * l + x] = 0;
    }
  }
  // Traits : longues suites d'encre, fines dans l'autre sens. Les lettres sont bien plus courtes.
  const long = Math.round(Math.max(l, h) / 62);
  const fin = Math.max(4, Math.round(Math.max(l, h) / 320));
  const efface: number[] = [];
  const parcourir = (n: number, m: number, pasN: number, pasM: number) => {
    for (let i = 0; i < n; i++) {
      for (let j = 0, debut = 0; j <= m; j++) {
        if (j < m && s[i * pasN + j * pasM] === 0) continue;
        if (j - debut >= long) {
          // Épaisseur au milieu et aux quarts : un aplat sombre n'est pas un trait.
          const epais = (p: number) => {
            let e = 1;
            for (let k = i + 1; k < n && e <= fin && s[k * pasN + p * pasM] === 0; k++) e++;
            for (let k = i - 1; k >= 0 && e <= fin && s[k * pasN + p * pasM] === 0; k--) e++;
            return e;
          };
          if ([0.25, 0.5, 0.75].filter((q) => epais(Math.round(debut + (j - debut) * q)) <= fin).length >= 2) for (let k = debut; k < j; k++) efface.push(i * pasN + k * pasM);
        }
        debut = j + 1;
      }
    }
  };
  parcourir(h, l, l, 1);
  parcourir(l, h, 1, l);
  // Le papier devient blanc, l'encre garde ses bords doux : ils aident la lecture.
  const sortie = new Uint8Array(l * h);
  for (let y = 0; y < h; y++) {
    const [a, b] = [Math.max(0, y - r), Math.min(h, y + r + 1)];
    for (let x = 0; x < l; x++) {
      const [c, d] = [Math.max(0, x - r), Math.min(l, x + r + 1)];
      const fond = (somme[b * (l + 1) + d] - somme[a * (l + 1) + d] - somme[b * (l + 1) + c] + somme[a * (l + 1) + c]) / ((b - a) * (d - c));
      sortie[y * l + x] = Math.min(255, (gris[y * l + x] / fond) * 265);
    }
  }
  // Le trait et sa bordure floue, sans mordre sur une lettre voisine.
  for (const p of efface) {
    const x = p % l;
    const y = (p - x) / l;
    for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++)
      for (let u = Math.max(0, x - 2); u <= Math.min(l - 1, x + 2); u++) sortie[v * l + u] = 255;
  }
  return sortie;
}
