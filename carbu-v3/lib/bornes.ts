// Bornes de recharge : base nationale IRVE (Point d'accès national, Licence Ouverte 2.0),
// interrogée par zone grâce à l'API tabulaire de data.gouv.fr. Serveur uniquement.
import { distanceKm, parisVersIso, type Position } from "@/lib/stations";
import type { Borne } from "@/lib/types";

const API = "https://tabular-api.data.gouv.fr/api/resources";
const FIXE = "4ca78c71-4ea4-475d-bd3a-d4aef88f7bf8";
const DIRECT = "89185b1f-f958-4c5b-9282-399a66ecee97";
const PAGE = 200; // maximum accepté par l'API
const TIMEOUT_MS = 12_000;
const CACHE_MS = 60 * 60 * 1000; // l'emplacement des bornes change au plus une fois par jour
const CACHE_MAX = 60;
const DIRECT_AGE_MAX_MS = 24 * 60 * 60 * 1000; // au-delà, l'état « libre » n'est plus crédible

const COLONNES = [
  "id_pdc_itinerance", "id_station_itinerance", "nom_enseigne", "nom_operateur", "nom_station", "adresse_station",
  "puissance_nominale", "prise_type_ef", "prise_type_2", "prise_type_combo_ccs", "prise_type_chademo", "gratuit",
  "paiement_cb", "tarification", "condition_acces", "horaires", "consolidated_latitude", "consolidated_longitude",
  "deduplication_status",
].join(",");

export interface Zone {
  s: number;
  n: number;
  o: number;
  e: number;
}

type Ligne = Record<string, unknown>;
interface Page {
  data: Ligne[];
  meta: { total: number };
}

const cache = new Map<string, { quand: number; page: Page }>();

async function lire(ressource: string, params: Record<string, string>): Promise<Page> {
  const rep = await fetch(`${API}/${ressource}/data/?${new URLSearchParams(params)}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!rep.ok) throw new Error(`Bornes : HTTP ${rep.status}`);
  return rep.json();
}

async function page(z: Zone, puissance: number, numero: number): Promise<Page> {
  const params: Record<string, string> = {
    consolidated_latitude__greater: z.s.toFixed(4),
    consolidated_latitude__less: z.n.toFixed(4),
    consolidated_longitude__greater: z.o.toFixed(4),
    consolidated_longitude__less: z.e.toFixed(4),
    columns: COLONNES,
    page_size: String(PAGE),
    page: String(numero),
    id_pdc_itinerance__sort: "asc", // ordre stable d'une page à l'autre
  };
  if (puissance > 0) params.puissance_nominale__greater = String(puissance);
  const cle = JSON.stringify(params);
  const connu = cache.get(cle);
  if (connu && Date.now() - connu.quand < CACHE_MS) return connu.page;
  const p = await lire(FIXE, params);
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(cle, { quand: Date.now(), page: p });
  return p;
}

/** Exécute les tâches par petits groupes, pour ménager l'API de l'État. */
export async function parGroupes<T, R>(liste: T[], taille: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const sorties: R[] = [];
  for (let i = 0; i < liste.length; i += taille) {
    sorties.push(...(await Promise.all(liste.slice(i, i + taille).map(f))));
  }
  return sorties;
}

/** Points de charge d'une zone. `complet` vaut false s'il y en avait trop pour tout lire. */
export async function lireZone(z: Zone, puissance: number, pagesMax: number): Promise<{ lignes: Ligne[]; total: number; complet: boolean }> {
  const premiere = await page(z, puissance, 1);
  const total = premiere.meta.total;
  const pages = Math.ceil(total / PAGE);
  const suite = Array.from({ length: Math.min(pages, pagesMax) - 1 }, (_, i) => i + 2);
  const autres = await parGroupes(suite, 4, (n) => page(z, puissance, n));
  return { lignes: [premiere, ...autres].flatMap((p) => p.data), total, complet: pages <= pagesMax };
}

export function zoneAutour(c: Position, km: number): Zone {
  const dLat = km / 111.195;
  const dLng = dLat / Math.max(0.2, Math.cos((c.lat * Math.PI) / 180));
  return { s: c.lat - dLat, n: c.lat + dLat, o: c.lng - dLng, e: c.lng + dLng };
}

const texte = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/** Regroupe les points de charge par station. */
export function regrouper(lignes: Ligne[]): (Borne & { points: string[] })[] {
  const stations = new Map<string, Borne & { points: string[] }>();
  const vus = new Set<string>();
  for (const l of lignes) {
    const point = texte(l.id_pdc_itinerance);
    const lat = Number(l.consolidated_latitude);
    const lng = Number(l.consolidated_longitude);
    if (!lat || !lng || texte(l.deduplication_status).startsWith("removed")) continue;
    if (point) {
      if (vus.has(point)) continue;
      vus.add(point);
    }
    const id = texte(l.id_station_itinerance) || `${lat.toFixed(4)},${lng.toFixed(4)}`;
    let s = stations.get(id);
    if (!s) {
      s = {
        id,
        nom: texte(l.nom_enseigne) || texte(l.nom_operateur) || texte(l.nom_station),
        station: texte(l.nom_station),
        adresse: texte(l.adresse_station),
        lat,
        lng,
        puissance: 0,
        prises: [],
        nombre: 0,
        gratuit: l.gratuit === true,
        carteBancaire: l.paiement_cb === true,
        tarif: /\d/.test(texte(l.tarification)) ? texte(l.tarification).slice(0, 200) : null, // sans chiffre, ce n'est pas un prix
        acces: texte(l.condition_acces),
        horaires: texte(l.horaires).slice(0, 80),
        distanceKm: 0,
        direct: null,
        points: [],
      };
      stations.set(id, s);
    }
    s.nombre++;
    if (point) s.points.push(point);
    // Quelques opérateurs déclarent la puissance en watts.
    let kw = Number(l.puissance_nominale) || 0;
    if (kw > 1000) kw /= 1000;
    s.puissance = Math.max(s.puissance, Math.round(kw));
    for (const [colonne, nom] of PRISES) if (l[colonne] === true && !s.prises.includes(nom)) s.prises.push(nom);
  }
  return [...stations.values()];
}

const PRISES = [
  ["prise_type_combo_ccs", "Combo CCS"],
  ["prise_type_2", "Type 2"],
  ["prise_type_chademo", "CHAdeMO"],
  ["prise_type_ef", "Prise classique"],
] as const;

/** Ajoute l'état en direct (libre, occupé). Une panne de ce service n'empêche jamais d'afficher les bornes. */
export async function ajouterDirect(stations: (Borne & { points: string[] })[]): Promise<void> {
  const ids = stations.flatMap((s) => s.points).filter((p) => /^[\w*]+$/.test(p)).slice(0, 800);
  const paquets = Array.from({ length: Math.ceil(ids.length / 80) }, (_, i) => ids.slice(i * 80, i * 80 + 80));
  const etats = new Map<string, { quand: number; libre: boolean; marche: boolean }>();
  try {
    const pages = await parGroupes(paquets, 5, (p) =>
      lire(DIRECT, { id_pdc_itinerance__in: p.join(","), page_size: String(PAGE), horodatage__sort: "desc" }),
    );
    for (const l of pages.flatMap((p) => p.data)) {
      const point = texte(l.id_pdc_itinerance);
      const brut = texte(l.horodatage);
      // Certains opérateurs envoient l'heure française sans préciser le fuseau.
      const quand = Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(brut) ? brut.replace(" ", "T") : (parisVersIso(brut.slice(0, 19)) ?? ""));
      const connu = etats.get(point);
      // Plusieurs lignes par point sont possibles : on garde la plus récente.
      if (Number.isNaN(quand) || quand > Date.now() + 5 * 60_000 || Date.now() - quand > DIRECT_AGE_MAX_MS || (connu && connu.quand >= quand)) continue;
      etats.set(point, {
        quand,
        marche: texte(l.etat_pdc) !== "hors_service",
        libre: texte(l.etat_pdc) === "en_service" && texte(l.occupation_pdc) === "libre",
      });
    }
  } catch (e) {
    console.error("[bornes]", e);
    return;
  }
  for (const s of stations) {
    const connus = s.points.map((p) => etats.get(p)).filter((x) => x !== undefined);
    if (connus.length === 0) continue;
    s.direct = {
      libres: connus.filter((x) => x.libre).length,
      enPanne: connus.filter((x) => !x.marche).length,
      connus: connus.length,
      maj: new Date(Math.max(...connus.map((x) => x.quand))).toISOString(),
    };
  }
}

export const mesurerDepuis = (c: Position) => (s: Borne) => Math.round(distanceKm(c, s) * 100) / 100;
