// app/api/trajet/route.ts
// GET /api/trajet?de=45.764,4.835&vers=44.933,4.892&carburant=Gazole&ecart=2
import { AGE_MAX_JOURS, erreur, INDISPONIBLE, lireCarburant, nombre } from "@/lib/api";
import { cleStation, getEnseignes } from "@/lib/enseignes";
import { calculerItineraire, ItineraireIntrouvable, mesureur } from "@/lib/itineraire";
import { getFlux, heureParis, parisVersIso, type Position, secondesRestantes } from "@/lib/stations";
import type { ReponseTrajet, StationTrajet } from "@/lib/types";

const LIMITE = 100;

function position(texte: string | null): Position | null {
  const m = /^(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(texte?.trim() ?? "");
  if (!m) return null;
  const p = { lat: Number(m[1]), lng: Number(m[2]) };
  return Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? p : null;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const carburant = lireCarburant(params);
  if (!carburant) return erreur("Carburant inconnu", 400);
  const de = position(params.get("de"));
  const vers = position(params.get("vers"));
  if (!de || !vers) return erreur("Indiquez un départ et une arrivée", 400);
  const ecartMax = nombre(params, "ecart") ?? 2;
  if (!(ecartMax >= 0.5 && ecartMax <= 10)) return erreur("Écart attendu : 0,5 à 10 km", 400);

  const [prix, enseignes, route] = await Promise.allSettled([
    getFlux(),
    getEnseignes(),
    calculerItineraire(de, vers),
  ]);
  if (prix.status === "rejected") return erreur(INDISPONIBLE, 503);
  if (route.status === "rejected") {
    if (route.reason instanceof ItineraireIntrouvable) {
      return erreur("Aucune route trouvée entre ces deux lieux. Le calcul fonctionne en France seulement.", 404);
    }
    console.error("[trajet]", route.reason);
    return erreur("Le calcul d'itinéraire ne répond pas. Réessayez dans une minute.", 503);
  }

  const flux = prix.value;
  const noms = enseignes.status === "fulfilled" ? enseignes.value : new Map<string, string>();
  const mesurer = mesureur(route.value, ecartMax);
  const majMin = heureParis(Date.now() - AGE_MAX_JOURS * 86_400_000);

  const trouvees: StationTrajet[] = [];
  for (const s of flux.stations) {
    const p = s.prix[carburant];
    if (!p?.maj || p.maj < majMin) continue;
    const m = mesurer(s);
    if (!m) continue;
    trouvees.push({
      ...s,
      enseigne: noms.get(cleStation(s.id)) ?? null,
      prix: p.valeur,
      maj: parisVersIso(p.maj),
      distanceKm: Math.round(m.ecartKm * 100) / 100,
      kmTrajet: Math.round(m.km),
    });
  }
  trouvees.sort((a, b) => a.prix - b.prix || a.distanceKm - b.distanceKm);

  const reponse: ReponseTrajet = {
    carburant,
    distanceKm: Math.round(route.value.distanceKm),
    dureeMin: Math.round(route.value.dureeMin),
    ecartKm: ecartMax,
    total: trouvees.length,
    recupereLe: new Date(flux.recupereLe).toISOString(),
    perime: flux.perime,
    stations: trouvees.slice(0, LIMITE),
  };
  return Response.json(reponse, {
    headers: { "Cache-Control": `private, max-age=${secondesRestantes(flux.recupereLe)}` },
  });
}
