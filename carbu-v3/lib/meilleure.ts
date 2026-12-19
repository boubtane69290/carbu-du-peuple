"use client";
import { coutReel, type Vehicule } from "@/lib/economie";
import { t } from "@/lib/langue";
import { demanderPosition } from "@/lib/lieux";
import type { Carburant, ReponseStations, StationResultat } from "@/lib/types";

const arrondi = (n: number) => Math.round(n * 1000) / 1000;

/** La station la plus avantageuse autour de la personne, détour compris ; null si aucun prix n'est connu. */
export async function meilleureStation(carburant: Carburant, vehicule: Vehicule): Promise<StationResultat | null> {
  const { coords } = await demanderPosition(t("Vous pouvez aussi écrire votre ville."));
  const q = new URLSearchParams({ lat: String(arrondi(coords.latitude)), lng: String(arrondi(coords.longitude)), carburant, rayon: "15", limite: "40" });
  const rep = await fetch(`/api/stations?${q}`);
  if (!rep.ok) throw new Error(t("Les prix n'ont pas pu être chargés. Vérifiez votre réseau."));
  const r = (await rep.json()) as ReponseStations;
  return r.stations.filter((x) => !x.autoroute).sort((a, b) => coutReel(a, vehicule) - coutReel(b, vehicule))[0] ?? r.stations[0] ?? null;
}
