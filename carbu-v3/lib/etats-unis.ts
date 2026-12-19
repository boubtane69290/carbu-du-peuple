// Prix moyens par ville, État ou région des États-Unis, en dollars par gallon. Serveur uniquement.
// U.S. Energy Information Administration, chaque lundi (domaine public).
import { distanceKm, type Position } from "@/lib/stations";

const REGIONS: Record<string, string> = {
  "New England": "CT ME MA NH RI VT",
  "Central Atlantic": "DE DC MD NJ NY PA",
  "Lower Atlantic": "FL GA NC SC VA WV",
  Midwest: "IL IN IA KS KY MI MN MO NE ND SD OH OK TN WI",
  "Gulf Coast": "AL AR LA MS NM TX",
  "Rocky Mountain": "CO ID MT UT WY",
  "West Coast less California": "AK AZ HI NV OR WA",
  "West Coast": "CA",
};
const ETATS: Record<string, string> = { CA: "California", CO: "Colorado", FL: "Florida", MA: "Massachusetts", MN: "Minnesota", NY: "New York", OH: "Ohio", TX: "Texas", WA: "Washington" };
const VILLES: [string, number, number][] = [
  ["Boston", 42.36, -71.06], ["Chicago", 41.88, -87.63], ["Cleveland", 41.5, -81.69], ["Denver", 39.74, -104.99], ["Houston", 29.76, -95.37],
  ["Los Angeles", 34.05, -118.24], ["Miami", 25.76, -80.19], ["New York City", 40.71, -74.01], ["San Francisco", 37.77, -122.42], ["Seattle", 47.61, -122.33],
];
const RAYON_VILLE = 35;

export interface PrixParLieu {
  date: string; // AAAA-MM-JJ
  essence: Map<string, number>;
  gazole: Map<string, number>;
}

/** Le résumé donne l'essence, puis le gazole : « 2.886 .... Texas<br/> ». */
export function parserLieux(xml: string): PrixParLieu {
  const d = /Data For (\d\d)\/(\d\d)\/(\d\d)/.exec(xml);
  const [haut, bas] = xml.split(/On-Highway Diesel/i);
  const lire = (s = "") => new Map([...s.matchAll(/(\d\.\d{3})\s*\.{2,}\s*([A-Z][A-Za-z. ]*[A-Za-z.])/g)].map((m) => [m[2].replace(/\s+/g, " ").trim(), Number(m[1])] as const));
  const r = { essence: lire(haut), gazole: lire(bas) };
  if (!d || r.essence.size < 10 || r.gazole.size < 5) throw new Error("EIA : prix par région introuvables");
  return { date: `20${d[3]}-${d[1]}-${d[2]}`, ...r };
}

export interface MoyenneLocale {
  date: string;
  essence: { prix: number; lieu: string } | null;
  gazole: { prix: number; lieu: string } | null;
}

/** Le prix connu le plus précis : la ville, sinon l'État, sinon la région. */
export function moyenneLocale(p: PrixParLieu, etat: string, c: Position): MoyenneLocale | null {
  const region = Object.keys(REGIONS).find((r) => REGIONS[r].split(" ").includes(etat));
  if (!region) return null;
  const ville = VILLES.map(([nom, lat, lng]) => ({ nom, km: distanceKm(c, { lat, lng }) })).sort((a, b) => a.km - b.km)[0];
  const noms = [...(ville.km <= RAYON_VILLE ? [ville.nom] : []), ...(ETATS[etat] ? [ETATS[etat]] : []), region];
  const choisir = (m: Map<string, number>) => {
    const lieu = noms.find((n) => m.has(n));
    return lieu ? { lieu, prix: m.get(lieu)! } : null;
  };
  return { date: p.date, essence: choisir(p.essence), gazole: choisir(p.gazole) };
}

/** Code d'un État américain (« TX »), ou null. */
export const codeEtat = (s: unknown) => (typeof s === "string" && Object.values(REGIONS).some((r) => r.split(" ").includes(s)) ? s : null);
