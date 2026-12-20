import type { MoyenneLocale } from "@/lib/etats-unis";
import type { Pays } from "@/lib/pays";
import type { Ouverture, Semaine } from "@/lib/horaires";
import type { Carte, Service } from "@/lib/services";

export const CARBURANTS = ["Gazole", "SP95", "E10", "E85", "SP98", "GPLc"] as const;
export type Carburant = (typeof CARBURANTS)[number];

export interface Prix {
  valeur: number; // €/L
  maj: string | null;
}

export interface Station {
  id: string;
  pays?: Pays; // absent pour la France
  poidsLourds?: boolean; // piste poids lourds déclarée (France seulement)
  services?: Service[]; // déclarés par la station (France seulement)
  cartes?: Carte[]; // moyens de paiement connus d'OpenStreetMap (France seulement)
  horaires?: Semaine; // absent si inconnu
  ouvert?: boolean; // donné tel quel par le pays (Allemagne, Autriche)
  /** Carburants en rupture déclarée depuis peu : date de début, heure de Paris puis ISO dans les réponses. */
  ruptures?: Partial<Record<Carburant, string>>;
  anciens?: Carburant[]; // favoris : carburants dont le prix a plus de 5 jours
  enseigne: string | null;
  lat: number;
  lng: number;
  cp: string;
  ville: string;
  adresse: string;
  autoroute: boolean;
  automate24h: boolean;
  prix: Partial<Record<Carburant, Prix>>;
}

export interface StationResultat extends Omit<Station, "prix"> {
  prix: number;
  maj: string | null; // ISO 8601
  ouverture?: Ouverture | null; // au moment de la réponse ; null si les horaires sont inconnus
  distanceKm: number; // à vol d'oiseau
}

export interface Centre {
  lat: number;
  lng: number;
  nom: string | null;
}

export interface ReponseStations {
  carburant: Carburant;
  centre: Centre;
  rayonKm: number;
  total: number;
  recupereLe: string;
  perime: boolean;
  manquants: Pays[]; // pays voisins dont les prix ne répondent pas
  plusProche: StationResultat | null; // référence du calcul d'économie
  moyenne: Moyenne | null;
  stations: StationResultat[];
  /** Stations proches où l'État signale une rupture de ce carburant. */
  ruptures: StationRupture[];
  /** Part des stations du département en rupture de ce carburant, en %. */
  penurie: Penurie | null;
}

/** Prix moyen au litre des stations trouvées, hors autoroute. */
export interface Moyenne {
  pays: Pays;
  prix: number;
  stations: number;
}

export type StationRupture = Pick<Station, "id" | "enseigne" | "adresse" | "cp" | "ville" | "lat" | "lng"> & { distanceKm: number; depuis: string | null };

export interface Penurie {
  departement: string;
  part: number;
  enRupture: number;
  total: number;
}

/** Prix d'un pays voisin. `type` : une station précise, une moyenne nationale ou un maximum légal. */
export interface Voisin {
  pays: string;
  type: "station" | "moyenne" | "maximum";
  prix: number; // €/L
  distanceKm: number; // à vol d'oiseau, jusqu'à la station ou au passage de frontière
  lat: number;
  lng: number;
  nom: string;
}

/** Écart moyen de chaque jour avec la semaine, en centimes, du lundi au dimanche. */
export interface MeilleurJour {
  jour: number | null; // 0 = lundi ; null si aucun jour ne se détache
  ecart: number; // centimes en dessous de la moyenne
}

/** Prix relevé un jour donné, AAAA-MM-JJ. */
export interface PointPrix {
  date: string;
  prix: number;
}

export interface ReponseFavoris {
  perime: boolean;
  stations: (Station & { ouverture?: Ouverture | null })[];
}

export interface StationTrajet extends StationResultat {
  // distanceKm est ici l'écart entre la station et la route
  kmTrajet: number; // km parcourus depuis le départ
}

export interface ReponseTrajet {
  carburant: Carburant;
  distanceKm: number;
  dureeMin: number;
  ecartKm: number;
  total: number;
  recupereLe: string;
  perime: boolean;
  manquants: Pays[];
  stations: StationTrajet[]; // du moins cher au plus cher
  sansPrix: Lieu[]; // stations connues, sans prix, dans les pays qui ne les publient pas
  moyenne: Moyenne | null;
  camion: boolean; // itinéraire calculé pour un poids lourd
  source: "IGN" | "TomTom";
}

/** Station ou borne connue par la carte, sans prix. */
export interface Lieu {
  id: string;
  type: "carburant" | "borne";
  nom: string | null;
  adresse: string;
  ville: string;
  lat: number;
  lng: number;
  distanceKm: number;
  kmTrajet?: number;
  poidsLourds?: boolean;
  ouvert24h?: boolean;
  puissance?: number;
  prises?: string[];
  tarif?: string; // tel que l'exploitant l'écrit, aux États-Unis
}

export interface ReponseLieux {
  source: "TomTom" | "OpenStreetMap" | "NREL";
  rayonKm: number;
  lieux: Lieu[];
  moyenne?: MoyenneLocale; // États-Unis : prix moyen de la ville, de l'État ou de la région
}

export interface Tendance {
  pays: string;
  devise: string;
  unite: "L" | "gal";
  /** Date du prix, AAAA-MM-JJ. */
  date: string | null;
  quotidien: boolean;
  maximum?: boolean; // prix maximum fixé par l'État, et non une moyenne
  fixe?: boolean; // prix fixé par l'État, relevé à la main ; `date` est celle de la décision
  verifie?: string; // date du dernier relevé
  gazole: { prix: number; variation: number | null } | null; // variation en % sur une semaine
  essence: { prix: number; variation: number | null } | null;
  perspective: { gazole: Sens; essence: Sens; date: string } | null;
  capacites: { trajetMonde: boolean; allemagne: boolean; prixStations: boolean };
}
export type Sens = "hausse" | "baisse" | "stable";

export interface Borne {
  id: string;
  nom: string;
  station: string;
  adresse: string;
  lat: number;
  lng: number;
  puissance: number; // kW, le maximum de la station
  prises: string[];
  nombre: number; // points de charge
  gratuit: boolean;
  carteBancaire: boolean;
  tarif: string | null;
  acces: string;
  horaires: string;
  distanceKm: number; // depuis le lieu cherché, ou écart avec la route
  kmTrajet?: number;
  direct: { libres: number; enPanne: number; connus: number; maj: string } | null;
}

export interface ReponseBornes {
  centre: Centre | null;
  rayonKm: number; // peut être plus petit que demandé quand il y a trop de bornes
  puissance: number;
  total: number;
  bornes: Borne[];
  trajet?: { distanceKm: number; dureeMin: number };
  lieux?: Lieu[]; // bornes hors de France, connues par la carte
}
