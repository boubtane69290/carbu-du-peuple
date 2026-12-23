// Un devis ou une facture dessiné sur le téléphone, sans serveur : une image JPEG, ou un PDF de pages A4.
// Le contenu vient de la même liste que l'écran (lignesDocument), pour que l'image dise exactement la même chose.

export interface DocumentDessin {
  logo?: string;
  vendeur: string[]; // la première ligne en gras
  client: string[];
  titre: string;
  infos: { texte: string; gras?: boolean }[];
  entetes: string[]; // désignation, puis les colonnes de chiffres
  lignes: string[][];
  totaux: { libelle: string; valeur: string; gras?: boolean }[];
  mentions: { texte: string; gras?: boolean }[];
  signature?: { titre: string; image?: string; note?: string };
  photos?: { image: string; legende: string }[]; // rapport photo : deux par ligne
  rtl?: boolean;
}

const L = 1240; // A4 à 150 points par pouce
const MARGE = 90;
const PAGE = Math.round((L * 842) / 595);

const charger = (src: string) =>
  new Promise<HTMLImageElement | null>((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = src;
  });

/** Coupe un texte pour qu'il tienne dans `largeur`. */
function couper(g: CanvasRenderingContext2D, texte: string, largeur: number): string[] {
  const res: string[] = [];
  for (const para of texte.split("\n")) {
    let ligne = "";
    for (const mot of para.split(/\s+/)) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (g.measureText(essai).width <= largeur || !ligne) ligne = essai;
      else {
        res.push(ligne);
        ligne = mot;
      }
    }
    res.push(ligne);
  }
  return res;
}

/** Dessine le document ; renvoie la toile et les endroits où une page peut être coupée. */
export async function dessiner(d: DocumentDessin): Promise<{ toile: HTMLCanvasElement; coupes: number[] }> {
  const police = getComputedStyle(document.body).fontFamily || "sans-serif";
  const grand = document.createElement("canvas");
  grand.width = L;
  grand.height = 12000;
  const g = grand.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, grand.width, grand.height);
  g.fillStyle = "#141212";
  g.textBaseline = "top";
  g.direction = d.rtl ? "rtl" : "ltr";
  const coupes: number[] = [];
  const f = (taille: number, gras = false) => (g.font = `${gras ? "700" : "400"} ${taille}px ${police}`);
  const debut = d.rtl ? L - MARGE : MARGE;
  const fin = d.rtl ? MARGE : L - MARGE;
  const ecrire = (x: number, y: number, texte: string, align: "debut" | "fin" = "debut") => {
    const aDroite = (align === "fin") !== !!d.rtl;
    g.textAlign = aDroite ? "right" : "left";
    g.fillText(texte, x, y);
  };
  let y = MARGE;

  // En-tête : le vendeur d'un côté, le client de l'autre.
  let yv = y;
  if (d.logo) {
    const img = await charger(d.logo);
    if (img) {
      const k = Math.min(360 / img.width, 140 / img.height, 1);
      const w = img.width * k;
      g.drawImage(img, d.rtl ? debut - w : debut, yv, w, img.height * k);
      yv += img.height * k + 16;
    }
  }
  d.vendeur.forEach((l, i) => {
    f(i ? 24 : 32, !i);
    for (const x of couper(g, l, 520)) {
      ecrire(debut, yv, x);
      yv += i ? 33 : 42;
    }
  });
  let yc = y + (d.logo ? 20 : 0);
  d.client.forEach((l, i) => {
    f(i ? 24 : 28, !i);
    for (const x of couper(g, l, 460)) {
      ecrire(fin, yc, x, "fin");
      yc += i ? 33 : 38;
    }
  });
  y = Math.max(yv, yc) + 40;

  f(46, true);
  for (const x of couper(g, d.titre, L - 2 * MARGE)) {
    ecrire(debut, y, x);
    y += 58;
  }
  y += 10;
  for (const i of d.infos) {
    f(25, i.gras);
    for (const x of couper(g, i.texte, L - 2 * MARGE)) {
      ecrire(debut, y, x);
      y += 34;
    }
  }
  y += 24;
  coupes.push(y);

  // Le tableau des lignes.
  const n = d.entetes.length;
  const largeurs = n === 5 ? [430, 150, 180, 100, 200] : [530, 160, 190, 180];
  const xFin = (col: number) => {
    const avant = largeurs.slice(0, col + 1).reduce((a, b) => a + b, 0);
    return d.rtl ? L - MARGE - avant : MARGE + avant;
  };
  const enTete = () => {
    f(24, true);
    ecrire(debut, y, d.entetes[0]);
    for (let c = 1; c < n; c++) ecrire(xFin(c), y, d.entetes[c], "fin");
    y += 36;
    g.fillRect(MARGE, y, L - 2 * MARGE, 3);
    y += 12;
  };
  if (n) enTete();
  for (const r of d.lignes) {
    f(24);
    const morceaux = couper(g, r[0], largeurs[0] - 20);
    morceaux.forEach((x, i) => ecrire(debut, y + i * 32, x));
    for (let c = 1; c < n; c++) ecrire(xFin(c), y, r[c] ?? "", "fin");
    y += morceaux.length * 32 + 10;
    g.fillStyle = "#e2e1e3";
    g.fillRect(MARGE, y - 4, L - 2 * MARGE, 1);
    g.fillStyle = "#141212";
    coupes.push(y);
  }
  y += 20;

  // Les totaux, du côté de la fin.
  for (const tt of d.totaux) {
    f(tt.gras ? 32 : 25, tt.gras);
    ecrire(xFin(n - 2), y, tt.libelle, "fin");
    ecrire(fin, y, tt.valeur, "fin");
    y += tt.gras ? 46 : 36;
  }
  y += 24;
  coupes.push(y);

  for (const m of d.mentions) {
    f(21, m.gras);
    for (const x of couper(g, m.texte, L - 2 * MARGE)) {
      ecrire(debut, y, x);
      y += 29;
    }
    y += 6;
    coupes.push(y);
  }

  // Deux photos par ligne ; le PDF peut couper entre deux lignes.
  if (d.photos?.length) {
    const w = (L - 2 * MARGE - 30) / 2;
    for (let i = 0; i < d.photos.length && y < 11000; i += 2) {
      let h = 0;
      for (const [k, p] of d.photos.slice(i, i + 2).entries()) {
        const img = await charger(p.image);
        const x = d.rtl ? L - MARGE - w - k * (w + 30) : MARGE + k * (w + 30);
        let ph = 0;
        if (img) {
          ph = Math.min(w * 0.9, (img.height * w) / img.width);
          const pw = (img.width * ph) / img.height;
          g.drawImage(img, x + (w - pw) / 2, y, pw, ph);
        }
        f(20);
        let ly = y + ph + 8;
        for (const l of couper(g, p.legende, w).slice(0, 3)) {
          g.textAlign = d.rtl ? "right" : "left";
          g.fillText(l, d.rtl ? x + w : x, ly);
          ly += 26;
        }
        h = Math.max(h, ly - y);
      }
      y += h + 24;
      coupes.push(y);
    }
  }

  if (d.signature) {
    y += 30;
    f(24, true);
    ecrire(debut, y, d.signature.titre);
    y += 40;
    const w = 520;
    const x0 = d.rtl ? debut - w : debut;
    const img = d.signature.image ? await charger(d.signature.image) : null;
    if (img) g.drawImage(img, x0, y, w, Math.min(200, (img.height * w) / img.width));
    else {
      g.strokeStyle = "#636062";
      g.setLineDash([10, 8]);
      g.lineWidth = 2;
      g.strokeRect(x0, y, w, 180);
      g.setLineDash([]);
    }
    y += 200;
    if (d.signature.note) {
      f(22);
      ecrire(debut, y, d.signature.note);
      y += 34;
    }
  }
  y += MARGE;
  const toile = document.createElement("canvas");
  toile.width = L;
  toile.height = Math.max(PAGE, Math.ceil(y));
  const t = toile.getContext("2d")!;
  t.fillStyle = "#fff";
  t.fillRect(0, 0, L, toile.height);
  t.drawImage(grand, 0, 0);
  return { toile, coupes };
}

const enJpeg = (c: HTMLCanvasElement) => new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.9));

export async function versImage(d: DocumentDessin): Promise<Blob> {
  return enJpeg((await dessiner(d)).toile);
}

/** Un PDF de pages A4 : chaque page est une image, coupée entre deux lignes. */
export async function versPdf(d: DocumentDessin): Promise<Blob> {
  const { toile, coupes } = await dessiner(d);
  const pages: HTMLCanvasElement[] = [];
  let haut = 0;
  while (haut < toile.height - 5) {
    let bas = Math.min(toile.height, haut + PAGE);
    if (bas < toile.height) {
      const c = coupes.filter((x) => x > haut + 200 && x <= bas).at(-1);
      if (c) bas = c;
    }
    const p = document.createElement("canvas");
    p.width = L;
    p.height = PAGE;
    const g = p.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, L, PAGE);
    g.drawImage(toile, 0, haut, L, bas - haut, 0, 0, L, bas - haut);
    pages.push(p);
    haut = bas;
  }
  const images = await Promise.all(pages.map(async (p) => new Uint8Array(await (await enJpeg(p)).arrayBuffer())));
  return pdf(images);
}

/** Le plus petit PDF possible : une image JPEG pleine page par page. */
function pdf(jpegs: Uint8Array[]): Blob {
  const morceaux: (string | Uint8Array)[] = [];
  const decalages: number[] = [];
  let taille = 0;
  const ajouter = (x: string | Uint8Array) => {
    morceaux.push(x);
    taille += typeof x === "string" ? new TextEncoder().encode(x).length : x.length;
  };
  const objet = (n: number, corps: (string | Uint8Array)[]) => {
    decalages[n] = taille;
    ajouter(`${n} 0 obj\n`);
    corps.forEach(ajouter);
    ajouter("\nendobj\n");
  };
  ajouter("%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n");
  const nb = jpegs.length;
  const kids = jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  objet(1, ["<< /Type /Catalog /Pages 2 0 R >>"]);
  objet(2, [`<< /Type /Pages /Kids [${kids}] /Count ${nb} >>`]);
  jpegs.forEach((j, i) => {
    const page = 3 + i * 3;
    const contenu = `q 595 0 0 842 0 0 cm /Im${i} Do Q`;
    objet(page, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im${i} ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`]);
    objet(page + 1, [`<< /Type /XObject /Subtype /Image /Width ${L} /Height ${PAGE} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>\nstream\n`, j, "\nendstream"]);
    objet(page + 2, [`<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`]);
  });
  const xref = taille;
  const total = 3 + nb * 3;
  let table = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let n = 1; n < total; n++) table += `${String(decalages[n]).padStart(10, "0")} 00000 n \n`;
  ajouter(table);
  ajouter(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(morceaux.map((x) => (typeof x === "string" ? new TextEncoder().encode(x) : x)) as BlobPart[], { type: "application/pdf" });
}

export function enregistrer(nom: string, b: Blob) {
  const url = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Partage le fichier (WhatsApp, email…) quand le téléphone le permet ; sinon l'enregistre. Renvoie false s'il a été enregistré. */
export async function partagerFichier(nom: string, b: Blob, texte: string): Promise<boolean> {
  const fichier = new File([b], nom, { type: b.type });
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: nom, text: texte });
    } catch {}
    return true;
  }
  enregistrer(nom, b);
  return false;
}
