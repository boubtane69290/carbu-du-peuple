"use client";
// Ouvre un relevé de carte carburant, quel que soit son format. Tout reste sur l'appareil.
// PDF : pdf.js de Mozilla (licence Apache 2.0), servi par notre site depuis /pdf.
import { lireMots } from "@/lib/lecture";
import { deMots, enLignes, lireBalises, lireLignes, lireReleve, lireTableau, lireXlsx, type LuPdf, type Morceau, type Paiement, plaqueNue } from "@/lib/releve";
import { nettoyer } from "@/lib/scan";

const MAX_PAGES = 60;
const MAX_FICHIERS = 12;
const MAX_SCANS = 8; // la lecture d'une image prend plusieurs secondes

export interface Lu extends LuPdf {
  photo: boolean; // lu sur une image : moins sûr
}

interface Page {
  getTextContent(): Promise<{ items: { str?: string; transform: number[]; width: number }[] }>;
  getViewport(o: { scale: number }): { width: number; height: number };
  render(o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }): { promise: Promise<void> };
}

/** Les relevés français sont souvent enregistrés dans l'ancien codage de Windows. */
function enTexte(octets: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}

/** Dessine en grand, éclaircit et efface les traits. `dessiner` reçoit l'échelle à appliquer. */
async function preparer(largeur: number, hauteur: number, dessiner: (c: CanvasRenderingContext2D, echelle: number) => void | Promise<void>): Promise<string> {
  // 3500 pixels : assez pour les petits caractères, sans dépasser ce qu'un téléphone accepte.
  const echelle = 3500 / Math.max(largeur, hauteur);
  const toile = document.createElement("canvas");
  const [l, h] = [(toile.width = Math.round(largeur * echelle)), (toile.height = Math.round(hauteur * echelle))];
  const c = toile.getContext("2d", { willReadFrequently: true })!;
  c.fillStyle = "#fff"; // une capture peut avoir un fond transparent
  c.fillRect(0, 0, l, h);
  c.imageSmoothingQuality = "high";
  await dessiner(c, echelle);
  const image = c.getImageData(0, 0, l, h);
  const gris = new Uint8Array(l * h);
  let total = 0;
  for (let i = 0, p = 0; i < gris.length; i++, p += 4) total += gris[i] = (image.data[p] * 77 + image.data[p + 1] * 150 + image.data[p + 2] * 29) >> 8;
  if (total / gris.length < 110) for (let i = 0; i < gris.length; i++) gris[i] = 255 - gris[i]; // capture en mode sombre
  const net = nettoyer(gris, l, h);
  for (let i = 0, p = 0; i < net.length; i++, p += 4) image.data[p] = image.data[p + 1] = image.data[p + 2] = net[i];
  c.putImageData(image, 0, 0);
  return toile.toDataURL("image/png");
}

/** Une photo noir sur blanc, ombres et traits effacés, prête à être lue. */
export async function preparerImage(f: File): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await preparer(image.naturalWidth, image.naturalHeight, (c, e) => c.drawImage(image, 0, 0, image.naturalWidth * e, image.naturalHeight * e));
  } catch {
    throw new Error("Cette image ne peut pas être ouverte. Faites une capture d'écran de la photo, puis choisissez la capture.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function lirePdf(octets: ArrayBuffer, plaques: string[], dire: (s: string) => void): Promise<Lu> {
  const adresse = `${location.origin}/pdf/pdf.min.mjs`;
  const pdfjs = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ adresse).catch(() => {
    throw new Error("Le lecteur de PDF n'a pas pu être chargé. Vérifiez votre connexion et réessayez.");
  });
  pdfjs.GlobalWorkerOptions.workerSrc = `${location.origin}/pdf/pdf.worker.min.mjs`;
  const tache = pdfjs.getDocument({ data: octets, isEvalSupported: false });
  const doc = await tache.promise.catch((e: { name?: string }) => {
    throw new Error(e?.name === "PasswordException" ? "Ce PDF est protégé par un mot de passe. Enregistrez-le sans mot de passe, puis réessayez." : "Ce PDF est abîmé ou ne peut pas être lu.");
  });
  try {
    if (doc.numPages > MAX_PAGES) throw new Error(`Ce PDF a ${doc.numPages} pages. Le maximum est de ${MAX_PAGES} : envoyez un mois à la fois.`);
    const pages: Page[] = [];
    const lignes: Morceau[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      dire(`Lecture de la page ${n} sur ${doc.numPages}…`);
      const page: Page = await doc.getPage(n);
      pages.push(page);
      lignes.push(...enLignes((await page.getTextContent()).items.flatMap((i) => (i.str === undefined ? [] : [{ str: i.str, transform: i.transform, width: i.width }]))));
    }
    if (lignes.length > 2) return { ...lireLignes(lignes, plaques), photo: false };
    // Aucun texte : le PDF est un scan. On lit ses pages comme des photos.
    if (pages.length > MAX_SCANS) throw new Error(`Ce PDF est un scan de ${pages.length} pages. Le maximum est de ${MAX_SCANS}. Demandez plutôt le fichier d'origine à votre fournisseur.`);
    const images: string[] = [];
    for (const page of pages) {
      const un = page.getViewport({ scale: 1 });
      images.push(await preparer(un.width, un.height, (c, e) => page.render({ canvasContext: c, viewport: page.getViewport({ scale: e }) }).promise));
    }
    return await lireScans(images, plaques, dire);
  } finally {
    tache.destroy().catch(() => {});
  }
}

async function lireScans(images: string[], plaques: string[], dire: (s: string) => void): Promise<Lu> {
  const pages = await lireMots(images, (n) => dire(`Lecture de l'image ${n} sur ${images.length}… Cela peut prendre une minute.`)).catch(() => {
    throw new Error("La lecture des images n'est pas disponible en ce moment. Réessayez plus tard.");
  });
  return { ...lireLignes(pages.flatMap(deMots), plaques, true), photo: true };
}

async function ouvrirReleve(f: File, plaques: string[], dire: (s: string) => void): Promise<Lu> {
  dire("Lecture du relevé…");
  if (/^image\//.test(f.type) || /\.hei[cf]$/i.test(f.name)) return lireScans([await preparerImage(f)], plaques, dire);
  const octets = await f.arrayBuffer();
  const debut = String.fromCharCode(...new Uint8Array(octets.slice(0, 1024)));
  if (debut.includes("%PDF-")) return lirePdf(octets, plaques, dire);
  if (debut.startsWith("PK")) {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(octets).catch(() => null);
    const mot = zip?.files["word/document.xml"];
    const feuilles = mot ? [lireBalises(await mot.async("string"), true)] : zip ? await lireXlsx(Object.keys(zip.files), (n) => zip.files[n].async("string")) : [];
    return premierTableau(feuilles);
  }
  if (debut.startsWith("\u00d0\u00cf\u0011\u00e0")) throw new Error("Cet ancien format n'est pas lu. Dans Excel ou Word : Fichier, Enregistrer sous, puis choisissez .xlsx, .docx ou PDF.");
  const texte = enTexte(octets);
  if (/<(html|table)\b/i.test(texte)) return premierTableau([lireBalises(texte, false)]);
  return { paiements: lireReleve(texte), incompris: [], photo: false };
}

function premierTableau(feuilles: string[][][]): Lu {
    let erreur: unknown = new Error("Ce fichier ne peut pas être lu. Essayez avec le PDF ou le CSV.");
    for (const feuille of feuilles) {
      try {
        const paiements = lireTableau(feuille);
        if (paiements.length) return { paiements, incompris: [], photo: false };
      } catch (e) {
        erreur = e;
      }
    }
    throw erreur;
}

/** Plusieurs fichiers à la fois : les pages d'un relevé photographiées une par une, par exemple. */
export async function ouvrirReleves(fichiers: File[], plaques: string[], dire: (s: string) => void): Promise<Lu> {
  if (fichiers.length > MAX_FICHIERS) throw new Error(`Choisissez ${MAX_FICHIERS} fichiers au maximum.`);
  const tous: Lu = { paiements: [], incompris: [], photo: false };
  const vus = new Set<string>();
  for (const f of fichiers) {
    const lu = await ouvrirReleve(f, plaques, (s) => dire(fichiers.length > 1 ? `${f.name} : ${s}` : s)).catch((e) => {
      throw fichiers.length > 1 && e instanceof Error ? new Error(`${f.name} : ${e.message}`) : e;
    });
    // Deux captures qui se chevauchent montrent les mêmes lignes ; dans un même fichier, deux lignes égales sont deux pleins.
    const cle = (p: Paiement) => [p.jour, plaqueNue(p.plaque), p.litres].join("|");
    tous.paiements.push(...lu.paiements.filter((p) => !vus.has(cle(p))));
    for (const p of lu.paiements) vus.add(cle(p));
    tous.incompris.push(...lu.incompris.filter((l) => !tous.incompris.includes(l)));
    tous.photo ||= lu.photo;
  }
  return tous;
}
