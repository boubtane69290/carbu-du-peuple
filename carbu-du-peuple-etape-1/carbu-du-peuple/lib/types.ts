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
