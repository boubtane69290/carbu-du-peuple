// Stations, bornes et villes du monde entier, sans prix. Serveur uniquement.
// Avec TOMTOM_CLE (gratuite, usage commercial autorisé) : TomTom.
// Sans clé : OpenStreetMap, par Overpass de Private.coffee (usage commercial autorisé) et Nominatim (1 requête par seconde).
import config from "@/data/config.json";
import { mesureur, type Itineraire } from "@/lib/itineraire";
import { distanceKm, type Position } from "@/lib/stations";
import type { Lieu, ReponseLieux } from "@/lib/types";

export const cleTomTom = () => process.env.TOMTOM_CLE?.trim() || "";
const OVERPASS = process.env.OVERPASS_URL?.trim() || "https://overpass.private.coffee/api/interpreter";
// Ces services demandent à savoir qui les appelle.
const AGENT = `FULLX/9 (${config.site}; ${config.email})`;

export class ServiceIndisponible extends Error {}

const cache = new Map<string, { quand: number; valeur: unknown }>();
async function garder<T>(cle: string, ms: number, f: () => Promise<T>): Promise<T> {
  const connu = cache.get(cle);
  if (connu && Date.now() - connu.quand < ms) return connu.valeur as T;
  const valeur = await f();
  if (cache.size >= 500) cache.delete(cache.keys().next().value!);
  cache.set(cle, { quand: Date.now(), valeur });
  return valeur;
}

async function json(url: string, ms: number, init: RequestInit = {}) {
  let rep: Response;
  try {
    rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(ms), ...init, headers: { "User-Agent": AGENT, ...init.headers } });
  } catch (e) {
    throw new ServiceIndisponible(String(e));
  }
  if (!rep.ok) throw new ServiceIndisponible(`HTTP ${rep.status} ${new URL(url).host}`);
  return rep.json().catch(() => {
    throw new ServiceIndisponible(`réponse illisible ${new URL(url).host}`);
  });
}

const propre = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/* ---------------------------------- TomTom -------------------------------- */

const CATEGORIES = { carburant: "7311", borne: "7309" } as const;
const PRISES: Record<string, string> = {
  IEC62196Type2CCS: "Combo CCS", IEC62196Type1CCS: "Combo CCS", IEC62196Type2CableAttached: "Type 2", IEC62196Type2Outlet: "Type 2",
  IEC62196Type1: "Type 1", Chademo: "CHAdeMO", StandardHouseholdCountrySpecific: "Prise classique", Tesla: "Tesla",
};

function deTomTom(type: Lieu["type"], r: any): Lieu {
  const c = (r.chargingPark?.connectors ?? []) as { connectorType: string; ratedPowerKW?: number }[];
  return {
    id: `tt${r.id}`,
    type,
    nom: propre(r.poi?.brands?.[0]?.name || r.poi?.name) || null,
    adresse: propre([r.address?.streetNumber, r.address?.streetName].filter(Boolean).join(" ")),
    ville: propre([r.address?.postalCode, r.address?.municipality].filter(Boolean).join(" ")),
    lat: r.position.lat,
    lng: r.position.lon,
    distanceKm: 0,
    ...(c.length ? { puissance: Math.max(...c.map((x) => x.ratedPowerKW ?? 0)) || undefined, prises: [...new Set(c.map((x) => PRISES[x.connectorType]).filter(Boolean))] } : {}),
  };
}

/* ------------------------------ OpenStreetMap ----------------------------- */

function deOsm(type: Lieu["type"], e: any): Lieu | null {
  const t = (e.tags ?? {}) as Record<string, string>;
  const lat = e.lat ?? e.center?.lat;
  const lng = e.lon ?? e.center?.lon;
  if (typeof lat !== "number" || typeof lng !== "number" || t.access === "private") return null;
  const prises = [["socket:type2_combo", "Combo CCS"], ["socket:type2", "Type 2"], ["socket:chademo", "CHAdeMO"]].filter(([k]) => t[k] && t[k] !== "no").map(([, n]) => n);
  const kw = Math.max(0, ...Object.entries(t).filter(([k]) => /^socket:.*:output$/.test(k)).map(([, v]) => Number.parseFloat(v)).filter((n) => n > 0 && n <= 1000));
  return {
    id: `osm${e.type?.[0]}${e.id}`,
    type,
    nom: propre(t.brand || t.name || t.operator) || null,
    adresse: propre([t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ")),
    ville: propre([t["addr:postcode"], t["addr:city"]].filter(Boolean).join(" ")),
    lat,
    lng,
    distanceKm: 0,
    ...(t.hgv === "yes" || t.hgv === "designated" || t["fuel:HGV_diesel"] === "yes" ? { poidsLourds: true } : {}),
    ...(t.opening_hours === "24/7" ? { ouvert24h: true } : {}),
    ...(kw ? { puissance: Math.round(kw) } : {}),
    ...(prises.length ? { prises } : {}),
  };
}

/** Lieux autour d'un point, du plus proche au plus éloigné. La position est arrondie à 1 km pour partager le cache. */
export async function lieuxAutour(type: Lieu["type"], c: Position, rayonKm: number): Promise<ReponseLieux> {
  const a = { lat: Math.round(c.lat * 100) / 100, lng: Math.round(c.lng * 100) / 100 };
  const tt = cleTomTom();
  const lire = (km: number) =>
    garder(`${type}${km}${a.lat},${a.lng}`, 6 * 3600_000, async (): Promise<Lieu[]> => {
      if (tt) {
        const q = new URLSearchParams({ key: tt, lat: String(a.lat), lon: String(a.lng), radius: String(km * 1000), limit: "100", categorySet: CATEGORIES[type] });
        const nom = type === "borne" ? "electric vehicle station" : "petrol station";
        const r = await json(`https://api.tomtom.com/search/2/categorySearch/${encodeURIComponent(nom)}.json?${q}`, 10_000);
        return (r.results ?? []).map((x: any) => deTomTom(type, x));
      }
      const filtre = type === "borne" ? "charging_station" : "fuel";
      const r = await json(OVERPASS, 20_000, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: `[out:json][timeout:15];nwr["amenity"="${filtre}"](around:${km * 1000},${a.lat},${a.lng});out center tags 300;` }).toString(),
      });
      if (r.remark && !(r.elements ?? []).length) throw new ServiceIndisponible(r.remark);
      return (r.elements ?? []).flatMap((e: any) => deOsm(type, e) ?? []);
    });
  // On commence près : en ville, cela évite de tout télécharger. On élargit s'il y a peu de résultats.
  let km = Math.min(rayonKm, 5);
  let lieux = await lire(km);
  for (const suivant of [15, 50]) {
    if (lieux.length >= 10 || km >= rayonKm) break;
    km = Math.min(rayonKm, suivant);
    lieux = await lire(km);
  }
  return {
    source: tt ? "TomTom" : "OpenStreetMap",
    rayonKm: km,
    lieux: lieux
      .map((l) => ({ ...l, distanceKm: Math.round(distanceKm(c, l) * 100) / 100 }))
      .filter((l) => l.distanceKm <= km + 1)
      .sort((x, y) => x.distanceKm - y.distanceKm)
      .slice(0, 60),
  };
}

/** Lieux le long d'une route (TomTom seulement). */
export async function lieuxLeLong(type: Lieu["type"], route: Itineraire, ecartKm: number): Promise<Lieu[]> {
  const tt = cleTomTom();
  if (!tt) return [];
  const mesurer = mesureur(route, ecartKm);
  // Le service renvoie 20 lieux par appel : on coupe la route en tronçons de 60 km ou plus.
  const troncons = Math.min(12, Math.max(1, Math.ceil(route.distanceKm / 60)));
  const taille = Math.ceil(route.points.length / troncons);
  const vus = new Map<string, Lieu>();
  const q = new URLSearchParams({ key: tt, maxDetourTime: "900", limit: "20", categorySet: CATEGORIES[type] });
  const nom = encodeURIComponent(type === "borne" ? "electric vehicle station" : "petrol station");
  for (let i = 0; i < troncons; i += 3) {
    const lots = await Promise.allSettled(
      [i, i + 1, i + 2].filter((n) => n < troncons).map((n) => {
        const morceau = route.points.slice(n * taille, (n + 1) * taille + 1);
        const pas = Math.max(1, Math.ceil(morceau.length / 200));
        const points = morceau.filter((_, k) => k % pas === 0 || k === morceau.length - 1).map((p) => ({ lat: p.lat, lon: p.lng }));
        if (points.length < 2) return Promise.resolve({ results: [] });
        return json(`https://api.tomtom.com/search/2/searchAlongRoute/${nom}.json?${q}`, 10_000, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ route: { points } }),
        });
      }),
    );
    for (const l of lots) {
      if (l.status === "rejected") continue;
      for (const r of l.value.results ?? []) {
        const lieu = deTomTom(type, r);
        const m = mesurer(lieu);
        if (m) vus.set(lieu.id, { ...lieu, distanceKm: Math.round(m.ecartKm * 100) / 100, kmTrajet: Math.round(m.km) });
      }
    }
  }
  return [...vus.values()].sort((a, b) => a.kmTrajet! - b.kmTrajet!).slice(0, 100);
}

/* ----------------------------------- Villes ------------------------------- */

export interface VilleMonde {
  nom: string;
  region: string;
  lat: number;
  lng: number;
}

let file: Promise<unknown> = Promise.resolve();
/** Nominatim accepte une requête par seconde : on les met à la queue. */
function chacunSonTour<T>(f: () => Promise<T>): Promise<T> {
  const tour = file.then(f, f);
  file = tour.then(
    () => new Promise((ok) => setTimeout(ok, 1100)),
    () => new Promise((ok) => setTimeout(ok, 1100)),
  );
  return tour;
}

export function villesMonde(pays: string, texte: string, langue: string): Promise<VilleMonde[]> {
  const q = texte.trim().toLowerCase().slice(0, 80);
  return garder(`v${pays}${langue}${q}`, 7 * 86_400_000, async () => {
    const tt = cleTomTom();
    if (tt) {
      const p = new URLSearchParams({ key: tt, countrySet: pays, limit: "6", entityTypeSet: "Municipality,MunicipalitySubdivision,PostalCodeArea", language: langue });
      const r = await json(`https://api.tomtom.com/search/2/geocode/${encodeURIComponent(q)}.json?${p}`, 8_000);
      return (r.results ?? []).map((x: any): VilleMonde => ({
        nom: propre(x.address?.municipalitySubdivision || x.address?.municipality || x.address?.freeformAddress),
        region: propre(x.address?.countrySubdivisionName || x.address?.countrySubdivision),
        lat: x.position.lat,
        lng: x.position.lon,
      }));
    }
    const p = new URLSearchParams({ q, countrycodes: pays.toLowerCase(), format: "jsonv2", limit: "6", addressdetails: "1", "accept-language": langue });
    const r = (await chacunSonTour(() => json(`https://nominatim.openstreetmap.org/search?${p}`, 8_000))) as any[];
    return r
      .filter((x) => ["boundary", "place"].includes(x.category))
      .map((x) => ({ nom: propre(x.name || x.display_name?.split(",")[0]), region: propre(x.address?.state || x.address?.region || x.address?.county), lat: Number(x.lat), lng: Number(x.lon) }));
  });
}
