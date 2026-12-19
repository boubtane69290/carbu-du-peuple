// Prix moyen du jour ou de la semaine, et indice de hausse ou de baisse. Serveur uniquement.
// Moyennes hebdomadaires : Weekly Oil Bulletin, Commission européenne, compilé par fuel-prices.eu (CC BY 4.0).
// États-Unis et prix de gros : U.S. Energy Information Administration, par FRED.
import config from "@/data/config.json";
import { lireCsv } from "@/lib/enseignes";
import { moyenneLocale, parserLieux } from "@/lib/etats-unis";
import { allemagneActive, getEspagne, getItalie, getMexique, getQuebec } from "@/lib/etranger";
import { getAustralie, getCroatie, getIslande, getPortugal, getSlovenie } from "@/lib/ouverts";
import { getRoyaumeUni } from "@/lib/royaume-uni";
import { cleTomTom } from "@/lib/monde";
import { prixOfficiel } from "@/lib/officiels";
import { deviseDe } from "@/lib/pays";
import { getFlux, type Position } from "@/lib/stations";
import type { Carburant, Sens, Station, Tendance } from "@/lib/types";

const HEBDO = "https://www.fuel-prices.eu/ai/open-data/eu-weekly.csv";
const FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=";
const SEUIL_PCT = 2.5; // en dessous, on ne parle ni de hausse ni de baisse

type Moyenne = { prix: number; variation: number | null };
interface Hebdo { eur: { gazole: number | null; essence: number | null }; date: string; devise: string; gazole: Moyenne | null; essence: Moyenne | null }

const cache = new Map<string, { jusqua: number; valeur: Promise<any> }>();
function garder<T>(cle: string, ms: number, f: () => Promise<T>): Promise<T> {
  const connu = cache.get(cle);
  if (connu && Date.now() < connu.jusqua) return connu.valeur;
  const valeur = f();
  cache.set(cle, { jusqua: Date.now() + ms, valeur });
  // Un échec n'est gardé que 5 minutes.
  valeur.catch(() => cache.set(cle, { jusqua: Date.now() + 300_000, valeur }));
  return valeur;
}

async function texte(url: string): Promise<string> {
  const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { Accept: "*/*", "User-Agent": `FULLX/11 (${config.site}; ${config.email})` } });
  if (!rep.ok) throw new Error(`HTTP ${rep.status} ${new URL(url).host}`);
  return rep.text();
}

const nombreOuNull = (s: string | undefined) => (s && Number.isFinite(Number(s)) ? Number(s) : null);

export function parserHebdo(csv: string): Map<string, Hebdo> {
  const [entete = [], ...lignes] = lireCsv(csv);
  const col = (n: string) => entete.indexOf(n);
  const requis = ["country_code", "date", "currency", "petrol_local_l", "diesel_local_l", "petrol_w1_pct", "diesel_w1_pct"];
  if (requis.some((n) => col(n) < 0)) throw new Error("Prix hebdomadaires : colonnes introuvables");
  const sortie = new Map<string, Hebdo>();
  for (const l of lignes) {
    const moyenne = (prix: string, variation: string): Moyenne | null => {
      const p = nombreOuNull(l[col(prix)]);
      return p && p > 0 ? { prix: p, variation: nombreOuNull(l[col(variation)]) } : null;
    };
    if (!/^[A-Z]{2}$/.test(l[0] ?? "")) continue;
    sortie.set(l[col("country_code")], {
      date: l[col("date")],
      devise: l[col("currency")],
      eur: { gazole: nombreOuNull(l[col("diesel_eur_l")]), essence: nombreOuNull(l[col("petrol_95_eur_l")]) },
      gazole: moyenne("diesel_local_l", "diesel_w1_pct"),
      essence: moyenne("petrol_local_l", "petrol_w1_pct"),
    });
  }
  return sortie;
}

/** Colonnes d'un fichier FRED : date, gazole, essence. Les jours fériés sont vides. */
export function parserFred(csv: string): { date: string; v: (number | null)[] }[] {
  return csv.trim().split(/\r?\n/).slice(1).map((l) => {
    const [date, ...v] = l.split(",");
    return { date, v: v.map((x) => (x && x !== "." ? Number(x) : null)) };
  });
}

/** Page de l'EIA : une ligne par semaine, « 2026 Dec- 7 to Dec-11 », puis les prix du lundi au vendredi. */
export function parserGrosEia(html: string): { date: string; prix: number }[] {
  const cases = [...html.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1].replace(/<[^>]*>|&nbsp;/g, " ").replace(/\s+/g, " ").trim());
  return cases.flatMap((c, i) => {
    const s = /^(\d{4}) ([A-Z][a-z]{2})-\s*(\d{1,2}) to\b/.exec(c);
    const mois = s ? MOIS.indexOf(s[2].toUpperCase()) : -1;
    if (!s || mois < 0) return [];
    return cases.slice(i + 1, i + 6).flatMap((v, j) =>
      /^\d+\.\d+$/.test(v) ? [{ date: new Date(Date.UTC(Number(s[1]), mois, Number(s[3]) + j)).toISOString().slice(0, 10), prix: Number(v) }] : []);
  });
}

/** Compare les 5 derniers jours de cotation aux 5 précédents. */
export function sens(valeurs: number[]): Sens | null {
  if (valeurs.length < 10) return null;
  const moy = (t: number[]) => t.reduce((s, x) => s + x, 0) / t.length;
  const pct = (moy(valeurs.slice(-5)) / moy(valeurs.slice(-10, -5)) - 1) * 100;
  return pct > SEUIL_PCT ? "hausse" : pct < -SEUIL_PCT ? "baisse" : "stable";
}

// Belgique : l'État fixe chaque jour un prix maximum. SPF Économie, par be.STAT (Statbel).
const BELGIQUE = "https://bestat.statbel.fgov.be/bestat/api/views/9e9cf394-6c54-4d81-8013-7124a8c4bf15/result/JSON";
const MOIS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const PRODUITS_BE: [RegExp, Carburant][] = [
  [/^Diesel B7\b/i, "Gazole"],
  [/^Essence 95 RON E10\b/i, "E10"],
  [/^Essence 95 RON E5\b/i, "SP95"],
  [/^Essence 98 RON E5\b/i, "SP98"],
  [/^Autogas LPG \(à la pompe\)/i, "GPLc"],
];

export function parserBelgique(corps: { facts?: Record<string, unknown>[] }): { date: string; prix: Partial<Record<Carburant, number>> } {
  const prix: Partial<Record<Carburant, number>> = {};
  let date = "";
  for (const f of corps.facts ?? []) {
    const c = PRODUITS_BE.find(([m]) => m.test(String(f["Produit"] ?? "")))?.[1];
    const v = Number(f["Prix TVA incl."]);
    const j = /^(\d{2})([A-Z]{3})(\d{2})$/.exec(String(f["Jour"] ?? ""));
    if (!c || !j || !(v > 0.2 && v < 5) || !MOIS.includes(j[2])) continue;
    prix[c] = Math.round(v * 1000) / 1000;
    date = `20${j[3]}-${String(MOIS.indexOf(j[2]) + 1).padStart(2, "0")}-${j[1]}`;
  }
  if (!prix.Gazole || !prix.E10 || Math.abs(Date.now() - Date.parse(date)) > 10 * 86_400_000) throw new Error("Belgique : prix introuvables");
  return { date, prix };
}

const belgique = () => garder("belgique", 3 * 3600_000, async () => parserBelgique(JSON.parse(await texte(BELGIQUE))));

/** Prix national d'un pays sans prix par station, en euros : maximum légal belge, ou moyenne de la semaine. */
export async function prixNational(pays: string, carburant: Carburant): Promise<{ type: "moyenne" | "maximum"; prix: number } | null> {
  if (pays === "BE") {
    const prix = await belgique().then((b) => b.prix[carburant]).catch(() => undefined);
    if (prix) return { type: "maximum", prix };
  }
  const cle = carburant === "Gazole" ? "gazole" : carburant === "E10" || carburant === "SP95" ? "essence" : null;
  const prix = cle && (await hebdo()).get(pays)?.eur[cle];
  return prix ? { type: "moyenne", prix } : null;
}

const hebdo = () => garder("hebdo", 3 * 3600_000, async () => parserHebdo(await texte(HEBDO)));

const TROP_VIEUX = 14 * 86_400_000; // trop vieux pour servir d'indice

/** New York, dollars par gallon : gazole, puis essence. */
async function grosEia() {
  const [gazole, essence] = await Promise.all(["EER_EPD2DXL0_PF4_Y35NY_DPG", "EER_EPMRU_PF4_Y35NY_DPG"].map(async (s) =>
    parserGrosEia(await texte(`https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=${s}&f=D`)).slice(-40)));
  const date = gazole.at(-1)?.date;
  const [g, e] = [gazole, essence].map((t) => sens(t.map((x) => x.prix)));
  if (!date || !g || !e || Date.now() - Date.parse(date) > TROP_VIEUX) throw new Error("EIA : prix de gros introuvables");
  return { gazole: g, essence: e, date };
}

// FRED refuse souvent les serveurs en ligne : on demande d'abord à l'EIA, qui est la source de ces prix.
const gros = () => garder("gros", 6 * 3600_000, () => grosEia().catch((e) => (console.error("[tendance]", e), grosFred())));

const grosFred = async () => {
  const lignes = parserFred(await texte(`${FRED}DHOILNYH,DGASNYH`)).slice(-40);
  const serie = (i: number) => lignes.flatMap((l) => (l.v[i] === null || l.v[i] === undefined ? [] : [l.v[i] as number]));
  const derniere = lignes.filter((l) => l.v[0] != null).at(-1);
  if (!derniere || Date.now() - Date.parse(derniere.date) > TROP_VIEUX) return null;
  const gazole = sens(serie(0));
  const essence = sens(serie(1));
  return gazole && essence ? { gazole, essence, date: derniere.date } : null;
};

const EIA = "https://www.eia.gov/petroleum/gasdiesel/includes/gas_diesel_rss.xml";

/** Résumé de la semaine de l'EIA, en dollars par gallon : « 3.393 .. U.S. », l'essence d'abord, puis le gazole. */
export function parserEia(xml: string): Hebdo {
  const d = /Data For (\d\d)\/(\d\d)\/(\d\d)/.exec(xml);
  const [essence, gazole] = [...xml.matchAll(/(\d\.\d{3})\s*\.+\s*U\.S\./g)].map((m) => Number(m[1]));
  if (!d || !essence || !gazole) throw new Error("EIA : prix introuvables");
  return { eur: { gazole: null, essence: null }, date: `20${d[3]}-${d[1]}-${d[2]}`, devise: "USD", gazole: { prix: gazole, variation: null }, essence: { prix: essence, variation: null } };
}

// La banque centrale (FRED) donne aussi la variation ; l'EIA prend le relais quand elle ne répond pas.
const etatsUnis = () =>
  garder("us", 6 * 3600_000, () => parFred().catch(async (e) => (console.error("[tendance]", e), parserEia(await texte(EIA)))));

const parLieu = () => garder("us-lieux", 6 * 3600_000, async () => parserLieux(await texte(EIA)));
/** Prix moyen autour d'un point des États-Unis ; null si l'EIA ne répond pas. */
export const prixAmericain = (etat: string, c: Position) => parLieu().then((p) => moyenneLocale(p, etat, c)).catch((e) => (console.error("[tendance]", e), null));

const parFred = async (): Promise<Hebdo> => {
  const lignes = parserFred(await texte(`${FRED}GASDESW,GASREGW`)).filter((l) => l.v[0] != null && l.v[1] != null);
  const [avant, fin] = lignes.slice(-2);
  const m = (i: number): Moyenne => ({ prix: fin.v[i]!, variation: Math.round((fin.v[i]! / avant.v[i]! - 1) * 1000) / 10 });
  return { eur: { gazole: null, essence: null }, date: fin.date, devise: "USD", gazole: m(0), essence: m(1) };
};

const FICHIERS: Record<string, { lire: () => Promise<{ stations: Station[] }>; essence: Carburant[] }> = {
  FR: { lire: getFlux, essence: ["E10"] },
  ES: { lire: getEspagne, essence: ["SP95"] },
  IT: { lire: getItalie, essence: ["SP95"] },
  CA: { lire: getQuebec, essence: ["SP95"] },
  MX: { lire: getMexique, essence: ["SP95"] },
  GB: { lire: getRoyaumeUni, essence: ["E10"] },
  PT: { lire: getPortugal, essence: ["SP95"] },
  HR: { lire: getCroatie, essence: ["SP95"] },
  SI: { lire: getSlovenie, essence: ["SP95"] },
  IS: { lire: getIslande, essence: ["SP95"] },
  AU: { lire: getAustralie, essence: ["SP95"] },
};

/** Moyenne du jour sur toutes les stations du pays. */
const duJour = (pays: string) =>
  garder(`jour${pays}`, 30 * 60_000, async () => {
    const { lire, essence } = FICHIERS[pays];
    const { stations } = await lire();
    const moyenne = (c: Carburant) => {
      const v = stations.flatMap((s) => s.prix[c]?.valeur ?? []);
      return v.length >= 50 ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 1000) / 1000 : null;
    };
    return { gazole: moyenne("Gazole"), essence: moyenne(essence[0]) };
  });

export async function lireTendance(pays: string): Promise<Tendance> {
  const [h, jour, perspective, be] = await Promise.all([
    (pays === "US" ? etatsUnis() : hebdo().then((m) => m.get(pays) ?? null)).catch((e) => (console.error("[tendance]", e), null)),
    FICHIERS[pays] ? duJour(pays).catch((e) => (console.error("[tendance]", e), null)) : null,
    gros().catch((e) => (console.error("[tendance]", e), null)),
    pays === "BE" ? belgique().catch((e) => (console.error("[tendance]", e), null)) : null,
  ]);
  const choisir = (j: number | null | undefined, w: Moyenne | null | undefined): Moyenne | null =>
    j ? { prix: j, variation: w?.variation ?? null } : (w ?? null);
  const fixe = prixOfficiel(pays);
  const quotidien = Boolean(jour?.gazole || jour?.essence);
  return {
    pays,
    devise: quotidien ? deviseDe(pays) : (h?.devise ?? deviseDe(pays)),
    unite: pays === "US" ? "gal" : "L",
    date: quotidien ? new Date().toISOString().slice(0, 10) : (be?.date ?? h?.date ?? fixe?.depuis ?? null),
    quotidien,
    ...(be ? { maximum: true } : fixe ? { fixe: true, verifie: fixe.verifie } : {}),
    gazole: choisir(jour?.gazole ?? be?.prix.Gazole ?? fixe?.gazole, h?.gazole),
    essence: choisir(jour?.essence ?? be?.prix.E10 ?? fixe?.essence, h?.essence),
    perspective,
    capacites: { trajetMonde: Boolean(cleTomTom()), allemagne: allemagneActive(), prixStations: !FICHIERS[pays] || quotidien },
  };
}
