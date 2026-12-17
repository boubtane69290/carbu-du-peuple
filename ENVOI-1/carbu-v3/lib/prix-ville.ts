// Prix d'une ville pour sa page web : les moins chers par carburant. Serveur uniquement.
import { chercherAutour, moyenneDe } from "@/lib/recherche";
import type { Carburant, StationResultat } from "@/lib/types";
import type { VilleFrance } from "@/lib/villes";

export const RAYON_VILLE = 10;
const ORDRE: Carburant[] = ["Gazole", "E10", "SP98", "E85", "SP95", "GPLc"];

export interface PrixVille {
  carburant: Carburant;
  moyenne: number | null;
  total: number;
  stations: StationResultat[]; // les 5 moins chères
}

export async function prixVille(v: VilleFrance): Promise<PrixVille[]> {
  const listes = await Promise.all(ORDRE.map((c) => chercherAutour(v, RAYON_VILLE, c, false)));
  return listes.flatMap(({ stations }, i) => {
    // La page parle de la France : près d'une frontière, l'application montre aussi l'autre côté.
    const ici = stations.filter((s) => !s.pays && !s.autoroute).sort((a, b) => a.prix - b.prix || a.distanceKm - b.distanceKm);
    return ici.length ? [{ carburant: ORDRE[i], moyenne: moyenneDe(ici)?.prix ?? null, total: ici.length, stations: ici.slice(0, 5) }] : [];
  });
}
