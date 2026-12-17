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
