// Barème kilométrique français des voitures (arrêté du 27 mars 2023, inchangé en 2024, 2025 et 2026).
// Il s'applique aux kilomètres de toute l'année : la tranche dépend du total annuel. Électrique : + 20 %.
const VOITURES: [number, [number, number, number, number]][] = [
  // CV, [jusqu'à 5 000 km : d × a ; de 5 001 à 20 000 km : d × b + c ; au-delà : d × e]
  [3, [0.529, 0.316, 1065, 0.37]],
  [4, [0.606, 0.34, 1330, 0.407]],
  [5, [0.636, 0.357, 1395, 0.427]],
  [6, [0.665, 0.374, 1457, 0.447]],
  [7, [0.697, 0.394, 1515, 0.47]],
];
export const ANNEE_BAREME = 2026;

/** Montant de l'année pour `km` faits avec une voiture de `cv` chevaux fiscaux. */
export function indemnite(km: number, cv: number, electrique = false): number {
  const [a, b, c, e] = VOITURES.find(([n]) => n >= Math.max(3, Math.min(7, cv)))![1];
  const brut = km <= 5000 ? km * a : km <= 20000 ? km * b + c : km * e;
  return Math.round(brut * (electrique ? 1.2 : 1) * 100) / 100;
}

export interface TrajetIk {
  nom: string;
  membre: string;
  km: number;
  cv: number;
  electrique: boolean;
}
/** Par personne et par voiture (même puissance) : le total de l'année et son indemnité. */
export function parPersonne(liste: TrajetIk[]) {
  const g = new Map<string, { nom: string; cv: number; electrique: boolean; km: number }>();
  for (const x of liste) {
    const k = `${x.membre}|${x.cv}|${x.electrique}`;
    const y = g.get(k) ?? { nom: x.nom, cv: x.cv, electrique: x.electrique, km: 0 };
    y.km += Number(x.km);
    g.set(k, y);
  }
  return [...g.values()].map((x) => ({ ...x, km: Math.round(x.km * 10) / 10, montant: indemnite(x.km, x.cv, x.electrique) })).sort((a, b) => a.nom.localeCompare(b.nom));
}
