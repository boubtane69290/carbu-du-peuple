"use client";

/** Ouvre le partage du téléphone, ou WhatsApp quand il n'existe pas. */
export async function partager(texte: string) {
  if (navigator.share) {
    try {
      await navigator.share({ text: texte });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // la personne a changé d'avis
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(texte)}`, "_blank", "noopener");
}

export function telechargerFichier(b: Blob, nom: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Photos, PDF ou tableaux : le partage du téléphone quand il accepte ces fichiers, sinon un téléchargement. */
export async function partagerFichiers(fichiers: File[]) {
  if (navigator.canShare?.({ files: fichiers })) {
    try {
      await navigator.share({ files: fichiers });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  fichiers.forEach((f, i) => setTimeout(() => telechargerFichier(f, f.name), i * 400)); // à la suite : un navigateur n'en garde qu'un à la fois
}

export const fichierTexte = (nom: string, texte: string) => new File([texte], nom, { type: "text/csv" });
export const carteMaps = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
