// Recherche dans les véhicules : tous les mots doivent être trouvés, sans tenir compte des accents ni des tirets de la plaque.
const simple = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const colle = (x: string) => simple(x).replace(/[^\p{L}\p{N}]/gu, "");

export function correspond(texte: string, plaque: string, infos: (string | null | undefined)[]): boolean {
  const cherche = colle(texte);
  if (!cherche) return true;
  if (colle(plaque).includes(cherche)) return true; // « AB 123 CD » trouve AB-123-CD
  const tout = simple([plaque, ...infos].filter(Boolean).join(" "));
  const serre = colle(plaque);
  return simple(texte).split(/\s+/).filter((m) => colle(m)).every((m) => tout.includes(m) || serre.includes(colle(m)));
}
