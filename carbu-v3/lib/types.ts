export const CARBURANTS = ["Gazole", "SP95", "E10", "E85", "SP98", "GPLc"] as const;
export type Carburant = (typeof CARBURANTS)[number];

export interface Prix {
  valeur: number; // €/L
  maj: string | null;
}

export interface Station {
  id: string;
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
  plusProche: StationResultat | null; // référence du calcul d'économie
  stations: StationResultat[];
}

export interface ReponseFavoris {
  perime: boolean;
  stations: Station[];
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
  stations: StationTrajet[]; // du moins cher au plus cher
}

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
}
