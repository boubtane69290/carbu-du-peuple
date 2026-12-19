// Ce que chaque voiture accepte, pour éviter de se tromper de carburant.

/** Noms de l'Espace Pro -> noms de la recherche. */
const IDS: Record<string, string> = { "SP95-E10": "E10", "SP95-E5": "SP95", GPL: "GPLc", "Électrique": "Electrique" };
const id = (c: string) => IDS[c] ?? c;

/** Une voiture prévue pour l'E10 accepte aussi le SP95 et le SP98 ; une voiture E85 accepte toutes les essences. L'inverse n'est pas vrai. */
const AUSSI: Record<string, string[]> = { E10: ["SP95", "SP98"], SP95: ["SP98"], SP98: ["SP95"], E85: ["E10", "SP95", "SP98"] };

/** true si l'un des carburants notés pour la voiture permet de mettre `choisi`. Sans rien de noté, tout passe. */
export function accepte(notes: (string | null | undefined)[], choisi: string): boolean {
  const l = notes.filter((x): x is string => !!x).map(id);
  return l.length === 0 || l.some((x) => x === id(choisi) || (AUSSI[x]?.includes(id(choisi)) ?? false));
}
