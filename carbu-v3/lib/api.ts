// Petits outils communs aux routes API (serveur uniquement).
import { type Vehicule, VOITURE } from "@/lib/economie";
import { heureParis, type Position } from "@/lib/stations";
import type { Filtre } from "@/lib/recherche";
import { CODES, estCarte, estService } from "@/lib/services";
import { CARBURANTS, type Carburant } from "@/lib/types";

const AGE_MAX_JOURS = 5; // un prix plus ancien n'est plus montré
/** Premier jour accepté, heure de Paris. Le jour entier compte : un prix noté « il y a 5 jours » est encore montré. */
export const prixDepuis = () => heureParis(Date.now() - AGE_MAX_JOURS * 86_400_000).slice(0, 10);

export const INDISPONIBLE =
  "Les prix officiels sont momentanément indisponibles. Réessayez dans une minute.";

export function erreur(message: string, status: number) {
  return Response.json({ erreur: message }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Lit un nombre : undefined si absent, NaN si illisible. */
export function nombre(params: URLSearchParams, cle: string): number | undefined {
  const brut = params.get(cle)?.trim();
  return brut ? Number(brut.replace(",", ".")) : undefined;
}

export function lireCarburant(params: URLSearchParams): Carburant | undefined {
  const demande = (params.get("carburant") ?? "Gazole").toLowerCase();
  return CARBURANTS.find((c) => c.toLowerCase() === demande);
}

/** Critères cochés : service=lavage,douches&carte=dkv&ouvert=1. Une valeur inconnue est ignorée. */
export function lireFiltre(params: URLSearchParams): Filtre {
  const services = [...new Set((params.get("service") ?? "").split(",").filter(estService))].slice(0, CODES.length);
  const carte = params.get("carte");
  return { services, carte: estCarte(carte) ? carte : undefined, ouvert: params.get("ouvert") === "1", nonstop: params.get("nonstop") === "1" };
}

/** Lit "45.764,4.835" ; null si illisible. */
export function position(texte: string | null): Position | null {
  const m = /^(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(texte?.trim() ?? "");
  if (!m) return null;
  const p = { lat: Number(m[1]), lng: Number(m[2]) };
  return Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? p : null;
}

/** Litres d'un plein et consommation : plein=50&conso=6. Une valeur absente ou absurde devient celle d'une voiture moyenne. */
export function lireVehicule(params: URLSearchParams): Vehicule {
  const entre = (cle: string, min: number, max: number, defaut: number) => {
    const n = nombre(params, cle);
    return n !== undefined && n >= min && n <= max ? n : defaut;
  };
  return { reservoir: entre("plein", 1, 2000, VOITURE.reservoir), conso: entre("conso", 0.5, 100, VOITURE.conso) };
}
