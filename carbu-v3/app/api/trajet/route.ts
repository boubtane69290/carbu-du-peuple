// app/api/trajet/route.ts
// GET /api/trajet?de=45.764,4.835&vers=44.933,4.892&carburant=Gazole&ecart=2&pl=1&france=1
import { erreur, INDISPONIBLE, lireCarburant, lireFiltre, lireVehicule, nombre, position } from "@/lib/api";
import { garderLesMeilleures } from "@/lib/economie";
import { calculerItineraire, ItineraireIntrouvable } from "@/lib/itineraire";
import { cleTomTom, lieuxLeLong } from "@/lib/monde";
import { paysAutour } from "@/lib/pays";
import { chercherLeLong, moyenneDe } from "@/lib/recherche";
import { secondesRestantes } from "@/lib/stations";
import type { ReponseTrajet } from "@/lib/types";

const LIMITE = 100;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const carburant = lireCarburant(params);
  if (!carburant) return erreur("Carburant inconnu", 400);
  const de = position(params.get("de"));
  const vers = position(params.get("vers"));
  if (!de || !vers) return erreur("Indiquez un départ et une arrivée", 400);
  const ecartMax = nombre(params, "ecart") ?? 2;
  if (!(ecartMax >= 0.5 && ecartMax <= 10)) return erreur("Écart attendu : 0,5 à 10 km", 400);
  const camion = params.get("pl") === "1";
  const france = params.get("france") !== "0" && [de, vers].every((p) => paysAutour(p.lat, p.lng, 0).includes("FR"));

  let route;
  try {
    route = await calculerItineraire(de, vers, { camion, france }).catch((e) => {
      // L'IGN s'arrête à la frontière : on retente avec le service mondial.
      if (france && e instanceof ItineraireIntrouvable && cleTomTom()) return calculerItineraire(de, vers, { camion, france: false });
      throw e;
    });
  } catch (e) {
    if (e instanceof ItineraireIntrouvable) return erreur("Aucune route trouvée entre ces deux lieux.", 404);
    console.error("[trajet]", e);
    return erreur("Le calcul d'itinéraire ne répond pas. Réessayez dans une minute.", 503);
  }
  if (!route) return erreur("Le calcul de trajet hors de France n'est pas encore activé.", 501);

  let trouve;
  try {
    trouve = await chercherLeLong(route, ecartMax, carburant, camion, lireFiltre(params));
  } catch {
    return erreur(INDISPONIBLE, 503);
  }
  const { stations, manquants } = trouve;
  stations.sort((a, b) => a.prix - b.prix || a.distanceKm - b.distanceKm);
  // Hors de France, une partie de la route peut traverser des pays sans prix publics.
  const sansPrix = route.source === "IGN" || france ? [] : await lieuxLeLong("carburant", route, ecartMax).catch(() => []);
  const proches = (l: { lat: number; lng: number }) => stations.some((s) => Math.abs(s.lat - l.lat) < 0.0015 && Math.abs(s.lng - l.lng) < 0.002);

  const reponse: ReponseTrajet = {
    carburant,
    distanceKm: Math.round(route.distanceKm),
    dureeMin: Math.round(route.dureeMin),
    ecartKm: ecartMax,
    total: stations.length,
    moyenne: moyenneDe(stations),
    recupereLe: new Date(trouve.recupereLe).toISOString(),
    perime: trouve.perime,
    manquants,
    stations: garderLesMeilleures(stations, LIMITE, lireVehicule(params)),
    sansPrix: sansPrix.filter((l) => !proches(l)),
    camion: route.camion,
    source: route.source,
  };
  return Response.json(reponse, {
    headers: { "Cache-Control": `private, max-age=${manquants.length ? 0 : secondesRestantes(trouve.recupereLe)}` },
  });
}
