// Autres pays qui publient le prix de chaque station, lisibles sans clé. Serveur uniquement.
// Portugal : DGEG. Croatie : Ministarstvo gospodarstva (mzoe-gor.hr). Slovénie : goriva.si.
// Islande : gasvaktin (licence MIT). Australie-Occidentale : FuelWatch, State of Western Australia.
import { garder } from "@/lib/etranger";
import { plage, type Semaine } from "@/lib/horaires";
import { heureParis } from "@/lib/stations";
import type { Carburant, Station } from "@/lib/types";

const HEURES = 3600_000;
const propre = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

async function lire(url: string, ms = 25_000): Promise<Response> {
  const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(ms), headers: { Accept: "*/*", "User-Agent": "FULLX/9" } });
  if (!rep.ok) throw new Error(`HTTP ${rep.status} ${new URL(url).host}`);
  return rep;
}

/** Lance `f` sur chaque élément, `n` à la fois, pour ne pas bousculer un petit service public. */
async function parLots<A, B>(liste: A[], n: number, f: (a: A) => Promise<B>): Promise<B[]> {
  const sortie: B[] = [];
  for (let i = 0; i < liste.length; i += n) sortie.push(...(await Promise.all(liste.slice(i, i + n).map(f))));
  return sortie;
}

/** Garde le moins cher quand une station vend plusieurs versions d'un même carburant. */
function poser(s: Station, c: Carburant | undefined, valeur: number, min: number, max: number, maj: string | null = null) {
  if (c && valeur > min && valeur < max && !(s.prix[c] && s.prix[c]!.valeur <= valeur)) s.prix[c] = { valeur, maj };
}
const vend = (s: Station) => Object.keys(s.prix).length > 0;
const dans = (s: Station, sud: number, nord: number, ouest: number, est: number) => s.lat > sud && s.lat < nord && s.lng > ouest && s.lng < est;
const vide = (pays: Station["pays"], id: string): Station => ({ id, pays, enseigne: null, lat: NaN, lng: NaN, cp: "", ville: "", adresse: "", autoroute: false, automate24h: false, prix: {} });

/* --------------------------------- Portugal -------------------------------- */

const CARBURANTS_PT: [number, Carburant][] = [[2101, "Gazole"], [3201, "SP95"], [3400, "SP98"], [1120, "GPLc"]];

export function parserPortugal(listes: [Carburant, any[]][]): Station[] {
  const parId = new Map<string, Station>();
  for (const [c, liste] of listes) {
    for (const l of liste) {
      const id = `PT:${Number(l.Id)}`;
      const s = parId.get(id) ?? {
        ...vide("PT", id), enseigne: /^gen[ée]rico$/i.test(propre(l.Marca)) ? propre(l.Nome).slice(0, 60) : propre(l.Marca).slice(0, 60) || null,
        lat: Number(l.Latitude), lng: Number(l.Longitude), cp: propre(l.CodPostal), ville: propre(l.Localidade || l.Municipio), adresse: propre(l.Morada), autoroute: /^auto-?estrada/i.test(propre(l.TipoPosto)),
      };
      // Heure de Lisbonne, une heure de moins qu'à Paris toute l'année.
      const t = Date.parse(`${propre(l.DataAtualizacao).replace(" ", "T")}:00Z`);
      const maj = Number.isNaN(t) ? null : new Date(t + HEURES).toISOString().slice(0, 19).replace("T", " ");
      poser(s, c, Number.parseFloat(propre(l.Preco).replace(",", ".")), 0.3, 5, maj);
      if (dans(s, 36.8, 42.3, -9.7, -6) && vend(s)) parId.set(id, s);
    }
  }
  return [...parId.values()];
}

export const getPortugal = garder("Portugal", HEURES, async () =>
  parserPortugal(await parLots(CARBURANTS_PT, 2, async ([id, c]) => {
    const q = `idsTiposComb=${id}&idMarca=&idTipoPosto=&idDistrito=&idsMunicipios=&qtdPorPagina=9999&pagina=1`;
    return [c, (await (await lire(`https://precoscombustiveis.dgeg.gov.pt/api/PrecoComb/PesquisarPostos?${q}`)).json()).resultado ?? []] as [Carburant, any[]];
  })));

/* ---------------------------------- Croatie -------------------------------- */

const CARBURANTS_HR: Record<number, Carburant> = { 1: "SP95", 2: "SP95", 5: "SP98", 6: "SP98", 7: "Gazole", 8: "Gazole", 9: "GPLc" };
// 1 : jours ouvrés, 2 : samedi, 3 : dimanche.
const JOURS_HR: Record<number, number[]> = { 1: [0, 1, 2, 3, 4], 2: [5], 3: [6] };

export function parserCroatie(corps: any): Station[] {
  const sortes = new Map<number, Carburant | undefined>((corps.gorivos ?? []).map((g: any) => [g.id, CARBURANTS_HR[g.vrsta_goriva_id]]));
  const marques = new Map<number, string>((corps.obvezniks ?? []).map((o: any) => [o.id, propre(o.naziv).split(/ [–-] |,/)[0].replace(/\s+(j\.?\s?)?d\.?\s?(o\.?\s?o|d)\.?$/i, "").replace(/ Croatia$/, "")]));
  return (corps.postajas ?? []).flatMap((p: any): Station[] => {
    // Les deux coordonnées sont inversées dans le fichier : la plus grande est toujours la latitude.
    const [a, b] = [Number(propre(p.lat) || NaN), Number(propre(p.long) || NaN)];
    const s: Station = { ...vide("HR", `HR:${p.id}`), enseigne: (marques.get(p.obveznik_id) || propre(p.naziv)).slice(0, 60) || null, lat: Math.max(a, b), lng: Math.min(a, b), ville: propre(p.mjesto), adresse: propre(p.adresa) };
    const semaine: Semaine = Array.from({ length: 7 }, () => null);
    for (const h of p.radnaVremena ?? []) {
      const x = plage(propre(h.pocetak).slice(0, 5), propre(h.kraj).slice(0, 5));
      if (x) for (const j of JOURS_HR[h.vrsta_dana_id] ?? []) semaine[j] = [...(semaine[j] ?? []), x];
    }
    if (semaine.some(Boolean)) s.horaires = semaine;
    for (const x of p.cjenici ?? []) poser(s, sortes.get(x.gorivo_id), Number(x.cijena), 0.3, 5);
    return dans(s, 42.2, 46.7, 13.3, 19.6) && vend(s) ? [s] : [];
  });
}

export const getCroatie = garder("Croatie", HEURES, async () => parserCroatie(await (await lire("https://mzoe-gor.hr/data.json")).json()), 400);

/* --------------------------------- Slovénie -------------------------------- */

const SLOVENIE = "https://goriva.si/api/v1/search/?format=json&position=46.12,14.8&radius=200000&franchise=&name=&o=&page=";
const JOURS_SI = ["ponedeljek", "torek", "sreda", "četrtek", "petek", "sobota", "nedelja"];

/** "Ponedeljek, Torek\n06:00-12:00, 13:00-20:00\n\nNedelja, Praznik\n00:00-00:00", ou "06:00-22:00" pour tous les jours. */
export function horairesSlovenie(brut: string): Semaine | undefined {
  if (/^\s*24\s*\/\s*7\s*$/.test(brut)) return Array.from({ length: 7 }, () => [[0, 1440]]);
  const texte = brut.replace(/^\d{1,2}\.\d{1,2}\.\d{4}.*\r?\n/gm, ""); // "01.09.2025 –" : date du début de ces horaires
  const plages = (t: string) => [...t.matchAll(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g)].flatMap(([, a, b]): [number, number][] => {
    const p = a === "00:00" && b === "00:00" ? ([0, 1440] as [number, number]) : plage(a, b);
    return p ? [p] : [];
  });
  if (/^[\s\d:,-]+$/.test(texte)) {
    const p = plages(texte);
    return p.length ? Array.from({ length: 7 }, () => p) : undefined;
  }
  const s: Semaine = Array.from({ length: 7 }, () => null);
  for (const bloc of texte.split(/\r?\n\s*\r?\n/)) {
    const [jours, ...reste] = bloc.trim().split(/\r?\n/);
    const p = plages(reste.join(" "));
    for (const j of jours.toLowerCase().split(/,\s*/)) if (p.length && JOURS_SI.includes(j)) s[JOURS_SI.indexOf(j)] = p;
  }
  // Un jour absent alors que les autres sont donnés : la station est fermée ce jour-là.
  return s.some(Boolean) ? s.map((j) => j ?? []) : undefined;
}

export function parserSlovenie(liste: any[]): Station[] {
  return liste.flatMap((x): Station[] => {
    const nom = propre(x.name);
    const m = /^(?:BS |BENCINSKI SERVIS )?(PETROL|MOL|SHELL|OMV|INA|MAXEN|LOGO)\b\s*(.*)$/i.exec(nom);
    const s: Station = {
      ...vide("SI", `SI:${x.pk}`), enseigne: (m ? m[1] : nom).slice(0, 60) || null, lat: Number(x.lat), lng: Number(x.lng), cp: propre(x.zip_code),
      ville: m ? m[2].split(" - ")[0].replace(/ AC$/, "") : "", adresse: propre(x.address), autoroute: /\bAC\b/.test(nom), horaires: horairesSlovenie(String(x.open_hours ?? "")),
    };
    const p = x.prices ?? {};
    for (const [cle, c] of [["95", "SP95"], ["98", "SP98"], ["100", "SP98"], ["dizel", "Gazole"], ["avtoplin-lpg", "GPLc"]] as const) poser(s, c, Number(p[cle]), 0.3, 5);
    return dans(s, 45.3, 47, 13.3, 16.7) && vend(s) ? [s] : [];
  });
}

export const getSlovenie = garder("Slovénie", 3 * HEURES, async () => {
  const page = async (n: number) => (await lire(SLOVENIE + n, 10_000)).json();
  const une = await page(1);
  const pages = Math.min(60, Math.ceil(une.count / Math.max(1, une.results.length)));
  const suite = await parLots(Array.from({ length: pages - 1 }, (_, i) => i + 2), 6, page);
  return parserSlovenie([une, ...suite].flatMap((p) => p.results));
}, 300);

/* ---------------------------------- Islande -------------------------------- */

export function parserIslande(corps: { stations?: any[] }): Station[] {
  return (corps.stations ?? []).flatMap((x): Station[] => {
    const s: Station = { ...vide("IS", `IS:${propre(x.key)}`), enseigne: propre(x.company).slice(0, 60) || null, lat: Number(x.geo?.lat), lng: Number(x.geo?.lon), ville: propre(x.name) };
    poser(s, "SP95", Number(x.bensin95), 50, 900); // couronnes par litre
    poser(s, "Gazole", Number(x.diesel), 50, 900);
    return dans(s, 63, 67, -25, -13) && vend(s) ? [s] : [];
  });
}

export const getIslande = garder("Islande", HEURES, async () => parserIslande(await (await lire("https://raw.githubusercontent.com/gasvaktin/gasvaktin/master/vaktin/gas.min.json")).json()), 100);

/* ---------------------------- Australie-Occidentale --------------------------- */

const FUELWATCH = "https://www.fuelwatch.wa.gov.au/fuelwatch/fuelWatchRSS?Product=";
// Comme en Amérique : SP95 est ici l'ordinaire (91), SP98 le super (95 ou 98).
const CARBURANTS_AU: [number, Carburant][] = [[1, "SP95"], [4, "Gazole"], [2, "SP98"], [6, "SP98"]];
const JOURS_AU = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const decoder = (t: string) => t.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" })[e as string]!);

export function parserAustralie(flux: [Carburant, string][]): Station[] {
  const parId = new Map<string, Station>();
  for (const [c, xml] of flux) {
    for (const [, corps] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const balise = (n: string) => propre(decoder(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`).exec(corps)?.[1] ?? ""));
      const lat = Number(balise("latitude") || NaN);
      const lng = Number(balise("longitude") || NaN);
      // Pas d'identifiant dans ce fichier : la position en tient lieu.
      const id = `AU:${Math.round(-lat * 1e5)}_${Math.round(lng * 1e5)}`;
      let s = parId.get(id);
      if (!s) {
        s = { ...vide("AU", id), enseigne: (balise("brand") || balise("trading-name")).slice(0, 60) || null, lat, lng, ville: balise("location"), adresse: balise("address") };
        const infos = balise("site-features") || balise("description");
        const semaine: Semaine = JOURS_AU.map((j) => {
          const h = new RegExp(`${j}: (\\d\\d:\\d\\d)-(\\d\\d:\\d\\d)`).exec(infos);
          const p = h && plage(h[1], h[2]);
          return /open 24 hours/i.test(infos) ? [[0, 1440]] : p ? [p] : null;
        });
        if (semaine.some(Boolean)) s.horaires = semaine;
      }
      poser(s, c, Math.round(Number(balise("price")) * 10) / 1000, 0.5, 6); // centimes
      if (dans(s, -36, -13, 112, 130) && vend(s)) parId.set(id, s);
    }
  }
  return [...parId.values()];
}

export const getAustralie = garder("Australie", 3 * HEURES, async () => {
  // Perth d'abord (sans région), puis les 9 régions : il peut manquer une région, pas Perth.
  const demandes = ["", ...Array.from({ length: 9 }, (_, i) => `&StateRegion=${i + 1}`)].flatMap((r) => CARBURANTS_AU.map(([id, c]) => ({ r, id, c })));
  const flux = await parLots(demandes, 8, async ({ r, id, c }) =>
    [c, await lire(`${FUELWATCH}${id}${r}`, 12_000).then((x) => x.text()).catch((e) => { if (!r) throw e; return ""; })] as [Carburant, string]);
  return parserAustralie(flux);
}, 150);
