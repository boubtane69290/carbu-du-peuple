import type { StationResultat } from "@/lib/types";

/** Les routes sont en moyenne plus longues que la ligne droite. */
export const COEF_ROUTE = 1.3;

export interface Vehicule {
  reservoir: number; // litres
  conso: number; // L/100 km
}

export const VOITURE: Vehicule = { reservoir: 50, conso: 6 };
export const CAMION: Vehicule = { reservoir: 500, conso: 30 };
/** Un poids lourd qui n'a rien réglé n'est pas calculé comme une voiture. */
export const vehiculeDe = (v: Vehicule, poidsLourd: boolean): Vehicule => (poidsLourd && v.reservoir === VOITURE.reservoir && v.conso === VOITURE.conso ? CAMION : v);

type Lieu = { prix: number; distanceKm: number };
/** Ce que coûte vraiment un plein ici : le carburant acheté, plus celui brûlé pour venir et repartir. */
export const coutReel = (s: Lieu, { reservoir, conso }: Vehicule) => s.prix * (reservoir + (s.distanceKm * 2 * COEF_ROUTE * conso) / 100);

/** Les `n` stations les moins chères à la pompe, et les `n` moins chères une fois le trajet compté. */
export function garderLesMeilleures<S extends Lieu>(parPrix: S[], n: number, v: Vehicule): S[] {
  if (parPrix.length <= n) return parPrix;
  const garder = new Set([...parPrix.slice(0, n), ...[...parPrix].sort((a, b) => coutReel(a, v) - coutReel(b, v)).slice(0, n)]);
  return parPrix.filter((s) => garder.has(s));
}

/** Temps de route en plus, en minutes. Estimation : lent pour un petit détour en ville, plus rapide sur un long. */
export const minutesDetour = (km: number) => Math.round((km / Math.min(70, 30 + km / 2)) * 60);

/** Un gain de moins de 1 % du plein ne paie pas la route en plus. */
export const vautLeDetour = (net: number, detourKm: number, prix: number, v: Vehicule) => net > (detourKm >= 1 ? prix * v.reservoir * 0.01 : 0.005);

/**
 * Gain net en euros sur un plein, par rapport à la station la plus proche.
 * Le détour est compté aller-retour, au prix du carburant de la station choisie.
 */
export function economieNette(
  station: StationResultat,
  reference: StationResultat,
  { reservoir, conso }: Vehicule,
) {
  const detourKm = Math.max(0, station.distanceKm - reference.distanceKm) * 2 * COEF_ROUTE;
  const coutDetour = (detourKm * conso * station.prix) / 100;
  const gainPrix = (reference.prix - station.prix) * reservoir;
  return { net: gainPrix - coutDetour, detourKm, coutDetour };
}
