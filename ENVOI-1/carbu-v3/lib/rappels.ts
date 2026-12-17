// Rappels constructeurs : RappelConso, base officielle de l'État (DGCCRF), Licence Ouverte 2.0. Serveur uniquement.
import { CLES_MARQUES, type MarqueRappel } from "@/lib/marques";

const API = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/rappelconso-v2-gtin-espaces/records";
const CHAMPS = "marque_produit,modeles_ou_references,informations_complementaires,libelle,date_publication,motif_rappel,risques_encourus,lien_vers_la_fiche_rappel";
const CACHE_MS = 6 * 3600_000;
const PAGES_MAX = 5; // 500 fiches : la marque la plus rappelée en a 190 environ

export interface Rappel {
  modeles: string;
  numeros: string; // plages de numéros VIN, si la fiche les donne
  motif: string;
  risque: string;
  date: string; // AAAA-MM-JJ
  lien: string;
  airbag: boolean; // airbag qui peut projeter des morceaux de métal, comme les Takata
}
export interface ReponseRappels {
  total: number; // toutes les fiches de la marque
  rappels: Rappel[];
}
type Fiche = Rappel & { cherche: string };

const simple = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const propre = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const phrase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function lireFiche(r: Record<string, unknown>): Fiche | null {
  const lien = propre(r.lien_vers_la_fiche_rappel);
  // Les camions et les engins partagent parfois le nom d'une marque de voitures.
  if (!lien.startsWith("https://rappel.conso.gouv.fr/") || /trucks?\b/i.test(propre(r.marque_produit))) return null;
  const reference = propre(r.modeles_ou_references);
  const vin = reference.search(/\b(niv|vin)\b/i);
  const modeles = (vin > 0 ? reference.slice(0, vin) : reference).replace(/[\s.,]+$/, "");
  // Les numéros d'homologation (e2*2007/46*0003) n'aident personne et fausseraient la recherche.
  const infos = propre(propre(r.informations_complementaires).replace(/\b[eg]\d+\*[^\s,;)]*/gi, "")).replace(/^[\s,;:?]+|[\s,;:?]+$/g, "");
  const motif = propre(r.motif_rappel);
  return {
    // « voiture particulière. » seul ne dit rien : le modèle est alors dans les informations complémentaires.
    modeles: phrase((/^(voiture|vehicule|véhicule)[^,]*$/i.test(modeles) || !modeles ? infos || modeles : modeles).slice(0, 300)),
    numeros: vin > 0 ? reference.slice(vin).slice(0, 400).toUpperCase() : "",
    motif: phrase(motif.length > 400 ? `${motif.slice(0, 400).replace(/\s\S*$/, "")}…` : motif),
    risque: phrase(propre(r.risques_encourus).replaceAll("|", ", ")),
    date: propre(r.date_publication).slice(0, 10),
    lien,
    airbag: /takata/i.test(`${modeles} ${motif} ${infos}`) || (/airbag|coussins? gonflable/i.test(motif) && /gonfleur/i.test(motif) && /fragment|éclat|projet|projection|rupture/i.test(motif)),
    cherche: ` ${simple(`${reference} ${infos} ${propre(r.libelle)}`)} `,
  };
}

const cache = new Map<string, { quand: number; fiches: Promise<Fiche[]> }>();

async function telecharger(marque: MarqueRappel): Promise<Fiche[]> {
  const noms = CLES_MARQUES[marque].map((m) => `marque_produit like "${m}"`).join(" or ");
  const fiches: Fiche[] = [];
  for (let page = 0; page < PAGES_MAX; page++) {
    const q = new URLSearchParams({
      where: `sous_categorie_produit="automobiles, motos, scooters" and (${noms})`,
      select: CHAMPS, order_by: "date_publication desc", limit: "100", offset: String(page * 100),
    });
    const rep = await fetch(`${API}?${q}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (!rep.ok) throw new Error(`RappelConso : HTTP ${rep.status}`);
    const { results, total_count } = (await rep.json()) as { results: Record<string, unknown>[]; total_count: number };
    fiches.push(...results.flatMap((r) => lireFiche(r) ?? []));
    if ((page + 1) * 100 >= total_count) break;
  }
  // La même fiche revient parfois une fois par référence.
  return [...new Map(fiches.map((f) => [f.lien, f])).values()];
}

/** Le nom du modèle doit apparaître en entier : « 208 » ne trouve pas « 2008 ». « C 3 » et « C3 » se valent. */
export function correspond(cherche: string, modele: string): boolean {
  const m = simple(modele);
  const colle = m.replace(/ /g, "");
  return [m, colle, colle.replace(/([a-z])(\d)/g, "$1 $2")].some((x) => cherche.includes(` ${x} `));
}

export async function chercherRappels(marque: MarqueRappel, modele: string): Promise<ReponseRappels> {
  const connu = cache.get(marque);
  let fiches = connu && Date.now() - connu.quand < CACHE_MS ? connu.fiches : null;
  if (!fiches) {
    fiches = telecharger(marque);
    cache.set(marque, { quand: Date.now(), fiches });
    fiches.catch(() => cache.delete(marque));
  }
  const liste = await fiches;
  return { total: liste.length, rappels: liste.filter((f) => !simple(modele) || correspond(f.cherche, modele)).slice(0, 60).map(({ cherche: _, ...r }) => r) };
}
