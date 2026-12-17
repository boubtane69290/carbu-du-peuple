// Réunit les prix de tous les pays autour d'un point. Serveur uniquement.
import { AGE_MAX_JOURS } from "@/lib/api";
import { cleStation, getEnseignes } from "@/lib/enseignes";
import { allemagneActive, autourAllemagne, autourAutriche, getEspagne, getItalie, getMexique, getQuebec } from "@/lib/etranger";
import { ouverture } from "@/lib/horaires";
import { type Itineraire, mesureur } from "@/lib/itineraire";
import { getOsm, type InfosOsm } from "@/lib/osm";
import { departement, type Pays, paysAutour } from "@/lib/pays";
import { distanceKm, type Flux, getFlux, heureParis, parisVersIso, type Position } from "@/lib/stations";
import type { Carte, Service } from "@/lib/services";
import type { Carburant, Moyenne, Penurie, Station, StationResultat, StationRupture, StationTrajet } from "@/lib/types";

const FICHIERS = { FR: getFlux, ES: getEspagne, IT: getItalie, CA: getQuebec, MX: getMexique } as const;

/** Prix d'une station pour un carburant. Une voiture qui roule à l'E10 accepte aussi le SP95. */
function prixDe(s: Station, c: Carburant, majMin: string) {
  const p = s.prix[c] ?? (c === "E10" && s.pays ? s.prix.SP95 : undefined);
  if (!p) return null;
  if (p.maj === null) return s.pays ? p : null; // France : un prix sans date n'est pas crédible
  return p.maj >= majMin ? p : null;
}

/** Critères cochés par la personne : une station doit les remplir tous. */
export interface Filtre {
  services?: Service[];
  carte?: Carte;
  ouvert?: boolean;
}
export const garderStation = (s: StationResultat, f: Filtre) =>
  (!f.ouvert || s.automate24h || s.ouverture?.ouvert === true) &&
  (f.services ?? []).every((x) => s.services?.includes(x)) &&
  (!f.carte || Boolean(s.cartes?.includes(f.carte)));

const besoinOsm = (f: Filtre) => Boolean(f.carte || f.services?.includes("adblue"));

/** Ajoute l'enseigne, l'AdBlue, les cartes et l'ouverture à une station lue dans un fichier officiel. */
function completer<T extends Omit<Station, "prix">>(s: T, enseignes: Map<string, string>, osm: Map<string, InfosOsm>) {
  const x = s.pays ? undefined : osm.get(cleStation(s.id));
  return {
    ...s,
    enseigne: s.enseigne ?? (s.pays ? null : (enseignes.get(cleStation(s.id)) ?? null)),
    ...(x?.adblue ? { services: ["adblue" as const, ...(s.services ?? [])] } : {}),
    ...(x?.cartes ? { cartes: x.cartes } : {}),
    ...(s.ruptures ? { ruptures: Object.fromEntries(Object.entries(s.ruptures).map(([c, d]) => [c, parisVersIso(d) ?? d])) } : {}),
    ouverture: ouverture(s.horaires, Date.now(), s.pays === "ES" && s.lng < -12 ? "Atlantic/Canary" : "Europe/Paris"),
  };
}

const SANS = new Map<string, never>();

/** Stations proches en rupture déclarée, et part du département touchée. */
function lireRuptures(stations: Station[], centre: Position, rayonKm: number, carburant: Carburant, poidsLourds: boolean, majMin: string) {
  const ruptures: StationRupture[] = [];
  let proche: Station | null = null;
  let dMin = Infinity;
  for (const s of stations) {
    const d = distanceKm(centre, s);
    if (d < dMin) [proche, dMin] = [s, d];
    const depuis = s.ruptures?.[carburant];
    if (!depuis || d > rayonKm || (poidsLourds && !s.poidsLourds)) continue;
    ruptures.push({ id: s.id, enseigne: s.enseigne, adresse: s.adresse, cp: s.cp, ville: s.ville, lat: s.lat, lng: s.lng, distanceKm: Math.round(d * 100) / 100, depuis: parisVersIso(depuis) });
  }
  const dep = proche && dMin <= 50 ? departement(proche.cp) : null;
  return { ruptures: ruptures.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 20), penurie: dep ? (penuries(stations, carburant, majMin).find((p) => p.departement === dep) ?? null) : null };
}

/** Part des stations de chaque département qui vendent ce carburant et en manquent en ce moment. */
export function penuries(stations: Station[], carburant: Carburant, majMin = heureParis(Date.now() - AGE_MAX_JOURS * 86_400_000)): Penurie[] {
  const deps = new Map<string, { n: number; r: number }>();
  for (const s of stations) {
    const rupture = Boolean(s.ruptures?.[carburant]);
    if (!rupture && !prixDe(s, carburant, majMin)) continue;
    const d = departement(s.cp);
    if (!d) continue;
    const x = deps.get(d) ?? { n: 0, r: 0 };
    x.n++;
    if (rupture) x.r++;
    deps.set(d, x);
  }
  return [...deps].map(([d, { n, r }]) => ({ departement: d, part: Math.round((r / n) * 1000) / 10, enRupture: r, total: n }));
}

/** Prix moyen hors autoroute, dans le pays le plus représenté : on ne mélange pas deux pays. */
export function moyenneDe(stations: StationResultat[]): Moyenne | null {
  const groupes = new Map<Pays, number[]>();
  for (const s of stations) {
    if (s.autoroute) continue;
    const g = groupes.get(s.pays ?? "FR");
    if (g) g.push(s.prix);
    else groupes.set(s.pays ?? "FR", [s.prix]);
  }
  const [pays, prix] = [...groupes].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  return pays && prix && prix.length >= 2 ? { pays, prix: Math.round((prix.reduce((x, y) => x + y, 0) / prix.length) * 1000) / 1000, stations: prix.length } : null;
}

export interface Trouvailles {
  ruptures: StationRupture[];
  penurie: Penurie | null;
  stations: StationResultat[];
  recupereLe: number;
  perime: boolean;
  manquants: Pays[]; // pays concernés dont les prix n'ont pas pu être lus
  flux: Flux | null; // France, pour le repli du code postal
}

export async function chercherAutour(centre: Position, rayonKm: number, carburant: Carburant, poidsLourds: boolean, filtre: Filtre = {}): Promise<Trouvailles> {
  const concernes = paysAutour(centre.lat, centre.lng, rayonKm);
  const majMin = heureParis(Date.now() - AGE_MAX_JOURS * 86_400_000);
  const sortie: Trouvailles = { stations: [], recupereLe: Date.now(), perime: false, manquants: [], flux: null, ruptures: [], penurie: null };

  await Promise.all(
    concernes.map(async (pays) => {
      try {
        if (pays === "DE") {
          if (!allemagneActive()) sortie.manquants.push("DE");
          else sortie.stations.push(...(await autourAllemagne(centre, rayonKm, carburant)));
          return;
        }
        if (pays === "AT") {
          sortie.stations.push(...(await autourAutriche(centre, rayonKm, carburant)));
          return;
        }
        const [flux, enseignes, osm] = await Promise.all([
          FICHIERS[pays](),
          pays === "FR" ? getEnseignes() : SANS,
          pays === "FR" ? getOsm(besoinOsm(filtre)) : SANS,
        ]);
        if (pays === "FR") {
          sortie.flux = flux;
          const r = lireRuptures(flux.stations, centre, rayonKm, carburant, poidsLourds, majMin);
          sortie.ruptures = r.ruptures.map((s) => ({ ...s, enseigne: s.enseigne ?? enseignes.get(cleStation(s.id)) ?? null }));
          sortie.penurie = r.penurie;
        }
        sortie.recupereLe = Math.min(sortie.recupereLe, flux.recupereLe);
        sortie.perime ||= flux.perime;
        for (const s of flux.stations) {
          if (poidsLourds && pays === "FR" && !s.poidsLourds) continue;
          const p = prixDe(s, carburant, majMin);
          if (!p) continue;
          const distance = distanceKm(centre, s);
          if (distance > rayonKm) continue;
          sortie.stations.push({
            ...completer(s, enseignes, osm),
            prix: p.valeur,
            maj: p.maj && parisVersIso(p.maj),
            distanceKm: Math.round(distance * 100) / 100,
          });
        }
      } catch (e) {
        console.error(`[recherche ${pays}]`, e);
        sortie.manquants.push(pays);
      }
    }),
  );
  // L'Allemagne sans clé n'est pas une panne : seule une vraie panne de tous les autres pays est une erreur.
  const actifs = concernes.filter((p) => p !== "DE" || allemagneActive());
  if (actifs.length > 0 && actifs.every((p) => sortie.manquants.includes(p))) throw new Error("Aucun pays disponible");
  for (const s of sortie.stations) if (s.ouvert !== undefined) s.ouverture = { ouvert: s.ouvert };
  if (filtre.services?.length || filtre.carte || filtre.ouvert) sortie.stations = sortie.stations.filter((s) => garderStation(s, filtre));
  return sortie;
}

/** Stations et prix le long d'une route, dans tous les pays traversés. */
export async function chercherLeLong(route: Itineraire, ecartKm: number, carburant: Carburant, poidsLourds: boolean, filtre: Filtre = {}) {
  const traverses = new Set<Pays>();
  for (let i = 0; i < route.points.length; i += 50) for (const p of paysAutour(route.points[i].lat, route.points[i].lng, ecartKm)) traverses.add(p);
  const fin = route.points[route.points.length - 1];
  for (const p of paysAutour(fin.lat, fin.lng, ecartKm)) traverses.add(p);
  const mesurer = mesureur(route, ecartKm);
  const majMin = heureParis(Date.now() - AGE_MAX_JOURS * 86_400_000);
  const sortie = { stations: [] as StationTrajet[], recupereLe: Date.now(), perime: false, manquants: [] as Pays[] };
  const garder = (s: Omit<StationResultat, "distanceKm">) => {
    const m = mesurer(s);
    if (m) sortie.stations.push({ ...s, distanceKm: Math.round(m.ecartKm * 100) / 100, kmTrajet: Math.round(m.km) });
  };
  await Promise.all(
    [...traverses].map(async (pays) => {
      try {
        if (pays === "DE" && !allemagneActive()) return void sortie.manquants.push("DE");
        if (pays === "DE" || pays === "AT") {
          // Ces pays répondent autour d'un point : on les interroge à quelques endroits de la route.
          const chez = route.points.flatMap((p, i) => (paysAutour(p.lat, p.lng, 0).includes(pays) ? [i] : []));
          const pas = Math.max(1, Math.ceil(chez.length / 8));
          const vus = new Set<string>();
          for (let i = Math.floor(pas / 2); i < chez.length; i += pas) {
            const p = route.points[chez[i]];
            for (const s of await (pays === "DE" ? autourAllemagne(p, 15, carburant) : autourAutriche(p, 30, carburant))) {
              if (!vus.has(s.id)) garder(s);
              vus.add(s.id);
            }
          }
          return;
        }
        const [flux, enseignes, osm] = await Promise.all([FICHIERS[pays](), pays === "FR" ? getEnseignes() : SANS, pays === "FR" ? getOsm(besoinOsm(filtre)) : SANS]);
        sortie.recupereLe = Math.min(sortie.recupereLe, flux.recupereLe);
        sortie.perime ||= flux.perime;
        for (const s of flux.stations) {
          if (poidsLourds && pays === "FR" && !s.poidsLourds) continue;
          const p = prixDe(s, carburant, majMin);
          if (p) garder({ ...completer(s, enseignes, osm), prix: p.valeur, maj: p.maj && parisVersIso(p.maj) });
        }
      } catch (e) {
        console.error(`[trajet ${pays}]`, e);
        sortie.manquants.push(pays);
      }
    }),
  );
  const actifs = [...traverses].filter((p) => p !== "DE" || allemagneActive());
  if (actifs.length > 0 && actifs.every((p) => sortie.manquants.includes(p))) throw new Error("Aucun pays disponible");
  for (const s of sortie.stations) if (s.ouvert !== undefined) s.ouverture = { ouvert: s.ouvert };
  if (filtre.services?.length || filtre.carte || filtre.ouvert) sortie.stations = sortie.stations.filter((s) => garderStation(s, filtre));
  return sortie;
}

/** Tous les prix des stations demandées (favoris). */
export async function lireStations(ids: string[]): Promise<{ stations: Station[]; perime: boolean; recupereLe: number }> {
  const sortie = { stations: [] as Station[], perime: false, recupereLe: Date.now() };
  const groupes: [keyof typeof FICHIERS, Set<string>][] = [
    ["FR", new Set(ids.filter((i) => !i.includes(":")))],
    ["ES", new Set(ids.filter((i) => i.startsWith("ES:")))],
    ["IT", new Set(ids.filter((i) => i.startsWith("IT:")))],
    ["CA", new Set(ids.filter((i) => i.startsWith("CA:")))],
    ["MX", new Set(ids.filter((i) => i.startsWith("MX:")))],
  ];
  await Promise.all(
    groupes.map(async ([pays, liste]) => {
      if (liste.size === 0) return;
      const [flux, enseignes, osm] = await Promise.all([FICHIERS[pays](), pays === "FR" ? getEnseignes() : SANS, pays === "FR" ? getOsm(false) : SANS]);
      sortie.perime ||= flux.perime;
      sortie.recupereLe = Math.min(sortie.recupereLe, flux.recupereLe);
      for (const s of flux.stations) {
        if (!liste.has(s.id)) continue;
        sortie.stations.push({
          ...completer(s, enseignes, osm),
          prix: Object.fromEntries(Object.entries(s.prix).map(([nom, p]) => [nom, { valeur: p.valeur, maj: p.maj && parisVersIso(p.maj) }])),
        });
      }
    }),
  );
  return sortie;
}
