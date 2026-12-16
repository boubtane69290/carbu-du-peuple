import type { StationResultat } from "@/lib/types";

/** Les routes sont en moyenne plus longues que la ligne droite. */
export const COEF_ROUTE = 1.3;

export interface Vehicule {
  reservoir: number; // litres
  conso: number; // L/100 km
}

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
