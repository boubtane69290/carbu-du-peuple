// lib/stations.ts : flux officiel des prix des carburants (serveur uniquement)
import JSZip from "jszip";
import sax from "sax";
import { CARBURANTS, type Carburant, type Station } from "@/lib/types";

const FLUX_URL = "https://donnees.roulez-eco.fr/opendata/instantane";
const DUREE_CACHE_MS = 10 * 60 * 1000;
const DELAI_APRES_ECHEC_MS = 60 * 1000; // évite de marteler l'État s'il est en panne
const TIMEOUT_MS = 20_000;
const TAILLE_ZIP_MAX = 20 * 1024 * 1024;
const MIN_STATIONS = 1000; // en dessous, le flux est considéré comme tronqué

export interface Flux {
  stations: Station[];
  recupereLe: number; // timestamp ms
  perime: boolean; // true si l'État ne répond plus et qu'on sert l'ancienne copie
}

/* ------------------------------ Dates (Paris) ----------------------------- */

const formatParis = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Paris",
  dateStyle: "short",
  timeStyle: "medium",
});

/** Timestamp -> "AAAA-MM-JJ HH:mm:ss" à Paris, comparable aux dates du flux. */
export function heureParis(ms: number): string {
  return formatParis.format(ms);
}

/** "AAAA-MM-JJ HH:mm:ss" (Paris) -> ISO 8601 UTC, heure d'été comprise. */
export function parisVersIso(date: string): string | null {
  const commeUtc = Date.parse(date.replace(" ", "T") + "Z");
  if (Number.isNaN(commeUtc)) return null;
  const decalage = (t: number) =>
    Date.parse(heureParis(t).replace(" ", "T") + "Z") - t;
  const essai = commeUtc - decalage(commeUtc);
  return new Date(commeUtc - decalage(essai)).toISOString();
}

/* --------------------------------- Parsing -------------------------------- */

function estCarburant(nom: string): nom is Carburant {
  return (CARBURANTS as readonly string[]).includes(nom);
}

/** Vrai si la période (rupture ou fermeture) couvre l'instant présent. */
function enCours(a: Record<string, string>, maintenant: string): boolean {
  const debut = (a.debut ?? "").replace("T", " ");
  const fin = (a.fin ?? "").replace("T", " ");
  return debut !== "" && debut <= maintenant && (fin === "" || fin > maintenant);
}

export function parserXml(xml: string, maintenant = heureParis(Date.now())): Station[] {
  const stations: Station[] = [];
  const parser = sax.parser(true, { trim: true });

  let station: Station | null = null;
  let fermee = false;
  let ruptures = new Set<string>();
  let texte = "";

  parser.onopentag = (noeud) => {
    const a = noeud.attributes as Record<string, string>;
    texte = "";

    if (noeud.name === "pdv") {
      station = {
        id: a.id ?? "",
        enseigne: null, // ajoutée plus loin, voir lib/enseignes.ts
        lat: Number(a.latitude || NaN) / 100_000,
        lng: Number(a.longitude || NaN) / 100_000,
        cp: a.cp ?? "",
        ville: "",
        adresse: "",
        autoroute: a.pop === "A",
        automate24h: false,
        prix: {},
      };
      fermee = false;
      ruptures = new Set();
      return;
    }
    if (!station) return;

    if (noeud.name === "horaires") {
      station.automate24h = a["automate-24-24"] === "1";
    } else if (noeud.name === "fermeture") {
      fermee ||= enCours(a, maintenant);
    } else if (noeud.name === "rupture") {
      if (enCours(a, maintenant)) ruptures.add(a.nom || a.fuel || "");
    } else if (noeud.name === "prix" && estCarburant(a.nom ?? "")) {
      let valeur = Number(a.valeur);
      if (valeur > 100) valeur /= 1000; // ancien format : millièmes d'euro
      if (valeur > 0.2 && valeur < 5) {
        station.prix[a.nom as Carburant] = {
          valeur,
          maj: (a.maj ?? "").replace("T", " "), // heure de Paris
        };
      }
    }
  };

  parser.ontext = (t) => {
    texte += t;
  };

  parser.onclosetag = (nom) => {
    if (!station) return;
    if (nom === "adresse") station.adresse = texte.replace(/\s+/g, " ").trim();
    else if (nom === "ville") station.ville = texte.replace(/\s+/g, " ").trim();
    else if (nom === "pdv") {
      for (const r of ruptures) if (estCarburant(r)) delete station.prix[r];
      const positionValide =
        Number.isFinite(station.lat) &&
        Number.isFinite(station.lng) &&
        Math.abs(station.lat) <= 90 &&
        Math.abs(station.lng) <= 180 &&
        (station.lat !== 0 || station.lng !== 0);
      if (!fermee && positionValide && Object.keys(station.prix).length > 0) {
        stations.push(station);
      }
      station = null;
    }
  };

  // Une adresse mal échappée ne doit pas faire échouer tout le flux.
  parser.onerror = () => {
    (parser as { error: Error | null }).error = null;
    parser.resume();
  };

  parser.write(xml).close();
  return stations;
}

/** Décode selon l'encodage déclaré en tête du XML (ISO-8859-1 ou UTF-8). */
function decoder(octets: Uint8Array): string {
  const entete = new TextDecoder("latin1").decode(octets.subarray(0, 200));
  const encodage = /encoding=["']([\w-]+)["']/i.exec(entete)?.[1] ?? "utf-8";
  return new TextDecoder(encodage).decode(octets);
}

/* ------------------------------ Téléchargement ---------------------------- */

async function telecharger(): Promise<Station[]> {
  const rep = await fetch(FLUX_URL, {
    cache: "no-store", // le cache est géré ci-dessous
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!rep.ok) throw new Error(`Flux carburants : HTTP ${rep.status}`);

  const zip = await rep.arrayBuffer();
  if (zip.byteLength > TAILLE_ZIP_MAX) throw new Error("Flux carburants : ZIP trop gros");

  const archive = await JSZip.loadAsync(zip);
  const fichier = Object.values(archive.files).find(
    (f) => !f.dir && f.name.toLowerCase().endsWith(".xml"),
  );
  if (!fichier) throw new Error("Flux carburants : aucun XML dans le ZIP");

  const stations = parserXml(decoder(await fichier.async("uint8array")));
  if (stations.length < MIN_STATIONS) {
    throw new Error(`Flux carburants : ${stations.length} stations seulement`);
  }
  return stations;
}

/* ---------------------------- Cache de 10 minutes ------------------------- */

interface EtatCache {
  stations: Station[] | null;
  recupereLe: number;
  dernierEchec: number;
  enCours: Promise<void> | null;
}

// globalThis : le cache survit au rechargement à chaud de `next dev`.
const g = globalThis as typeof globalThis & { __cacheCarburants?: EtatCache };
const cache = (g.__cacheCarburants ??= {
  stations: null,
  recupereLe: 0,
  dernierEchec: 0,
  enCours: null,
});

export async function getFlux(): Promise<Flux> {
  const expire = Date.now() - cache.recupereLe >= DUREE_CACHE_MS;
  const enPause = Date.now() - cache.dernierEchec < DELAI_APRES_ECHEC_MS;

  if (expire && !enPause) {
    // Un seul téléchargement, même si 100 requêtes arrivent en même temps.
    cache.enCours ??= telecharger()
      .then((stations) => {
        cache.stations = stations;
        cache.recupereLe = Date.now();
        cache.dernierEchec = 0;
      })
      .catch((erreur) => {
        cache.dernierEchec = Date.now();
        console.error("[stations]", erreur);
      })
      .finally(() => {
        cache.enCours = null;
      });
    await cache.enCours;
  }

  if (!cache.stations) throw new Error("Flux carburants indisponible");
  return {
    stations: cache.stations,
    recupereLe: cache.recupereLe,
    perime: Date.now() - cache.recupereLe >= DUREE_CACHE_MS,
  };
}

/** Durée de vie restante du cache, en secondes. */
export function secondesRestantes(recupereLe: number): number {
  return Math.max(0, Math.floor((recupereLe + DUREE_CACHE_MS - Date.now()) / 1000));
}

/* -------------------------------- Géographie ------------------------------ */

export interface Position {
  lat: number;
  lng: number;
}

/** Distance à vol d'oiseau en km (haversine). */
export function distanceKm(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

interface Commune {
  nom: string;
  population?: number;
  centre?: { coordinates: [number, number] }; // [lng, lat]
}

const cacheCp = new Map<string, Position & { nom: string }>();

async function chercherCommunes(cp: string, type?: string): Promise<Commune[]> {
  const url = new URL("https://geo.api.gouv.fr/communes");
  url.searchParams.set("codePostal", cp);
  url.searchParams.set("fields", "nom,centre,population");
  if (type) url.searchParams.set("type", type);
  const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (!rep.ok) throw new Error(`API Géo : HTTP ${rep.status}`);
  return rep.json();
}

/** Code postal -> centre de la commune la plus peuplée qui le porte. */
export async function localiserCp(
  cp: string,
  stations: Station[],
): Promise<(Position & { nom: string }) | null> {
  const connu = cacheCp.get(cp);
  if (connu) return connu;

  try {
    // Paris, Lyon, Marseille : viser l'arrondissement, pas le centre-ville.
    let communes = /^(75|6900|130)/.test(cp)
      ? await chercherCommunes(cp, "arrondissement-municipal")
      : [];
    if (communes.length === 0) communes = await chercherCommunes(cp);

    const commune = communes
      .filter((c) => c.centre)
      .sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0];
    if (!commune?.centre) return null;

    const [lng, lat] = commune.centre.coordinates;
    const resultat = { lat, lng, nom: commune.nom };
    cacheCp.set(cp, resultat);
    return resultat;
  } catch (erreur) {
    console.error("[stations]", erreur);
    // API Géo en panne : on se rabat sur une station de ce code postal.
    const s = stations.find((x) => x.cp === cp);
    return s ? { lat: s.lat, lng: s.lng, nom: s.ville } : null;
  }
}
