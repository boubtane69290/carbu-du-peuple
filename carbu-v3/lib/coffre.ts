"use client";
// Coffre-fort des papiers : photos et PDF gardés dans la base du navigateur, sur l'appareil seulement.

export interface Papier {
  id: number;
  type: string;
  nom: string;
  fin: string; // AAAA-MM-JJ, ou vide
  mime: "image/jpeg" | "application/pdf";
  octets: ArrayBuffer;
}
export const POIDS_PDF = 15_000_000;
const BASE = "fullx-papiers";
const TABLE = "papiers";

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, non) => {
    const d = indexedDB.open(BASE, 1);
    d.onupgradeneeded = () => d.result.createObjectStore(TABLE, { keyPath: "id" });
    d.onsuccess = () => ok(d.result);
    d.onerror = d.onblocked = () => non(d.error ?? new Error("Base bloquée"));
  });
}

async function avec<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const base = await ouvrir();
  try {
    return await new Promise((ok, non) => {
      const tr = base.transaction(TABLE, mode);
      const r = f(tr.objectStore(TABLE));
      tr.oncomplete = () => ok(r ? r.result : undefined);
      tr.onerror = tr.onabort = () => non(tr.error ?? new Error("Enregistrement refusé"));
    });
  } finally {
    base.close();
  }
}

export const lirePapiers = async () => (await avec<Papier[]>("readonly", (s) => s.getAll())) ?? [];
export const retirerPapier = (id: number) => avec("readwrite", (s) => void s.delete(id));
export const viderCoffre = () => avec("readwrite", (s) => void s.clear());

/** Tout est enregistré, ou rien. */
export async function rangerPapiers(papiers: Papier[]) {
  // Demande au navigateur de ne pas effacer ces données quand la place manque.
  await navigator.storage?.persist?.().catch(() => false);
  await avec("readwrite", (s) => papiers.forEach((p) => s.put(p)));
}

export const estPdf = (o: ArrayBuffer) => new TextDecoder("latin1").decode(o.slice(0, 5)) === "%PDF-";
const estJpeg = (o: ArrayBuffer) => {
  const b = new Uint8Array(o.slice(0, 3));
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
};

const sur = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50) || "papier";
export const nomFichier = (p: Papier, titre: string) => `${sur(titre)}.${p.mime === "application/pdf" ? "pdf" : "jpg"}`;

/** Un fichier ZIP lisible partout, avec la liste qui permet de tout remettre sur un autre téléphone. */
export async function sauverCoffre(papiers: Papier[], titre: (p: Papier) => string): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const liste = papiers.map(({ octets, ...p }, i) => {
    const fichier = `${i + 1}-${nomFichier({ ...p, octets }, titre({ ...p, octets }))}`;
    zip.file(fichier, octets);
    return { ...p, fichier };
  });
  zip.file("papiers.json", JSON.stringify({ coffre: 1, papiers: liste }, null, 1));
  return zip.generateAsync({ type: "blob" });
}

/** Papiers d'une sauvegarde ; null si le fichier n'en est pas une. */
export async function lireSauvegarde(fichier: Blob): Promise<Papier[] | null> {
  try {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(await fichier.arrayBuffer());
    const lu = JSON.parse((await zip.file("papiers.json")?.async("string")) ?? "null");
    if (lu?.coffre !== 1 || !Array.isArray(lu.papiers) || lu.papiers.length > 200) return null;
    const papiers: Papier[] = [];
    for (const p of lu.papiers) {
      const octets = await zip.file(String(p.fichier))?.async("arraybuffer");
      if (!octets || !Number.isSafeInteger(p.id) || typeof p.type !== "string" || typeof p.nom !== "string" || !/^(\d{4}-\d\d-\d\d)?$/.test(p.fin)) return null;
      const mime = estPdf(octets) ? "application/pdf" : estJpeg(octets) ? "image/jpeg" : null;
      if (!mime) return null;
      papiers.push({ id: p.id, type: p.type.slice(0, 40), nom: p.nom.slice(0, 60), fin: p.fin, mime, octets });
    }
    return papiers.length ? papiers : null;
  } catch {
    return null;
  }
}
