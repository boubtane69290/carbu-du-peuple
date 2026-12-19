// Données et calculs de l'onglet « Ma voiture ». Aucun service payant : tout est dans ce fichier.

/* ------------------------------- Consommation ------------------------------ */

export const CARROSSERIES = { citadine: "Citadine", berline: "Berline", suv: "SUV", utilitaire: "Utilitaire" } as const;
export const MOTEURS = { essence: "Essence", diesel: "Diesel", hybride: "Hybride", gpl: "GPL", electrique: "Électrique" } as const;
export const AGES = { recente: "Récente", moyenne: "Moyenne", ancienne: "Ancienne" } as const;
export const DETAIL_AGES: Record<Age, string> = { recente: "Moins de 5 ans", moyenne: "De 5 à 12 ans", ancienne: "Plus de 12 ans" };
export type Carrosserie = keyof typeof CARROSSERIES;
export type Moteur = keyof typeof MOTEURS;
export type Age = keyof typeof AGES;

/**
 * Ordres de grandeur en usage réel mixte (ville et route) : L/100 km, ou kWh/100 km pour l'électrique.
 * Dans l'ordre : récente, moyenne, ancienne. L'hybride est une hybride simple, sans recharge sur prise.
 */
export const CONSOMMATIONS: Record<Carrosserie, Record<Moteur, readonly [number, number, number]>> = {
  citadine: { essence: [5.8, 6.5, 7.2], diesel: [4.6, 5.2, 5.8], hybride: [4.5, 5, 5.6], gpl: [7.3, 8.1, 9], electrique: [15, 16.5, 18] },
  berline: { essence: [6.5, 7.4, 8.4], diesel: [5.2, 5.9, 6.6], hybride: [4.9, 5.5, 6.2], gpl: [8.1, 9.3, 10.5], electrique: [17, 18.5, 20] },
  suv: { essence: [7.2, 8.2, 9.5], diesel: [6.2, 6.8, 7.6], hybride: [5.8, 6.4, 7.2], gpl: [9, 10.3, 11.9], electrique: [19.5, 21.5, 24] },
  utilitaire: { essence: [8.5, 9.5, 11], diesel: [7.5, 8.4, 9.5], hybride: [7.2, 8, 9], gpl: [10.6, 11.9, 13.8], electrique: [24, 27, 30] },
};
const RESERVOIRS: Record<Carrosserie, number> = { citadine: 45, berline: 55, suv: 55, utilitaire: 75 };

export interface Profil {
  carrosserie: Carrosserie;
  moteur: Moteur;
  age: Age;
}
export interface Estimation {
  conso: number;
  unite: "L" | "kWh";
  reservoir: number | null; // null pour l'électrique
}

export function estimer({ carrosserie, moteur, age }: Profil): Estimation {
  const conso = CONSOMMATIONS[carrosserie][moteur][(Object.keys(AGES) as Age[]).indexOf(age)];
  return moteur === "electrique" ? { conso, unite: "kWh", reservoir: null } : { conso, unite: "L", reservoir: moteur === "gpl" ? 45 : RESERVOIRS[carrosserie] };
}
export const CONSO_KWH = 17; // avant toute estimation

/* -------------------------------- Entretien -------------------------------- */

/** Intervalles moyens et prudents. Le carnet du constructeur passe toujours avant. */
export const POSTES = {
  vidange: { nom: "Vidange", km: 15_000, mois: 12, recherche: "vidange" },
  plaquettes: { nom: "Plaquettes de frein", km: 30_000, mois: null, recherche: "freins" },
  pneus: { nom: "Pneus", km: 40_000, mois: null, recherche: "pneus" },
  distribution: { nom: "Distribution", km: 100_000, mois: 84, recherche: "vidange" },
  controle: { nom: "Contrôle technique", km: null, mois: 24, recherche: "controle" },
} as const satisfies Record<string, { nom: string; km: number | null; mois: number | null; recherche: Recherche }>;
export type Poste = keyof typeof POSTES;

export interface Suivi {
  km: number | null; // au dernier entretien
  date: string | null; // AAAA-MM-JJ
  tousKm?: number; // intervalle changé par la personne
  tousMois?: number;
}
export interface CarnetAuto {
  km: number | null; // compteur aujourd'hui
  postes: Partial<Record<Poste, Suivi>>;
}
export const CARNET_VIDE: CarnetAuto = { km: null, postes: {} };

export type Niveau = "ok" | "bientot" | "urgent";
export interface Etat {
  part: number; // 0 à 1 et plus : part de l'intervalle déjà écoulée
  niveau: Niveau;
  resteKm: number | null;
  echeance: string | null; // AAAA-MM-JJ
}

/** Ajoute des mois sans déborder : 31 janvier + 1 mois = 28 ou 29 février. */
export function ajouterMois(date: string, mois: number): string {
  const [a, m, j] = date.split("-").map(Number);
  const fin = new Date(Date.UTC(a, m - 1 + mois + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + mois, Math.min(j, fin))).toISOString().slice(0, 10);
}

export const intervalles = (poste: Poste, s?: Suivi) => ({ km: s?.tousKm ?? POSTES[poste].km, mois: s?.tousMois ?? POSTES[poste].mois });

/** null tant qu'il manque de quoi calculer. Le critère le plus avancé, km ou date, décide de la couleur. */
export function etatPoste(poste: Poste, s: Suivi | undefined, compteur: number | null, aujourdhui: string): Etat | null {
  if (!s) return null;
  const { km, mois } = intervalles(poste, s);
  const parts: number[] = [];
  let resteKm: number | null = null;
  let echeance: string | null = null;
  if (km && s.km !== null && compteur !== null) {
    resteKm = s.km + km - compteur;
    parts.push(Math.max(0, compteur - s.km) / km);
  }
  if (mois && s.date) {
    echeance = ajouterMois(s.date, mois);
    const t0 = Date.parse(s.date);
    parts.push(Math.max(0, Date.parse(aujourdhui) - t0) / (Date.parse(echeance) - t0));
  }
  if (parts.length === 0) return null;
  const part = Math.max(...parts);
  return { part, niveau: part >= 1 ? "urgent" : part >= 0.8 ? "bientot" : "ok", resteKm, echeance };
}

/* --------------------------- Recherches Google Maps ------------------------- */

export type Recherche = "vidange" | "pneus" | "freins" | "concession" | "controle" | "lavage" | "depannage";

// Les mots cherchés sont ceux du pays, pas ceux de la langue de l'application.
const MOTS: Record<"fr" | "es" | "de" | "it" | "pt" | "nl" | "pl" | "ro" | "hr" | "sl" | "is" | "tr" | "ar" | "en", Record<Recherche, string>> = {
  fr: { vidange: "garage vidange pas cher", pneus: "pneus montage pas cher", freins: "garage plaquettes de frein", concession: "concession automobile", controle: "contrôle technique", lavage: "lavage auto gonflage", depannage: "dépannage remorquage" },
  es: { vidange: "taller cambio de aceite barato", pneus: "neumáticos baratos montaje", freins: "taller pastillas de freno", concession: "concesionario", controle: "ITV inspección técnica de vehículos", lavage: "lavado de coches", depannage: "grúa asistencia en carretera" },
  de: { vidange: "Werkstatt Ölwechsel günstig", pneus: "Reifenservice günstig", freins: "Werkstatt Bremsbeläge", concession: "Autohaus", controle: "Hauptuntersuchung TÜV", lavage: "Autowäsche", depannage: "Abschleppdienst" },
  it: { vidange: "officina cambio olio economico", pneus: "gommista economico", freins: "officina pastiglie freni", concession: "concessionaria auto", controle: "revisione auto", lavage: "autolavaggio", depannage: "soccorso stradale" },
  pt: { vidange: "oficina mudança de óleo barata", pneus: "pneus baratos montagem", freins: "oficina pastilhas de travão", concession: "concessionário automóvel", controle: "inspeção automóvel", lavage: "lavagem de carros", depannage: "reboque assistência em viagem" },
  nl: { vidange: "garage olie verversen goedkoop", pneus: "goedkope banden montage", freins: "garage remblokken", concession: "autodealer", controle: "APK keuring", lavage: "autowasstraat", depannage: "pechhulp takeldienst" },
  pl: { vidange: "tania wymiana oleju warsztat", pneus: "tanie opony wulkanizacja", freins: "warsztat klocki hamulcowe", concession: "salon samochodowy", controle: "stacja kontroli pojazdów", lavage: "myjnia samochodowa", depannage: "pomoc drogowa laweta" },
  ro: { vidange: "service auto schimb ulei ieftin", pneus: "vulcanizare anvelope ieftine", freins: "service auto plăcuțe frână", concession: "dealer auto", controle: "stație ITP", lavage: "spălătorie auto", depannage: "tractări auto asistență rutieră" },
  hr: { vidange: "autoservis zamjena ulja povoljno", pneus: "vulkanizer gume povoljno", freins: "autoservis kočione pločice", concession: "autokuća", controle: "stanica za tehnički pregled", lavage: "autopraonica", depannage: "vučna služba pomoć na cesti" },
  sl: { vidange: "avtoservis menjava olja poceni", pneus: "vulkanizer poceni pnevmatike", freins: "avtoservis zavorne ploščice", concession: "avtosalon", controle: "tehnični pregled vozil", lavage: "avtopralnica", depannage: "vlečna služba avto" },
  is: { vidange: "smurstöð olíuskipti", pneus: "dekkjaverkstæði", freins: "bílaverkstæði bremsuklossar", concession: "bílaumboð", controle: "bifreiðaskoðun", lavage: "bílaþvottastöð", depannage: "dráttarbíll vegaaðstoð" },
  tr: { vidange: "ucuz yağ değişimi oto servis", pneus: "ucuz lastik montaj", freins: "fren balatası oto servis", concession: "araba bayii", controle: "araç muayene istasyonu", lavage: "oto yıkama", depannage: "oto çekici yol yardım" },
  ar: { vidange: "تغيير زيت السيارات", pneus: "إطارات سيارات", freins: "ورشة فرامل سيارات", concession: "وكالة سيارات", controle: "الفحص الفني للسيارات", lavage: "غسيل سيارات", depannage: "سطحة سحب سيارات" },
  en: { vidange: "cheap oil change garage", pneus: "cheap tyre fitting", freins: "brake pads garage", concession: "car dealership", controle: "vehicle inspection", lavage: "car wash", depannage: "breakdown recovery" },
};
const PAR_LANGUE: [keyof typeof MOTS, string][] = [
  ["fr", "FR BE LU CH MC MA DZ TN SN CI CM ML BF NE TG BJ GA CG CD GN MG HT"],
  ["es", "ES MX AR CL CO PE EC UY PY BO VE CR PA GT HN NI SV DO CU PR GQ"],
  ["de", "DE AT LI"],
  ["it", "IT SM"],
  ["pt", "PT BR AO MZ CV"],
  ["nl", "NL SR"],
  ["pl", "PL"],
  ["ro", "RO MD"],
  ["hr", "HR BA"],
  ["sl", "SI"],
  ["is", "IS"],
  ["tr", "TR"],
  ["ar", "SA AE QA KW BH OM JO LB IQ SY YE EG LY SD PS MR"],
];

export type Lieu = { ville: string } | { lat: number; lng: number } | null;

/** Lien de recherche Google Maps. Sans lieu, Google Maps cherche autour du téléphone. */
export function lienMaps(quoi: Recherche, pays: string, lieu: Lieu, marque = ""): string {
  const langue = PAR_LANGUE.find(([, liste]) => liste.split(" ").includes(pays))?.[0] ?? "en";
  const mots = [MOTS[langue][quoi], quoi === "concession" ? marque : ""].filter(Boolean).join(" ");
  if (lieu && "lat" in lieu) return `https://www.google.com/maps/search/${encodeURIComponent(mots)}/@${lieu.lat},${lieu.lng},13z`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([mots, lieu?.ville.trim()].filter(Boolean).join(" "))}`;
}
