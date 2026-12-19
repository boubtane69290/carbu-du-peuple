"use client";

const COTE_MAX = 1400;
const POIDS_MAX = 380_000; // caractères ; la base refuse au-delà de 400 000

/** Réduit une photo en JPEG léger et lisible. Les informations cachées (lieu, appareil) disparaissent. */
export async function compresser(fichier: File, coteMax = COTE_MAX, poidsMax = POIDS_MAX): Promise<string> {
  const url = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const toile = document.createElement("canvas");
    for (let cote = coteMax, qualite = 0.7; cote >= 400; cote *= 0.8, qualite = Math.max(0.5, qualite - 0.05)) {
      const r = Math.min(1, cote / Math.max(image.naturalWidth, image.naturalHeight));
      toile.width = Math.max(1, Math.round(image.naturalWidth * r));
      toile.height = Math.max(1, Math.round(image.naturalHeight * r));
      toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
      const texte = toile.toDataURL("image/jpeg", qualite);
      if (texte.length <= poidsMax) return texte;
    }
    throw new Error("Photo trop lourde");
  } finally {
    URL.revokeObjectURL(url);
  }
}
