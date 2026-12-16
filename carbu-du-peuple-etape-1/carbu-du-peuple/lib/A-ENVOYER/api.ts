// Petits outils communs aux routes API (serveur uniquement).
import { CARBURANTS, type Carburant } from "@/lib/types";

export const AGE_MAX_JOURS = 30; // un prix plus ancien n'est plus crédible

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
