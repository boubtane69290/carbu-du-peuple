"use client";
// Position, villes et appels réseau, communs aux deux recherches.

import { langueCourante, t } from "@/lib/langue";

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

const RUE = /\b(rue|avenue|av|boulevard|bd|place|chemin|impasse|all[ée]e|route|quai|cours|square|passage|lotissement|r[ée]sidence|zone|za|zi|lieu[- ]dit)\b/i;

/** « 12 rue de la Paix, Paris » : un numéro avec des mots, ou un nom de rue. */
export const estAdresse = (texte: string) => (/\d/.test(texte) && /\p{L}{3}/u.test(texte)) || RUE.test(texte) || texte.includes(",");

/** Adresses françaises : service public de géocodage (IGN, Base Adresse Nationale). */
export async function chercherAdresse(texte: string): Promise<Commune[]> {
  const rep = await fetch(`https://data.geopf.fr/geocodage/search?${new URLSearchParams({ q: texte.slice(0, 200), limit: "5" })}`);
  if (!rep.ok) throw new Error();
  const { features = [] } = (await rep.json()) as { features?: { properties: { label: string; score?: number }; geometry: { coordinates: [number, number] } }[] };
  return features
    .filter((f) => (f.properties.score ?? 1) > 0.4) // en dessous, le lieu n'a plus rien à voir
    .map((f, i) => ({ code: `a${i}${f.properties.label}`, nom: f.properties.label, centre: { coordinates: [arrondi(f.geometry.coordinates[0]), arrondi(f.geometry.coordinates[1])] as [number, number] } }));
}

/** En France : une adresse, une ville ou un code postal. */
export async function chercherEnFrance(texte: string): Promise<Commune[]> {
  if (/^\d{5}$/.test(texte)) return chercherVille(texte);
  if (estAdresse(texte)) {
    const a = await chercherAdresse(texte).catch(() => null);
    if (a?.length) return a;
    return /^\d/.test(texte) ? [] : chercherVille(texte);
  }
  const villes = await chercherVille(texte);
  return villes.length ? villes : chercherAdresse(texte).catch(() => []);
}

/** Villes et adresses hors de France. */
export async function chercherVilleAilleurs(pays: string, texte: string): Promise<Commune[]> {
  const { villes } = await lireReponse<{ villes: { nom: string; region?: string; lat: number; lng: number }[] }>(
    `/api/villes?${new URLSearchParams({ pays, q: texte, langue: langueCourante() })}`,
  );
  return villes.map((v, i) => ({ code: `${i}${v.nom}`, nom: v.nom, departement: v.region && v.region !== v.nom ? { nom: v.region } : undefined, centre: { coordinates: [v.lng, v.lat] } }));
}

/** `precise` : lecture fraîche par GPS, pour les dépôts. Sinon une position de moins de 2 minutes suffit. */
export function demanderPosition(sinon: string, precise = false): Promise<GeolocationPosition> {
  return new Promise((ok, ko) => {
    if (!("geolocation" in navigator)) return ko(new Error(t("Cet appareil ne donne pas sa position. {sinon}", { sinon })));
    navigator.geolocation.getCurrentPosition(
      ok,
      (e) =>
        ko(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? t("La localisation est refusée. Autorisez-la dans les réglages du téléphone. {sinon}", { sinon })
              : t("Position introuvable. Réessayez dehors. {sinon}", { sinon }),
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
    throw new Error(t("Pas de connexion internet. Vérifiez votre réseau, puis réessayez."));
  }
  const corps = await rep.json().catch(() => null);
  if (!rep.ok || !corps) throw new Error(t(corps?.erreur ?? "Le service ne répond pas. Réessayez dans une minute."));
  return corps;
}
