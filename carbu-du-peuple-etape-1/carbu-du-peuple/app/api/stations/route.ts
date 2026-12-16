// app/api/stations/route.ts
// GET /api/stations?lat=48.85&lng=2.35&carburant=Gazole&rayon=10&limite=40
// GET /api/stations?cp=33000&carburant=E10
// GET /api/stations?ids=45000001,45000002   (stations favorites)
import { cleStation, getEnseignes } from "@/lib/enseignes";
import {
  type Flux,
  distanceKm,
  getFlux,
  heureParis,
  localiserCp,
  parisVersIso,
  secondesRestantes,
} from "@/lib/stations";
import {
  CARBURANTS,
  type ReponseFavoris,
  type ReponseStations,
  type Station,
  type StationResultat,
} from "@/lib/types";

const AGE_MAX_JOURS = 30; // un prix plus ancien n'est plus crédible

function erreur(message: string, status: number) {
  return Response.json(
    { erreur: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/** Lit un nombre : undefined si absent, NaN si illisible. */
function nombre(params: URLSearchParams, cle: string): number | undefined {
  const brut = params.get(cle)?.trim();
  return brut ? Number(brut.replace(",", ".")) : undefined;
}

const INDISPONIBLE = "Les prix officiels sont momentanément indisponibles. Réessayez dans une minute.";

/** Tous les prix des stations demandées, sans notion de distance. */
async function favoris(ids: string) {
  const liste = new Set(ids.split(",").filter((id) => /^\w{1,12}$/.test(id)).slice(0, 50));
  if (liste.size === 0) return erreur("Aucune station demandée", 400);
  let flux: Flux;
  let enseignes: Map<string, string>;
  try {
    [flux, enseignes] = await Promise.all([getFlux(), getEnseignes()]);
  } catch {
    return erreur(INDISPONIBLE, 503);
  }
  const reponse: ReponseFavoris = {
    perime: flux.perime,
    stations: flux.stations
      .filter((s) => liste.has(s.id))
      .map((s): Station => ({
        ...s,
        enseigne: enseignes.get(cleStation(s.id)) ?? null,
        prix: Object.fromEntries(
          Object.entries(s.prix).map(([nom, p]) => [
            nom,
            { valeur: p.valeur, maj: p.maj && parisVersIso(p.maj) },
          ]),
        ),
      })),
  };
  return Response.json(reponse, {
    headers: { "Cache-Control": `private, max-age=${secondesRestantes(flux.recupereLe)}` },
  });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const ids = params.get("ids");
  if (ids !== null) return favoris(ids);

  /* 1. Validation */
  const demande = (params.get("carburant") ?? "Gazole").toLowerCase();
  const carburant = CARBURANTS.find((c) => c.toLowerCase() === demande);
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

  /* 2. Données officielles (cache de 10 minutes) */
  let flux: Flux;
  let enseignes: Map<string, string>;
  try {
    [flux, enseignes] = await Promise.all([getFlux(), getEnseignes()]);
  } catch {
    return erreur(INDISPONIBLE, 503);
  }

  /* 3. Point de départ */
  const centre = avecGps
    ? { lat: lat!, lng: lng!, nom: null }
    : await localiserCp(cp!, flux.stations);
  if (!centre) return erreur("Code postal introuvable", 404);

  /* 4. Filtre par carburant, fraîcheur du prix et distance */
  const majMin = heureParis(Date.now() - AGE_MAX_JOURS * 86_400_000);
  const trouvees: StationResultat[] = [];
  for (const station of flux.stations) {
    const p = station.prix[carburant];
    if (!p?.maj || p.maj < majMin) continue;
    const distance = distanceKm(centre, station);
    if (distance > rayonKm) continue;
    trouvees.push({
      ...station,
      enseigne: enseignes.get(cleStation(station.id)) ?? null,
      prix: p.valeur,
      maj: parisVersIso(p.maj),
      distanceKm: Math.round(distance * 100) / 100,
    });
  }

  /* 5. Tri : prix croissant, puis distance */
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
    recupereLe: new Date(flux.recupereLe).toISOString(),
    perime: flux.perime,
    plusProche,
    stations: trouvees.slice(0, limite),
  };

  // Le navigateur ne garde jamais la réponse au-delà des 10 minutes du flux.
  // "private" : l'URL peut contenir la position GPS de l'utilisateur.
  return Response.json(reponse, {
    headers: {
      "Cache-Control": `private, max-age=${secondesRestantes(flux.recupereLe)}`,
    },
  });
}
