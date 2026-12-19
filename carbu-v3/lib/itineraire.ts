// Itinéraire routier : service public de la Géoplateforme (IGN), sans clé. Serveur uniquement.
import { cleTomTom } from "@/lib/monde";
import { distanceKm, type Position } from "@/lib/stations";

const URL_IGN = "https://data.geopf.fr/navigation/itineraire";
const TIMEOUT_MS = 12_000;
const PAS_KM = 0.1; // un point tous les 100 m suffit et accélère le calcul
const CACHE_MAX = 100;

export interface Itineraire {
  source: "IGN" | "TomTom";
  camion: boolean;
  points: Position[];
  cumul: number[]; // km depuis le départ, pour chaque point
  distanceKm: number;
  dureeMin: number;
}

export class ItineraireIntrouvable extends Error {}

const cache = new Map<string, Itineraire>();

const garder = (cle: string, i: Itineraire) => {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(cle, i);
  return i;
};

/** Ne garde qu'un point tous les 100 m et mesure la distance parcourue. */
function alleger(brut: Position[]) {
  const points: Position[] = [];
  const cumul: number[] = [];
  let total = 0;
  brut.forEach((p, i) => {
    if (i > 0) total += distanceKm(brut[i - 1], p);
    if (i === 0 || i === brut.length - 1 || total - cumul[cumul.length - 1] >= PAS_KM) {
      points.push(p);
      cumul.push(total);
    }
  });
  return { points, cumul, total };
}

/**
 * France : IGN. Ailleurs, et pour les poids lourds : TomTom, si une clé est installée.
 * `null` : l'itinéraire sort de France et aucune clé n'est installée.
 */
export async function calculerItineraire(de: Position, vers: Position, options: { camion?: boolean; france?: boolean; sansAutoroute?: boolean } = {}): Promise<Itineraire | null> {
  const { camion = false, france = true, sansAutoroute = false } = options;
  const tomtom = cleTomTom();
  if (tomtom && (camion || !france)) {
    const cle = `T${camion}${sansAutoroute}${[de.lng, de.lat, vers.lng, vers.lat].join(",")}`;
    const connu = cache.get(cle);
    if (connu) return connu;
    const q = new URLSearchParams({ key: tomtom, routeType: "fastest", traffic: "false", travelMode: camion ? "truck" : "car", ...(camion ? { vehicleCommercial: "true" } : {}), ...(sansAutoroute ? { avoid: "motorways" } : {}) });
    const rep = await fetch(`https://api.tomtom.com/routing/1/calculateRoute/${de.lat},${de.lng}:${vers.lat},${vers.lng}/json?${q}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (rep.status === 400) throw new ItineraireIntrouvable();
    if (rep.ok) {
      const r = (await rep.json()).routes?.[0];
      const brut = (r?.legs ?? []).flatMap((l: any) => l.points.map((p: any) => ({ lat: p.latitude, lng: p.longitude }))) as Position[];
      if (brut.length < 2) throw new ItineraireIntrouvable();
      const { points, cumul, total } = alleger(brut);
      return garder(cle, { points, cumul, distanceKm: r.summary.lengthInMeters / 1000 || total, dureeMin: r.summary.travelTimeInSeconds / 60, source: "TomTom", camion });
    }
    console.error("[itineraire] TomTom", rep.status);
    if (!france) throw new Error(`Itinéraire : HTTP ${rep.status}`);
  }
  if (!france) return null;

  const cle = `${sansAutoroute ? "S" : ""}${[de.lng, de.lat, vers.lng, vers.lat].join(",")}`;
  const connu = cache.get(cle);
  if (connu) return connu;

  const url = new URL(URL_IGN);
  const params = {
    resource: "bdtopo-osrm",
    start: `${de.lng},${de.lat}`,
    end: `${vers.lng},${vers.lat}`,
    profile: "car",
    optimization: "fastest",
    geometryFormat: "geojson",
    getSteps: "false",
    getBbox: "false",
    distanceUnit: "kilometer",
    timeUnit: "minute",
    crs: "EPSG:4326",
    ...(sansAutoroute ? { constraints: JSON.stringify({ constraintType: "banned", key: "wayType", operator: "=", value: "autoroute" }) } : {}),
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (rep.status >= 400 && rep.status < 500 && rep.status !== 429) throw new ItineraireIntrouvable();
  if (!rep.ok) throw new Error(`Itinéraire : HTTP ${rep.status}`);
  const corps = await rep.json();
  const brut = corps?.geometry?.coordinates as [number, number][] | undefined;
  if (!Array.isArray(brut) || brut.length < 2) throw new ItineraireIntrouvable();

  const { points, cumul, total } = alleger(brut.map(([lng, lat]) => ({ lat, lng })));
  return garder(cle, { points, cumul, distanceKm: Number(corps.distance) || total, dureeMin: Number(corps.duration) || 0, source: "IGN", camion: false });
}

/**
 * Prépare la mesure de l'écart entre un lieu et la route.
 * Renvoie null si le lieu est à plus de `ecartMax` km.
 */
export function mesureur({ points, cumul }: Itineraire, ecartMax: number) {
  const KM_LAT = 111.195;
  const margeLat = ecartMax / KM_LAT;
  // Un seul passage : la route est coupée en blocs dont on connaît les limites.
  const TAILLE = 40;
  const blocs: { debut: number; fin: number; s: number; n: number; o: number; e: number }[] = [];
  for (let d = 0; d < points.length - 1; d += TAILLE) {
    const f = Math.min(d + TAILLE, points.length - 1);
    const b = { debut: d, fin: f, s: 90, n: -90, o: 180, e: -180 };
    for (let i = d; i <= f; i++) {
      b.s = Math.min(b.s, points[i].lat);
      b.n = Math.max(b.n, points[i].lat);
      b.o = Math.min(b.o, points[i].lng);
      b.e = Math.max(b.e, points[i].lng);
    }
    blocs.push(b);
  }

  return (p: Position): { ecartKm: number; km: number } | null => {
    const kmLng = KM_LAT * Math.cos((p.lat * Math.PI) / 180);
    const margeLng = ecartMax / kmLng;
    let meilleur = Infinity;
    let km = 0;
    for (const b of blocs) {
      if (p.lat < b.s - margeLat || p.lat > b.n + margeLat) continue;
      if (p.lng < b.o - margeLng || p.lng > b.e + margeLng) continue;
      for (let i = b.debut; i < b.fin; i++) {
        // Repère plan centré sur le lieu, en km.
        const ax = (points[i].lng - p.lng) * kmLng;
        const ay = (points[i].lat - p.lat) * KM_LAT;
        const dx = (points[i + 1].lng - points[i].lng) * kmLng;
        const dy = (points[i + 1].lat - points[i].lat) * KM_LAT;
        const l2 = dx * dx + dy * dy;
        const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2));
        const d = Math.hypot(ax + t * dx, ay + t * dy);
        if (d < meilleur) {
          meilleur = d;
          km = cumul[i] + t * (cumul[i + 1] - cumul[i]);
        }
      }
    }
    return meilleur <= ecartMax ? { ecartKm: meilleur, km } : null;
  };
}
