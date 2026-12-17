// AdBlue à la pompe et cartes acceptées : l'État ne les publie pas, OpenStreetMap oui, pour une partie des stations.
// Source : « Stations service », OpenStreetMap France et Osmose, ODbL, mis à jour chaque jour, avec le numéro officiel de la station.
// Serveur uniquement. Une panne de cette source ne bloque jamais les prix.
import { decompresserBz2 } from "@/lib/bzip2";
import { cleStation, lireCsv } from "@/lib/enseignes";
import { type Carte, CARTES, CODES_CARTES } from "@/lib/services";

const URLS = [
  "https://www.data.gouv.fr/api/1/datasets/r/fcab3bd4-6c6d-4b73-95d2-cfd5e04ee651",
  "https://osmose.openstreetmap.fr/export/osm_opendata/Prix%20des%20carburants%20en%20France-Analyser_Merge_Fuel_FR.byOSM.csv.bz2",
];
const DUREE_MS = 24 * 3600_000;
const PAUSE_ECHEC_MS = 10 * 60_000;

export interface InfosOsm {
  adblue?: true;
  cartes?: Carte[];
}

const oui = (v: string | undefined) => v === "yes" || v === "only" || v === "designated";

export function parserOsm(csv: string): Map<string, InfosOsm> {
  const [entete = [], ...lignes] = lireCsv(csv);
  const id = entete.indexOf("ref:FR:prix-carburants");
  if (id < 0) throw new Error("OpenStreetMap : colonne introuvable");
  const adblue = entete.indexOf("fuel:adblue");
  const colonnes = CODES_CARTES.map((c) => [c, CARTES[c][1].map((k) => entete.indexOf(k)).filter((i) => i >= 0)] as const);
  const infos = new Map<string, InfosOsm>();
  for (const l of lignes) {
    const cartes = colonnes.filter(([, cols]) => cols.some((i) => oui(l[i]))).map(([c]) => c);
    const x: InfosOsm = { ...(adblue >= 0 && oui(l[adblue]) ? { adblue: true } : {}), ...(cartes.length ? { cartes } : {}) };
    // Une station peut porter plusieurs numéros officiels.
    if (x.adblue || x.cartes) for (const n of (l[id] ?? "").split(";")) if (n.trim()) infos.set(cleStation(n), x);
  }
  return infos;
}

async function telecharger(): Promise<Map<string, InfosOsm>> {
  let derniere: unknown;
  for (const url of URLS) {
    try {
      const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(7_000) });
      if (!rep.ok) throw new Error(`OpenStreetMap : HTTP ${rep.status}`);
      const octets = new Uint8Array(await rep.arrayBuffer());
      const texte = octets[0] === 0x42 && octets[1] === 0x5a ? decompresserBz2(octets, 60_000_000) : octets;
      return parserOsm(new TextDecoder().decode(texte));
    } catch (e) {
      derniere = e;
    }
  }
  throw derniere;
}

interface Etat {
  infos: Map<string, InfosOsm>;
  prochainEssai: number;
  enCours: Promise<void> | null;
}
const g = globalThis as typeof globalThis & { __cacheOsm?: Etat };
const etat = (g.__cacheOsm ??= { infos: new Map(), prochainEssai: 0, enCours: null });

/** Ne rejette jamais. `attendre` : le filtre demandé en dépend ; sinon on ne retarde pas les prix de plus de 3 secondes. */
export async function getOsm(attendre: boolean): Promise<Map<string, InfosOsm>> {
  if (Date.now() >= etat.prochainEssai) {
    etat.enCours ??= telecharger()
      .then((infos) => {
        etat.infos = infos;
        etat.prochainEssai = Date.now() + DUREE_MS;
      })
      .catch((e) => {
        etat.prochainEssai = Date.now() + PAUSE_ECHEC_MS;
        console.error("[osm]", e);
      })
      .finally(() => {
        etat.enCours = null;
      });
  }
  if (etat.infos.size === 0 && etat.enCours) {
    await (attendre ? etat.enCours : Promise.race([etat.enCours, new Promise((ok) => setTimeout(ok, 3000))]));
  }
  return etat.infos;
}
