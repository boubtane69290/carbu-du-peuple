// Le carburant est-il moins cher de l'autre côté de la frontière ? Serveur uniquement.
import { prixDepuis } from "@/lib/api";
import { getEspagne, getItalie } from "@/lib/etranger";
import { getCroatie, getPortugal, getSlovenie } from "@/lib/ouverts";
import { paysAutour } from "@/lib/pays";
import { distanceKm, getFlux, type Position } from "@/lib/stations";
import { prixNational } from "@/lib/tendance";
import type { Carburant, Voisin } from "@/lib/types";

const DISTANCE_MAX_KM = 40;

/** Villes juste après la frontière, pour les pays qui ne publient pas le prix de chaque station. */
const PASSAGES: [pays: string, nom: string, lat: number, lng: number][] = [
  ["BE", "De Panne", 51.098, 2.593], ["BE", "Poperinge", 50.855, 2.727], ["BE", "Menen", 50.797, 3.12], ["BE", "Mouscron", 50.745, 3.206],
  ["BE", "Tournai", 50.606, 3.388], ["BE", "Quiévrain", 50.405, 3.685], ["BE", "Mons", 50.454, 3.952], ["BE", "Erquelinnes", 50.307, 4.112],
  ["BE", "Chimay", 50.048, 4.317], ["BE", "Couvin", 50.053, 4.495], ["BE", "Bouillon", 49.793, 5.067], ["BE", "Virton", 49.568, 5.533], ["BE", "Athus", 49.563, 5.834],
  ["LU", "Rodange", 49.546, 5.84], ["LU", "Esch-sur-Alzette", 49.496, 5.981], ["LU", "Dudelange", 49.48, 6.087], ["LU", "Frisange", 49.516, 6.192],
  ["LU", "Schengen", 49.47, 6.362], ["LU", "Wasserbillig", 49.712, 6.499], ["LU", "Martelange", 49.833, 5.738],
  ["DE", "Perl", 49.473, 6.386], ["DE", "Saarlouis", 49.315, 6.751], ["DE", "Saarbrücken", 49.234, 6.996], ["DE", "Zweibrücken", 49.249, 7.36],
  ["DE", "Kehl", 48.573, 7.815], ["DE", "Breisach", 48.032, 7.581], ["DE", "Neuenburg am Rhein", 47.814, 7.562], ["DE", "Weil am Rhein", 47.593, 7.621],
  ["CH", "Basel", 47.556, 7.588], ["CH", "Boncourt", 47.495, 7.014], ["CH", "Le Locle", 47.056, 6.749], ["CH", "Les Verrières", 46.905, 6.481],
  ["CH", "Vallorbe", 46.713, 6.379], ["CH", "Genève", 46.204, 6.143], ["CH", "Saint-Gingolph", 46.392, 6.806], ["CH", "Martigny", 46.103, 7.073],
];

const FICHIERS = [["FR", getFlux], ["ES", getEspagne], ["IT", getItalie], ["PT", getPortugal], ["HR", getCroatie], ["SI", getSlovenie]] as const;

export async function voisins(centre: Position, ici: string, carburant: Carburant): Promise<Voisin[]> {
  const majMin = prixDepuis(); // un prix trop ancien fausserait la comparaison
  const proches = paysAutour(centre.lat, centre.lng, DISTANCE_MAX_KM);
  const sortie: Voisin[] = [];
  await Promise.all([
    ...FICHIERS.filter(([p]) => p !== ici && proches.includes(p)).map(async ([pays, lire]) => {
      const { stations } = await lire();
      // La meilleure station tient compte de la route : 10 km de plus valent environ 1 centime par litre.
      let mieux: { v: Voisin; score: number } | null = null;
      for (const s of stations) {
        const p = s.prix[carburant] ?? (carburant === "E10" && s.pays ? s.prix.SP95 : undefined);
        if (!p || s.autoroute || (p.maj !== null && p.maj < majMin)) continue;
        const d = distanceKm(centre, s);
        if (d > DISTANCE_MAX_KM) continue;
        const score = p.valeur + d * 0.004;
        if (!mieux || score < mieux.score) mieux = { score, v: { pays, type: "station", prix: p.valeur, distanceKm: Math.round(d), lat: s.lat, lng: s.lng, nom: s.ville } };
      }
      if (mieux) sortie.push(mieux.v);
    }),
    ...[...new Set(PASSAGES.map(([p]) => p))].filter((p) => p !== ici).map(async (pays) => {
      const passage = PASSAGES.filter(([p]) => p === pays)
        .map(([, nom, lat, lng]) => ({ nom, lat, lng, d: distanceKm(centre, { lat, lng }) }))
        .sort((a, b) => a.d - b.d)[0];
      if (passage.d > DISTANCE_MAX_KM) return;
      const n = await prixNational(pays, carburant);
      if (n) sortie.push({ pays, ...n, distanceKm: Math.round(passage.d), lat: passage.lat, lng: passage.lng, nom: passage.nom });
    }),
  ].map((p) => p.catch((e) => console.error("[frontiere]", e))));
  return sortie.sort((a, b) => a.prix - b.prix);
}
