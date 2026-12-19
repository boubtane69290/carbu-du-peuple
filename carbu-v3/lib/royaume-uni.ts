// Royaume-Uni : Fuel Finder, service de l'État, Open Government Licence v3.0. Serveur uniquement.
// Avec FUEL_FINDER_ID et FUEL_FINDER_SECRET (gratuits) : l'API, prix à jour en 30 minutes.
// Sans clé : le fichier public, ou sa copie horaire si le service refuse notre serveur.
import { garder } from "@/lib/etranger";
import { plage, type Semaine } from "@/lib/horaires";
import { heureParis } from "@/lib/stations";
import type { Carburant, Station } from "@/lib/types";
import config from "@/data/config.json";

const BASE = "https://www.fuel-finder.service.gov.uk";
const FICHIER = `${BASE}/internal/v1.0.2/csv/get-latest-fuel-prices-csv`;
const LOT = 500;
// E5 est l'essence super (97 à 99) ; le gazole « premium » n'est pas comparé.
const CARBURANTS_GB: Record<string, Carburant> = { E10: "E10", E5: "SP98", B7_STANDARD: "Gazole", B7S: "Gazole" };
const JOURS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const propre = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
const vrai = (v: unknown) => v === true || /^true$/i.test(propre(v));

/** Certaines stations écrivent en livres (1.339) ou en dixièmes de penny (1339) au lieu de pence (133.9). Rend des livres. */
export function enLivres(v: unknown): number | null {
  let p = Number(propre(v) || NaN);
  if (p < 10) p *= 100;
  else if (p >= 800) p /= 10;
  return p >= 80 && p <= 400 ? Math.round(p * 10) / 1000 : null;
}

type Brut = Record<string, any>;

function horaires(jours: Brut | undefined): Semaine | undefined {
  const s: Semaine = JOURS.map((j) => {
    const x = jours?.[j];
    if (vrai(x?.is_24_hours)) return [[0, 1440]];
    const p = plage(propre(x?.open_time ?? x?.open).slice(0, 5), propre(x?.close_time ?? x?.close).slice(0, 5));
    return p ? [p] : null;
  });
  return s.every((j) => j === null) ? undefined : s;
}

/** Une station et ses prix, au format de l'API. null si elle est fermée ou mal placée. */
export function lireStation(s: Brut, prix: { fuel_type?: unknown; price?: unknown; price_last_updated?: unknown }[]): Station | null {
  const l = s.location ?? {};
  const lat = Number(propre(l.latitude) || NaN);
  const lng = Number(propre(l.longitude) || NaN);
  const id = propre(s.node_id);
  // Des coordonnées saisies à la main tombent parfois dans un autre pays.
  if (!/^\w{16,}$/.test(id) || !(lat > 49 && lat < 61.5 && lng > -9 && lng < 2.5) || vrai(s.temporary_closure) || vrai(s.permanent_closure)) return null;
  const sortie: Station = {
    id: `GB:${id.slice(0, 16)}`, pays: "GB", enseigne: propre(s.brand_name || s.trading_name).slice(0, 60) || null, lat, lng,
    cp: propre(l.postcode), ville: propre(l.city), adresse: propre([l.address_line_1, l.address_line_2].filter(Boolean).join(", ")),
    autoroute: vrai(s.is_motorway_service_station), automate24h: vrai(s.amenities?.twenty_four_hour_fuel), horaires: horaires(s.opening_times?.usual_days), prix: {},
  };
  for (const p of prix) {
    const c = CARBURANTS_GB[propre(p.fuel_type).toUpperCase()];
    const valeur = enLivres(p.price);
    const t = Date.parse(propre(p.price_last_updated));
    if (c && valeur) sortie.prix[c] = { valeur, maj: Number.isNaN(t) ? null : heureParis(t) };
  }
  return Object.keys(sortie.prix).length ? sortie : null;
}

function lignesCsv(texte: string): string[][] {
  const lignes: string[][] = [[]];
  // Un champ entre guillemets peut contenir une virgule, un guillemet doublé ou un retour à la ligne.
  for (const [, cite, nu, fin] of texte.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
    lignes[lignes.length - 1].push(cite !== undefined ? cite.replaceAll('""', '"') : nu);
    if (fin !== ",") {
      if (fin === "") break;
      lignes.push([]);
    }
  }
  return lignes;
}

/** Fichier public : « forecourts.location.city » devient { location: { city } }. */
export function parserCsv(texte: string): Station[] {
  const [entete, ...lignes] = lignesCsv(texte.replace(/^\uFEFF/, ""));
  const chemins = entete.map((e) => e.trim().replace(/^forecourts\./, "").split("."));
  return lignes.flatMap((l) => {
    if (l.length < entete.length / 2) return [];
    const s: Brut = {};
    chemins.forEach((c, i) => {
      let o = s;
      for (const k of c.slice(0, -1)) o = typeof o[k] === "object" ? o[k] : (o[k] = {});
      o[c[c.length - 1]] = l[i];
    });
    return lireStation(s, Object.entries(s.fuel_price ?? {}).map(([fuel_type, price]) => ({ fuel_type, price, price_last_updated: s.price_change_effective_timestamp?.[fuel_type] }))) ?? [];
  });
}

async function demander(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { cache: "no-store", signal: AbortSignal.timeout(40_000), ...init, headers: { "User-Agent": `FULLX/9 (${config.site}; ${config.email})`, Accept: "*/*", ...init.headers } });
}
const bonne = (r: Response) => {
  if (!r.ok) throw new Error(`Fuel Finder : HTTP ${r.status}`);
  return r;
};

async function parApi(client_id: string, client_secret: string): Promise<Station[]> {
  const j = await bonne(await demander(`${BASE}/api/v1/oauth/generate_access_token`, {
    method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ grant_type: "client_credentials", client_id, client_secret }),
  })).json();
  const jeton = j.data?.access_token ?? j.access_token;
  if (!jeton) throw new Error("Fuel Finder : pas de jeton");
  // Une seule demande à la fois, par lots : c'est la règle du service.
  const tout = async (chemin: string) => {
    const lu: Brut[] = [];
    for (let n = 1; n <= 40; n++) {
      const r = await demander(`${BASE}/api/v1/${chemin}?batch-number=${n}`, { headers: { Authorization: `Bearer ${jeton}`, Accept: "application/json" } });
      if (r.status === 404) break;
      const corps = await bonne(r).json();
      const lot: Brut[] = Array.isArray(corps) ? corps : (corps.data ?? []);
      lu.push(...lot);
      if (lot.length < LOT) break;
    }
    return lu;
  };
  const stations = await tout("pfs");
  const prix = new Map((await tout("pfs/fuel-prices")).map((p) => [p.node_id, p.fuel_prices ?? []]));
  return stations.flatMap((s) => lireStation(s, prix.get(s.node_id) ?? []) ?? []);
}

// Le service anglais refuse souvent les serveurs hors du Royaume-Uni. Cette copie publique du même fichier
// (dépôt « Fuel Finder Archive », refaite chaque heure, même licence) prend alors le relais.
const COPIE = "https://raw.githubusercontent.com/matthewgall/fuelfinder-archive/main/data.csv";

/** Une copie arrêtée depuis longtemps afficherait de faux prix : au-delà de 3 jours, elle est refusée. */
export function assezRecente(stations: Station[], maintenant = Date.now()): Station[] {
  const limite = heureParis(maintenant - 3 * 86_400_000);
  if (!stations.some((s) => Object.values(s.prix).some((p) => p?.maj && p.maj > limite))) throw new Error("Copie de Fuel Finder trop ancienne");
  return stations;
}
const parCopie = async () => assezRecente(parserCsv(await bonne(await demander(COPIE)).text()));

const parFichier = async () => {
  try {
    const lues = parserCsv(await bonne(await demander(FICHIER)).text());
    if (lues.length > 1000) return lues;
    throw new Error(`Fuel Finder : ${lues.length} stations seulement`);
  } catch (e) {
    console.warn("[Royaume-Uni] fichier officiel indisponible, copie publique utilisée", e);
    return parCopie();
  }
};

export const getRoyaumeUni = garder("Royaume-Uni", 30 * 60_000, async () => {
  const id = process.env.FUEL_FINDER_ID?.trim();
  const secret = process.env.FUEL_FINDER_SECRET?.trim();
  if (!id || !secret) return parFichier();
  return parApi(id, secret).catch((e) => (console.error("[Royaume-Uni]", e), parFichier()));
});
