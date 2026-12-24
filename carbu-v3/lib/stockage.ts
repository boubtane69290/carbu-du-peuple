"use client";
// Petites données gardées uniquement sur l'appareil (localStorage).
import { useCallback, useSyncExternalStore } from "react";

const PREFIXE = "pf:";
const memoire = new Map<string, { brut: string | null; valeur: unknown }>();
const abonnes = new Set<() => void>();

function lireBrut(cle: string): string | null {
  try {
    return localStorage.getItem(PREFIXE + cle);
  } catch {
    return memoire.get(cle)?.brut ?? null;
  }
}

/** Vrai si rien n'est enregistré sous ce nom. À l'ouverture, `useStocke` donne d'abord la valeur par défaut :
 *  avant d'enregistrer une valeur devinée, il faut regarder ce qui est vraiment gardé. */
export function jamaisChoisi(cle: string): boolean {
  const brut = lireBrut(cle);
  return brut === null || brut === '""';
}

function lire<T>(cle: string, defaut: T): T {
  const brut = lireBrut(cle);
  const connu = memoire.get(cle);
  if (connu && connu.brut === brut) return connu.valeur as T;
  let valeur = defaut;
  if (brut !== null) {
    try {
      valeur = JSON.parse(brut) as T;
    } catch {
      // donnée illisible : on repart de la valeur par défaut
    }
  }
  memoire.set(cle, { brut, valeur });
  return valeur;
}

function abonner(f: () => void) {
  abonnes.add(f);
  window.addEventListener("storage", f);
  return () => {
    abonnes.delete(f);
    window.removeEventListener("storage", f);
  };
}

function prevenir() {
  abonnes.forEach((f) => f());
}

/** Comme useState, mais conservé d'une visite à l'autre. `defaut` doit être une constante. */
export function useStocke<T>(cle: string, defaut: T): [T, (v: T) => void] {
  const valeur = useSyncExternalStore(
    abonner,
    () => lire(cle, defaut),
    () => defaut,
  );
  const ecrire = useCallback(
    (v: T) => {
      const brut = JSON.stringify(v);
      memoire.set(cle, { brut, valeur: v });
      try {
        localStorage.setItem(PREFIXE + cle, brut);
      } catch {
        // stockage refusé (navigation privée) : la valeur vit le temps de la visite
      }
      prevenir();
      if (envoyeur && PARTAGES.test(cle)) envoyeur(cle, v);
    },
    [cle],
  );
  return [valeur, ecrire];
}

/* Paquet 50 : les réglages de l'Espace Pro suivent le compte, d'un téléphone à l'autre. */
const PARTAGES = /^pro-(choix-[a-z0-9-]+|avant-de-partir|zones-deplacement|majoration-urgence|reponses-clients|taux-charges|payees|relances|phrases)$/;
let envoyeur: ((cle: string, valeur: unknown) => void) | null = null;

/** Branche l'envoi au compte, et met sur ce téléphone les réglages venus du compte. Ce qui n'est que sur ce téléphone part au compte. */
export function brancherReglages(duCompte: Record<string, unknown> | undefined, envoyer: (cle: string, valeur: unknown) => void) {
  envoyeur = envoyer;
  const compte = duCompte ?? {};
  let change = false;
  for (const [cle, valeur] of Object.entries(compte)) {
    if (!PARTAGES.test(cle)) continue;
    const brut = JSON.stringify(valeur);
    if (lireBrut(cle) === brut) continue;
    memoire.set(cle, { brut, valeur });
    try { localStorage.setItem(PREFIXE + cle, brut); } catch {}
    change = true;
  }
  try {
    for (const k of Object.keys(localStorage)) {
      const cle = k.slice(PREFIXE.length);
      if (k.startsWith(PREFIXE) && PARTAGES.test(cle) && !(cle in compte)) {
        try { envoyer(cle, JSON.parse(localStorage.getItem(k) ?? "null")); } catch {}
      }
    }
  } catch {}
  if (change) prevenir();
}

export function debrancherReglages() { envoyeur = null; }

export function toutEffacer() {
  memoire.clear();
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIXE))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // rien à effacer
  }
  prevenir();
}

// Les données que l'on peut emporter sur un autre appareil. La session de l'Espace Pro n'en fait jamais partie.
type Forme = Record<string, "string" | "number">;
const objet = (v: unknown, f: Forme) => typeof v === "object" && v !== null && Object.entries(f).every(([k, type]) => typeof (v as Record<string, unknown>)[k] === type);
const liste = (f: Forme) => (v: unknown) => Array.isArray(v) && v.every((x) => objet(x, f));
const EMPORTABLES: Record<string, (v: unknown) => boolean> = {
  favoris: (v) => Array.isArray(v) && v.every((x) => typeof x === "string"),
  pleins: liste({ id: "number", date: "string", litres: "number", prix: "number", lieu: "string" }),
  depenses: liste({ id: "number", date: "string", type: "string", montant: "number", devise: "string" }),
  rappels: liste({ id: "number", nom: "string" }),
  prets: liste({ id: "number", nom: "string", debut: "string", fin: "string" }),
  fidelite: liste({ id: "number", nom: "string", numero: "string" }),
  auto: (v) => v === null || objet(v, { carrosserie: "string", moteur: "string", age: "string" }),
  entretien: (v) => {
    const postes = (v as { postes?: unknown } | null)?.postes;
    return typeof postes === "object" && postes !== null && Object.values(postes).every((x) => typeof x === "object" && x !== null);
  },
  "conso-kwh": (v) => typeof v === "number", marque: (v) => typeof v === "string", modele: (v) => typeof v === "string",
  hs: (v) => v === null || objet(v, { quand: "string", note: "string" }),
  garee: (v) => v === null || objet(v, { lat: "number", lng: "number", precision: "number", quand: "string", note: "string" }),
  vehicule: (v) => objet(v, { reservoir: "number", conso: "number" }),
  fiche: (v) => typeof v === "object" && v !== null && Object.values(v).every((x) => typeof x === "string"),
  forfait: (v) => v === null || objet(v, { debut: "string", mois: "number", depart: "number", inclus: "number" }),
  budget: (v) => typeof v === "number", carburant: (v) => typeof v === "string", rayon: (v) => typeof v === "number",
  langue: (v) => typeof v === "string", pays: (v) => typeof v === "string", "poids-lourd": (v) => typeof v === "boolean", calcul: (v) => typeof v === "boolean", energies: (v) => Array.isArray(v) && v.length < 3 && v.every((x) => typeof x === "string"), profil: (v) => v === "pro" || v === "particulier", electrique: (v) => typeof v === "boolean",
};

/** Prévient à chaque changement ; renvoie de quoi arrêter. */
export const surChangement = abonner;

/** Réglages simples : ils ne comptent pas comme des données personnelles à protéger. */
const REGLAGES = ["langue", "pays", "carburant", "rayon", "poids-lourd", "calcul", "electrique", "profil", "energies", "vehicule", "conso-kwh"];
/** true sur un téléphone où la personne n'a encore rien noté. */
export const estVierge = () => Object.keys(EMPORTABLES).every((cle) => REGLAGES.includes(cle) || [null, "null", "[]", "{}", '""'].includes(lireBrut(cle)));

/** `sans` : données à laisser sur l'appareil. */
export function exporterDonnees(sans: string[] = []): string {
  const donnees: Record<string, unknown> = {};
  for (const cle of Object.keys(EMPORTABLES)) {
    if (sans.includes(cle)) continue;
    const brut = lireBrut(cle);
    if (brut !== null) donnees[cle] = JSON.parse(brut);
  }
  return JSON.stringify({ sauvegarde: 1, donnees }, null, 1);
}

/** Remplace les données par celles du fichier. Renvoie false, sans rien changer, si le fichier n'est pas valable. */
export function importerDonnees(texte: string): boolean {
  let donnees: Record<string, unknown>;
  try {
    const lu = JSON.parse(texte);
    if (lu?.sauvegarde !== 1 || typeof lu.donnees !== "object" || lu.donnees === null) return false;
    donnees = lu.donnees;
  } catch {
    return false;
  }
  const bonnes = Object.entries(EMPORTABLES).filter(([cle]) => cle in donnees);
  if (bonnes.length === 0 || bonnes.some(([cle, valide]) => !valide(donnees[cle]))) return false;
  for (const [cle] of bonnes) {
    const brut = JSON.stringify(donnees[cle]);
    memoire.set(cle, { brut, valeur: donnees[cle] });
    try {
      localStorage.setItem(PREFIXE + cle, brut);
    } catch {
      // stockage refusé : les données vivent le temps de la visite
    }
  }
  prevenir();
  return true;
}
