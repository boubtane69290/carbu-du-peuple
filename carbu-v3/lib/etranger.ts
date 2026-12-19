// Prix officiels des pays voisins. Serveur uniquement.
// Espagne : Ministerio para la Transición Ecológica (Geoportal de Gasolineras), CC BY 4.0.
// Italie : MIMIT, Osservaprezzi Carburanti, IODL 2.0.
// Autriche : E-Control, Spritpreisrechner.
// Allemagne : MTS-K via Tankerkönig, CC BY 4.0 (clé gratuite dans TANKERKOENIG_CLE).
import { lireChaineIncomplete } from "@/lib/certificat";
import { horairesEspagne } from "@/lib/horaires";
import { distanceKm, type Flux, parisVersIso, type Position } from "@/lib/stations";
import type { Carburant, Station, StationResultat } from "@/lib/types";

const PAUSE_ECHEC_MS = 60_000;

/** Garde un gros fichier en mémoire ; en cas de panne, sert l'ancienne copie en le signalant. */
export function garder(nom: string, dureeMs: number, telecharger: () => Promise<Station[]>, minimum = 1000) {
  const etat = { stations: null as Station[] | null, recupereLe: 0, echec: 0, enCours: null as Promise<void> | null };
  return async (): Promise<Flux> => {
    const expire = Date.now() - etat.recupereLe >= dureeMs;
    if (expire && Date.now() - etat.echec >= PAUSE_ECHEC_MS) {
      etat.enCours ??= telecharger()
        .then((s) => {
          if (s.length < minimum) throw new Error(`${s.length} stations seulement`);
          Object.assign(etat, { stations: s, recupereLe: Date.now(), echec: 0 });
        })
        .catch((e) => {
          etat.echec = Date.now();
          console.error(`[${nom}]`, e);
        })
        .finally(() => {
          etat.enCours = null;
        });
      await etat.enCours;
    }
    if (!etat.stations) throw new Error(`${nom} indisponible`);
    return { stations: etat.stations, recupereLe: etat.recupereLe, perime: Date.now() - etat.recupereLe >= dureeMs };
  };
}

async function lire(url: string, ms: number): Promise<Response> {
  const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(ms), headers: { Accept: "*/*" } });
  if (!rep.ok) throw new Error(`HTTP ${rep.status} ${new URL(url).host}`);
  return rep;
}

const credible = (n: number) => n > 0.2 && n < 5;
const placee = (s: Position) => Number.isFinite(s.lat) && Number.isFinite(s.lng) && (s.lat !== 0 || s.lng !== 0);
const propre = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/* --------------------------------- Espagne -------------------------------- */

const ESPAGNE = [
  "https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/",
  "https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/",
];
const CHAMPS_ES: [string, Carburant][] = [
  ["Precio Gasoleo A", "Gazole"],
  ["Precio Gasolina 95 E5", "SP95"],
  ["Precio Gasolina 95 E10", "E10"],
  ["Precio Gasolina 95 E85", "E85"],
  ["Precio Gasolina 98 E5", "SP98"],
  ["Precio Gases licuados del petróleo", "GPLc"],
];
const virgule = (v: unknown) => Number(String(v ?? "").trim().replace(",", ".") || NaN);

export function parserEspagne(corps: { ListaEESSPrecio?: Record<string, string>[] }): Station[] {
  const stations: Station[] = [];
  for (const l of corps.ListaEESSPrecio ?? []) {
    if (l["Tipo Venta"] === "R") continue; // vente réservée, par exemple aux membres d'une coopérative
    const s: Station = {
      id: `ES:${propre(l.IDEESS)}`,
      pays: "ES",
      enseigne: propre(l["Rótulo"]).slice(0, 60) || null,
      lat: virgule(l.Latitud),
      lng: virgule(l["Longitud (WGS84)"]),
      cp: propre(l["C.P."]),
      ville: propre(l.Municipio || l.Localidad),
      adresse: propre(l["Dirección"]),
      autoroute: /\b(AUTOPISTA|AUTOVIA|AP-\d)/i.test(l["Dirección"] ?? ""),
      automate24h: /L-D: ?24H/i.test(l.Horario ?? ""),
      horaires: horairesEspagne(l.Horario ?? ""),
      prix: {},
    };
    for (const [champ, c] of CHAMPS_ES) {
      const valeur = virgule(l[champ]);
      if (credible(valeur)) s.prix[c] = { valeur, maj: null }; // prix en vigueur, sans date par station
    }
    if (placee(s) && Object.keys(s.prix).length) stations.push(s);
  }
  return stations;
}

export const getEspagne = garder("Espagne", 30 * 60_000, async () => {
  let derniere: unknown;
  for (const url of ESPAGNE) {
    try {
      return parserEspagne(await (await lire(url, 25_000)).json());
    } catch (e) {
      derniere = e;
    }
  }
  throw derniere;
});

/* ---------------------------------- Italie -------------------------------- */

const ITALIE = "https://www.mimit.gov.it/images/exportCSV/";
const CARBURANTS_IT: Record<string, Carburant> = { Gasolio: "Gazole", Benzina: "SP95", GPL: "GPLc" };

export function parserItalie(anagrafica: string, prezzi: string): Station[] {
  const parId = new Map<string, Station>();
  for (const ligne of anagrafica.split(/\r?\n/)) {
    const c = ligne.split("|").map((x) => x.replace(/^"|"$/g, "").trim());
    if (c.length < 10 || !/^\d+$/.test(c[0])) continue;
    // On lit la fin de ligne à rebours : un « | » oublié dans un nom ne décale pas la position.
    const [type, , adresse, ville, , lat, lng] = c.slice(-7);
    const s: Station = {
      id: `IT:${c[0]}`,
      pays: "IT",
      enseigne: c[2] === "Pompe Bianche" ? null : c[2].slice(0, 60) || null,
      lat: Number(lat || NaN),
      lng: Number(lng || NaN),
      cp: "",
      ville: propre(ville),
      adresse: propre(adresse).replace(/ \d{5}$/, ""),
      autoroute: type === "Autostradale",
      automate24h: false,
      prix: {},
    };
    if (placee(s)) parId.set(c[0], s);
  }
  const libreService = new Set<string>();
  for (const ligne of prezzi.split(/\r?\n/)) {
    const [id, nom, prix, self, date] = ligne.replace(/^"|"$/g, "").split("|");
    const s = parId.get(id);
    const carburant = CARBURANTS_IT[nom];
    const valeur = Number(prix);
    if (!s || !carburant || !credible(valeur)) continue;
    // "15/12/2026 11:49:16" : l'heure italienne est la même qu'à Paris.
    const d = /^(\d\d)\/(\d\d)\/(\d{4}) ([\d:]{8})/.exec(date ?? "");
    const cle = `${id}${carburant}`;
    // Le prix en libre-service est préféré au prix avec service.
    if (s.prix[carburant] && (self !== "1" || libreService.has(cle))) continue;
    if (self === "1") libreService.add(cle);
    s.prix[carburant] = { valeur, maj: d ? `${d[3]}-${d[2]}-${d[1]} ${d[4]}` : null };
  }
  return [...parId.values()].filter((s) => Object.keys(s.prix).length);
}

export const getItalie = garder("Italie", 3 * 3600_000, async () => {
  const [a, p] = await Promise.all(
    ["anagrafica_impianti_attivi.csv", "prezzo_alle_8.csv"].map(async (f) => (await lire(ITALIE + f, 25_000)).text()),
  );
  return parserItalie(a, p);
});

/* ----------------------------- Québec et Mexique ---------------------------- */
// En Amérique, SP95 désigne ici l'essence ordinaire (« Régulier », « Regular ») et SP98 le super (« Premium »).

const CARBURANTS_QC: Record<string, Carburant> = { "Régulier": "SP95", Super: "SP98", Diesel: "Gazole" };

export function parserQuebec(corps: { features?: any[] }): Station[] {
  return (corps.features ?? []).flatMap((f): Station[] => {
    const p = f.properties ?? {};
    const morceaux = propre(p.Address).split(", ");
    const s: Station = {
      id: "",
      pays: "CA",
      enseigne: /^(aucun|indépendant)$/i.test(propre(p.brand)) ? propre(p.Name).slice(0, 60) : propre(p.brand).slice(0, 60) || null,
      lat: Number(f.geometry?.coordinates?.[1]),
      lng: Number(f.geometry?.coordinates?.[0]),
      cp: propre(p.PostalCode),
      ville: morceaux.length > 1 ? morceaux[morceaux.length - 1] : propre(p.Region),
      adresse: morceaux.slice(0, -1).join(", ") || propre(p.Address),
      autoroute: false,
      automate24h: false,
      prix: {},
    };
    // Le fichier n'a pas d'identifiant : la position au mètre près en tient lieu.
    s.id = `CA:${Math.round(s.lat * 1e5)}_${Math.round(-s.lng * 1e5)}`;
    for (const x of p.Prices ?? []) {
      const c = CARBURANTS_QC[x.GasType];
      const valeur = Number.parseFloat(String(x.Price ?? "").replace(",", ".")) / 100; // "159.4¢"
      if (c && x.IsAvailable && credible(valeur)) s.prix[c] = { valeur, maj: null };
    }
    return placee(s) && Object.keys(s.prix).length ? [s] : [];
  });
}

export const getQuebec = garder("Québec", 10 * 60_000, async () =>
  parserQuebec(await (await lire("https://regieessencequebec.ca/stations.geojson.gz", 20_000)).json()),
);

const MEXIQUE = "https://publicacionexterna.azurewebsites.net/publicaciones/";
const CARBURANTS_MX: Record<string, Carburant> = { regular: "SP95", premium: "SP98", diesel: "Gazole" };
const decoderXml = (t: string) =>
  t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[e as string]!);

export function parserMexique(lieux: string, prix: string): Station[] {
  const parId = new Map<string, Station>();
  for (const [, id, corps] of lieux.matchAll(/<place\s+place_id="(\w+)"[^>]*>([\s\S]*?)<\/place>/g)) {
    const balise = (n: string) => new RegExp(`<${n}>([\\s\\S]*?)</${n}>`).exec(corps)?.[1] ?? "";
    const s: Station = {
      id: `MX:${id}`, pays: "MX", enseigne: propre(decoderXml(balise("name"))).slice(0, 60) || null,
      lat: Number(balise("y") || NaN), lng: Number(balise("x") || NaN), cp: "", ville: "", adresse: "",
      autoroute: false, automate24h: false, prix: {},
    };
    if (placee(s)) parId.set(id, s);
  }
  for (const [, id, corps] of prix.matchAll(/<place\s+place_id="(\w+)"[^>]*>([\s\S]*?)<\/place>/g)) {
    const s = parId.get(id);
    if (!s) continue;
    for (const [, type, v] of corps.matchAll(/<gas_price\s+type="(\w+)"[^>]*>([\d.]+)</g)) {
      const c = CARBURANTS_MX[type];
      const valeur = Number(v);
      if (c && valeur > 10 && valeur < 60) s.prix[c] = { valeur, maj: null }; // pesos par litre
    }
  }
  return [...parId.values()].filter((s) => Object.keys(s.prix).length);
}

export const getMexique = garder("Mexique", 3 * 3600_000, async () => {
  const [l, p] = await Promise.all(["places", "prices"].map(async (f) => (await lire(MEXIQUE + f, 25_000)).text()));
  return parserMexique(l, p);
});

/* --------------- Autriche et Allemagne : interrogées par position --------------- */

const cachePosition = new Map<string, { quand: number; stations: StationResultat[] }>();

async function parPosition(cle: string, f: () => Promise<StationResultat[]>): Promise<StationResultat[]> {
  const connu = cachePosition.get(cle);
  if (connu && Date.now() - connu.quand < 5 * 60_000) return connu.stations;
  const stations = await f();
  if (cachePosition.size >= 200) cachePosition.delete(cachePosition.keys().next().value!);
  cachePosition.set(cle, { quand: Date.now(), stations });
  return stations;
}

/** L'Autriche ne publie que les 5 prix les plus bas autour d'un point : c'est ce qu'on cherche. */
export async function autourAutriche(c: Position, rayonKm: number, carburant: Carburant): Promise<StationResultat[]> {
  const type = ({ Gazole: "DIE", E10: "SUP" } as Partial<Record<Carburant, string>>)[carburant];
  if (!type) return [];
  const lu = await parPosition(`AT${type}${c.lat.toFixed(2)},${c.lng.toFixed(2)}`, async () => {
    const q = new URLSearchParams({ latitude: String(c.lat), longitude: String(c.lng), fuelType: type, includeClosed: "false" });
    const corps = (await (await lire(`https://api.e-control.at/sprit/1.0/search/gas-stations/by-address?${q}`, 10_000)).json()) as any[];
    return corps.flatMap((s): StationResultat[] => {
      const prix = Number(s.prices?.[0]?.amount);
      if (!credible(prix)) return [];
      return [{
        id: `AT:${s.id}`, pays: "AT", enseigne: propre(s.name).slice(0, 60) || null,
        lat: Number(s.location.latitude), lng: Number(s.location.longitude),
        cp: propre(s.location.postalCode), ville: propre(s.location.city), adresse: propre(s.location.address),
        autoroute: false, automate24h: false, ouvert: typeof s.open === "boolean" ? s.open : undefined, prix, maj: null, distanceKm: 0,
      }];
    });
  });
  return mesurer(lu, c, rayonKm);
}

export const allemagneActive = () => Boolean(process.env.TANKERKOENIG_CLE?.trim());

export async function autourAllemagne(c: Position, rayonKm: number, carburant: Carburant): Promise<StationResultat[]> {
  const champ = ({ Gazole: "diesel", SP95: "e5", E10: "e10" } as Partial<Record<Carburant, string>>)[carburant];
  if (!champ) return [];
  const rad = Math.min(25, rayonKm); // maximum accepté par le service
  const lu = await parPosition(`DE${champ}${rad}${c.lat.toFixed(2)},${c.lng.toFixed(2)}`, async () => {
    const q = new URLSearchParams({ lat: String(c.lat), lng: String(c.lng), rad: String(rad), sort: "dist", type: "all", apikey: process.env.TANKERKOENIG_CLE!.trim() });
    const corps = await (await lire(`https://creativecommons.tankerkoenig.de/json/list.php?${q}`, 10_000)).json();
    if (!corps.ok) throw new Error(`Tankerkönig : ${propre(corps.message)}`);
    return (corps.stations as any[]).flatMap((s): StationResultat[] => {
      const prix = Number(s[champ]);
      if (!credible(prix) || s.isOpen === false) return [];
      return [{
        id: `DE:${s.id}`, pays: "DE", enseigne: propre(s.brand || s.name).slice(0, 60) || null, lat: s.lat, lng: s.lng,
        cp: String(s.postCode ?? "").padStart(5, "0"), ville: propre(s.place), adresse: propre(`${s.street ?? ""} ${s.houseNumber ?? ""}`),
        autoroute: /\bBAB\b|autobahn/i.test(`${s.street} ${s.name}`), automate24h: false, ouvert: s.isOpen === true ? true : undefined, prix, maj: null, distanceKm: 0,
      }];
    });
  });
  return mesurer(lu, c, rayonKm);
}

/* ---------------- Roumanie : interrogée par position, 5 km au plus ---------------- */

const ROUMANIE = "https://monitorulpreturilor.info/pmonsvc/Gas/GetGasItemsByLatLon";
const CARBURANTS_RO: Partial<Record<Carburant, number>> = { Gazole: 21, SP95: 11, E10: 11, SP98: 12, GPLc: 31 };

/** Le service répond en XML ; prix et stations sont dans deux listes reliées par l'identifiant. */
export function parserRoumanie(xml: string): StationResultat[] {
  const balise = (corps: string, n: string) => propre(decoderXml(new RegExp(`<${n}>([^<]*)</${n}>`).exec(corps)?.[1] ?? ""));
  const prix = new Map<string, number>();
  for (const [, p] of xml.matchAll(/<GasProduct>([\s\S]*?)<\/GasProduct>/g)) {
    const id = balise(p, "Stationid");
    const v = Number(balise(p, "Price"));
    if (id && v > 2 && v < 25 && v < (prix.get(id) ?? Infinity)) prix.set(id, v); // lei par litre
  }
  return [...xml.matchAll(/<GasStation>([\s\S]*?)<\/GasStation>/g)].flatMap(([, s]): StationResultat[] => {
    const suite = s.slice(s.indexOf("</Addr>"));
    const id = balise(suite, "Id");
    const reseau = /<Network>([\s\S]*?)<\/Network>/.exec(suite)?.[1] ?? "";
    const valeur = prix.get(id);
    const lat = Number(balise(s, "Lat") || NaN);
    const lng = Number(balise(s, "Lon") || NaN);
    if (!valeur || !/^\w{1,20}$/.test(id) || !(lat > 43 && lat < 49 && lng > 20 && lng < 30)) return [];
    const d = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/.exec(balise(suite, "Updatedate"));
    return [{
      id: `RO:${id}`, pays: "RO", enseigne: balise(reseau, "Id").slice(0, 60) || null, lat, lng, cp: "", ville: balise(suite, "Name"), adresse: balise(s, "Addrstring"),
      autoroute: /\bA\d\b|autostrad/i.test(`${balise(suite, "Name")} ${balise(s, "Addrstring")}`), automate24h: false, prix: valeur,
      // Heure de Bucarest, une heure de plus qu'à Paris toute l'année.
      maj: d ? parisVersIso(heureRecule(`${d[3]}-${d[2]}-${d[1]}T${d[4]}:${d[5]}:00Z`)) : null, distanceKm: 0,
    }];
  });
}
const heureRecule = (iso: string) => new Date(Date.parse(iso) - 3600_000).toISOString().slice(0, 19).replace("T", " ");

export async function autourRoumanie(c: Position, rayonKm: number, carburant: Carburant): Promise<StationResultat[]> {
  const type = CARBURANTS_RO[carburant];
  if (!type) return [];
  // Au-delà de 5 km, on ajoute une couronne de 6 points : environ 13 km couverts.
  const points = [c, ...(rayonKm > 5 ? [0, 60, 120, 180, 240, 300].map((a) => {
    const r = (a * Math.PI) / 180;
    return { lat: c.lat + (8.6 * Math.cos(r)) / 111.195, lng: c.lng + (8.6 * Math.sin(r)) / (111.195 * Math.cos((c.lat * Math.PI) / 180)) };
  }) : [])];
  const lus = await Promise.allSettled(points.map((p) =>
    parPosition(`RO${type}${p.lat.toFixed(2)},${p.lng.toFixed(2)}`, async () => {
      const q = new URLSearchParams({ lat: p.lat.toFixed(5), lon: p.lng.toFixed(5), buffer: "5000", CSVGasCatalogProductIds: String(type), OrderBy: "dist" });
      const url = `${ROUMANIE}?${q}`;
      // Le site roumain n'envoie pas son certificat intermédiaire : la lecture simple échoue, la seconde le retrouve.
      return parserRoumanie(await lire(url, 10_000).then((r) => r.text()).catch((e) => {
        if (/^HTTP /.test(e?.message ?? "")) throw e;
        return lireChaineIncomplete(url, 10_000);
      }));
    })));
  if (lus[0].status === "rejected") throw lus[0].reason;
  const uniques = new Map(lus.flatMap((l) => (l.status === "fulfilled" ? l.value.map((s) => [s.id, s] as const) : [])));
  return mesurer([...uniques.values()], c, rayonKm);
}

const mesurer = (liste: StationResultat[], c: Position, rayonKm: number) =>
  liste
    .map((s) => ({ ...s, distanceKm: Math.round(distanceKm(c, s) * 100) / 100 }))
    .filter((s) => s.distanceKm <= rayonKm);

/* ------------------------------- Recherche de ville ------------------------------ */

export interface Ville {
  nom: string;
  lat: number;
  lng: number;
}

// L'Autriche et l'Allemagne ne publient pas de liste complète : grandes villes et étapes routières.
const VILLES: Record<"AT" | "DE", [string, number, number][]> = {
  AT: [
    ["Wien", 48.208, 16.373], ["Graz", 47.071, 15.438], ["Linz", 48.306, 14.286], ["Salzburg", 47.8, 13.044], ["Innsbruck", 47.268, 11.393],
    ["Klagenfurt", 46.624, 14.308], ["Villach", 46.614, 13.846], ["Wels", 48.157, 14.025], ["St. Pölten", 48.204, 15.626], ["Dornbirn", 47.413, 9.742],
    ["Bregenz", 47.503, 9.747], ["Feldkirch", 47.238, 9.599], ["Kufstein", 47.583, 12.17], ["Steyr", 48.043, 14.421], ["Wiener Neustadt", 47.813, 16.245],
    ["Leoben", 47.377, 15.091], ["Eisenstadt", 47.846, 16.528],
  ],
  DE: [
    ["Berlin", 52.52, 13.405], ["Hamburg", 53.551, 9.994], ["München", 48.137, 11.575], ["Köln", 50.938, 6.96], ["Frankfurt am Main", 50.111, 8.682],
    ["Stuttgart", 48.776, 9.183], ["Düsseldorf", 51.227, 6.774], ["Dortmund", 51.514, 7.465], ["Essen", 51.456, 7.012], ["Leipzig", 51.34, 12.373],
    ["Bremen", 53.079, 8.802], ["Dresden", 51.05, 13.738], ["Hannover", 52.376, 9.732], ["Nürnberg", 49.452, 11.077], ["Duisburg", 51.435, 6.763],
    ["Mannheim", 49.488, 8.466], ["Karlsruhe", 49.007, 8.404], ["Freiburg im Breisgau", 47.999, 7.842], ["Saarbrücken", 49.24, 6.997], ["Trier", 49.75, 6.637],
    ["Aachen", 50.776, 6.084], ["Kehl", 48.573, 7.815], ["Offenburg", 48.473, 7.944], ["Kaiserslautern", 49.444, 7.769], ["Koblenz", 50.357, 7.589],
    ["Bonn", 50.737, 7.098], ["Münster", 51.961, 7.626], ["Bielefeld", 52.021, 8.532], ["Kassel", 51.313, 9.48], ["Würzburg", 49.791, 9.953],
    ["Ulm", 48.401, 9.988], ["Augsburg", 48.371, 10.898], ["Regensburg", 49.013, 12.102], ["Passau", 48.567, 13.431], ["Erfurt", 50.985, 11.03],
    ["Magdeburg", 52.12, 11.628], ["Kiel", 54.323, 10.123], ["Lübeck", 53.866, 10.687], ["Rostock", 54.092, 12.099], ["Heidelberg", 49.399, 8.672],
    ["Heilbronn", 49.142, 9.219], ["Mainz", 49.993, 8.247], ["Konstanz", 47.663, 9.175], ["Lörrach", 47.616, 7.661], ["Weil am Rhein", 47.593, 7.621],
  ],
};

const simple = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// Noms français des villes étrangères les plus demandées.
const TRADUCTIONS: Record<string, string> = {
  milan: "milano", turin: "torino", genes: "genova", rome: "roma", naples: "napoli", florence: "firenze", venise: "venezia", bologne: "bologna",
  vintimille: "ventimiglia", coni: "cuneo", aoste: "aosta", verone: "verona", barcelone: "barcelona", madrid: "madrid", seville: "sevilla",
  saragosse: "zaragoza", "saint sebastien": "donostia", gerone: "girona", figueras: "figueres", pampelune: "pamplona", valence: "valencia", alicante: "alacant",
  vienne: "wien", salzbourg: "salzburg", munich: "munchen", cologne: "koln", francfort: "frankfurt", hambourg: "hamburg", nuremberg: "nurnberg",
  sarrebruck: "saarbrucken", treves: "trier", fribourg: "freiburg", "aix la chapelle": "aachen", mayence: "mainz", coblence: "koblenz", dresde: "dresden",
  breme: "bremen", hanovre: "hannover", constance: "konstanz", ratisbonne: "regensburg", genoa: "genova", venice: "venezia", turino: "torino",
  vienna: "wien", nuremburg: "nurnberg",
};

/** Villes d'un pays voisin, tirées des stations elles-mêmes : aucun autre service n'est sollicité. */
export async function chercherVilles(pays: "ES" | "IT" | "AT" | "DE", texte: string): Promise<Ville[]> {
  const q = simple(texte);
  if (q.length < 2) return [];
  const cherche = [q, TRADUCTIONS[q]].filter(Boolean) as string[];
  const rang = (nom: string) => {
    const n = simple(nom);
    return Math.min(...cherche.map((c) => (n === c ? 0 : n.startsWith(c) ? 1 : ` ${n}`.includes(` ${c}`) ? 2 : 9)));
  };
  if (pays === "AT" || pays === "DE") {
    return VILLES[pays]
      .map(([nom, lat, lng]) => ({ nom, lat, lng, r: rang(nom) }))
      .filter((v) => v.r < 9)
      .sort((a, b) => a.r - b.r)
      .filter((v, _, t) => t[0].r > 0 || v.r === 0) // nom exact : inutile de demander
      .slice(0, 6)
      .map(({ r: _, ...v }) => v);
  }
  const { stations } = await (pays === "ES" ? getEspagne() : getItalie());
  const groupes = new Map<string, { nom: string; lats: number[]; lngs: number[]; r: number }>();
  const cp = /^\d{5}$/.test(texte.trim()) ? texte.trim() : null;
  for (const s of stations) {
    const r = cp ? (s.cp === cp ? 0 : 9) : rang(s.ville);
    if (r === 9 || !s.ville) continue;
    const g = groupes.get(s.ville) ?? { nom: s.ville, lats: [], lngs: [], r };
    g.lats.push(s.lat);
    g.lngs.push(s.lng);
    groupes.set(s.ville, g);
  }
  // La médiane résiste à une station mal placée dans le fichier.
  const milieu = (t: number[]) => t.sort((a, b) => a - b)[t.length >> 1];
  return [...groupes.values()]
    .sort((a, b) => a.r - b.r || b.lats.length - a.lats.length)
    .filter((g, _, t) => t[0].r > 0 || g.r === 0)
    .slice(0, 6)
    .map((g) => ({ nom: g.nom, lat: milieu(g.lats), lng: milieu(g.lngs) }));
}

