// app/api/stations/route.ts
// GET /api/stations?lat=48.85&lng=2.35&carburant=Gazole&rayon=10&limite=40&pl=1
// GET /api/stations?…&service=lavage,douches&carte=dkv    (France, voir lib/services.ts)
// GET /api/stations?…&ouvert=1                            (stations ouvertes ou avec automate)
// GET /api/stations?cp=33000&carburant=E10                (France)
// GET /api/stations?ids=45000001,ES:1234                  (stations favorites)
// La position suffit à savoir quels pays interroger : près d'une frontière, les deux côtés s'affichent.
import { erreur, INDISPONIBLE, lireCarburant, lireFiltre, lireVehicule, nombre } from "@/lib/api";
import { garderLesMeilleures } from "@/lib/economie";
import { chercherAutour, lireStations, moyenneDe, type Trouvailles } from "@/lib/recherche";
import { getFlux, localiserCp, secondesRestantes } from "@/lib/stations";
import { CARBURANTS, type Centre, type ReponseFavoris, type ReponseStations, type StationResultat } from "@/lib/types";

async function favoris(ids: string) {
  const liste = ids.split(",").filter((id) => /^([A-Z]{2}:)?\w{1,20}$/.test(id)).slice(0, 50);
  if (liste.length === 0) return erreur("Aucune station demandée", 400);
  try {
    const { stations, perime, recupereLe } = await lireStations(liste);
    const reponse: ReponseFavoris = { perime, stations };
    return Response.json(reponse, { headers: { "Cache-Control": `private, max-age=${secondesRestantes(recupereLe)}` } });
  } catch {
    return erreur(INDISPONIBLE, 503);
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const ids = params.get("ids");
  if (ids !== null) return favoris(ids);

  /* 1. Validation */
  const carburant = lireCarburant(params);
  if (!carburant) {
    return erreur(`Carburant inconnu. Valeurs possibles : ${CARBURANTS.join(", ")}`, 400);
  }

  const rayonKm = nombre(params, "rayon") ?? 10;
  if (!(rayonKm >= 1 && rayonKm <= 50)) return erreur("Rayon attendu : 1 à 50 km", 400);

  const limite = nombre(params, "limite") ?? 40;
  if (!(Number.isInteger(limite) && limite >= 1 && limite <= 100)) {
    return erreur("Limite attendue : 1 à 100", 400);
  }

  const lat = nombre(params, "lat");
  const lng = nombre(params, "lng");
  const cp = params.get("cp")?.trim();
  const avecGps = lat !== undefined || lng !== undefined;

  if (avecGps) {
    if (!(Math.abs(lat ?? NaN) <= 90 && Math.abs(lng ?? NaN) <= 180)) {
      return erreur("Coordonnées lat/lng invalides", 400);
    }
  } else if (!cp) {
    return erreur("Indiquez lat et lng, ou un code postal (cp)", 400);
  } else if (!/^\d{5}$/.test(cp)) {
    return erreur("Code postal invalide (5 chiffres attendus)", 400);
  }

  /* 2. Point de départ, puis prix officiels */
  let trouve: Trouvailles;
  let centre: Centre | null;
  try {
    centre = avecGps ? { lat: lat!, lng: lng!, nom: null } : await localiserCp(cp!, (await getFlux()).stations);
    if (!centre) return erreur("Code postal introuvable", 404);
    trouve = await chercherAutour(centre, rayonKm, carburant, params.get("pl") === "1", lireFiltre(params));
  } catch {
    return erreur(INDISPONIBLE, 503);
  }

  /* 3. Tri : prix croissant, puis distance */
  const trouvees = trouve.stations;
  // Une station d'autoroute n'est pas une référence utile : elle est rarement accessible.
  const horsAutoroute = trouvees.filter((s) => !s.autoroute);
  const plusProche = (horsAutoroute.length > 0 ? horsAutoroute : trouvees).reduce<
    StationResultat | null
  >((min, s) => (!min || s.distanceKm < min.distanceKm ? s : min), null);
  trouvees.sort((a, b) => a.prix - b.prix || a.distanceKm - b.distanceKm);

  const reponse: ReponseStations = {
    carburant,
    centre,
    rayonKm,
    total: trouvees.length,
    recupereLe: new Date(trouve.recupereLe).toISOString(),
    perime: trouve.perime,
    manquants: trouve.manquants,
    plusProche,
    moyenne: moyenneDe(trouvees),
    stations: garderLesMeilleures(trouvees, limite, lireVehicule(params)),
    ruptures: trouve.ruptures,
    penurie: trouve.penurie,
  };

  // Le navigateur ne garde jamais la réponse au-delà des 10 minutes du flux, ni une réponse incomplète.
  // "private" : l'URL peut contenir la position GPS de l'utilisateur.
  return Response.json(reponse, {
    headers: {
      "Cache-Control": `private, max-age=${trouve.manquants.length ? 0 : secondesRestantes(trouve.recupereLe)}`,
    },
  });
}
