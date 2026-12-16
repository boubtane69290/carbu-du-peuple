"use client";
// Position, villes et appels réseau, communs aux deux recherches.

export interface Commune {
  code: string;
  nom: string;
  departement?: { nom: string };
  centre?: { coordinates: [number, number] }; // [lng, lat]
}

/** Arrondit une coordonnée à 100 m environ avant qu'elle quitte le téléphone. */
export const arrondi = (x: number) => Math.round(x * 1000) / 1000;

/** Communes par nom ou code postal, les plus peuplées d'abord. */
export async function chercherVille(texte: string): Promise<Commune[]> {
  const q = new URLSearchParams({ fields: "nom,code,centre,departement", boost: "population", limit: "6" });
  if (/^\d{5}$/.test(texte)) q.set("codePostal", texte);
  else q.set("nom", texte);
  const rep = await fetch(`https://geo.api.gouv.fr/communes?${q}`);
  if (!rep.ok) throw new Error();
  return ((await rep.json()) as Commune[]).filter((c) => c.centre);
}

/** `precise` : lecture fraîche par GPS, pour les dépôts. Sinon une position de moins de 2 minutes suffit. */
export function demanderPosition(sinon: string, precise = false): Promise<GeolocationPosition> {
  return new Promise((ok, ko) => {
    if (!("geolocation" in navigator)) return ko(new Error(`Cet appareil ne donne pas sa position : ${sinon}.`));
    navigator.geolocation.getCurrentPosition(
      ok,
      (e) =>
        ko(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? `La localisation est refusée. Autorisez-la dans les réglages du téléphone, ou ${sinon}.`
              : `Position introuvable. Réessayez dehors, ou ${sinon}.`,
          ),
        ),
      { enableHighAccuracy: precise, timeout: precise ? 20_000 : 12_000, maximumAge: precise ? 0 : 120_000 },
    );
  });
}

export async function lireReponse<T>(url: string): Promise<T> {
  let rep: Response;
  try {
    rep = await fetch(url);
  } catch {
    throw new Error("Pas de connexion internet. Vérifiez votre réseau, puis réessayez.");
  }
  const corps = await rep.json().catch(() => null);
  if (!rep.ok || !corps) throw new Error(corps?.erreur ?? "Le service ne répond pas. Réessayez dans une minute.");
  return corps;
}
