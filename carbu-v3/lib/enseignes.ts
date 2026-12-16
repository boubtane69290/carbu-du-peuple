// Noms d'enseignes : le flux officiel des prix ne les contient pas.
// Source : « Référentiel des noms et enseignes de stations-service », Chiffrex,
// d'après OpenStreetMap, licence ODbL 1.0 (la mention est affichée dans l'application).
// Serveur uniquement. Une panne de cette source ne bloque jamais les prix.

const URLS = [
  "https://www.data.gouv.fr/api/1/datasets/r/0207ded0-2d19-47af-b1a6-62915ec1b721",
  "https://tabular-api.data.gouv.fr/api/resources/0207ded0-2d19-47af-b1a6-62915ec1b721/data/csv/",
];
const DUREE_MS = 24 * 60 * 60 * 1000; // le fichier change une fois par semaine
const PAUSE_ECHEC_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 8000;
const MIN_LIGNES = 1000;

/** Identifiant comparable d'un fichier à l'autre : "01000001" et "1000001" sont la même station. */
export const cleStation = (id: string) => id.trim().replace(/^0+/, "");

/** Lecture CSV complète : guillemets, séparateur , ou ; et retours à la ligne dans un champ. */
export function lireCsv(texte: string): string[][] {
  const t = texte.replace(/^﻿/, "");
  const entete = t.slice(0, (t.indexOf("\n") + 1 || t.length + 1) - 1);
  const sep = entete.split(";").length > entete.split(",").length ? ";" : ",";
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guillemets) {
      if (c !== '"') champ += c;
      else if (t[i + 1] === '"') {
        champ += '"';
        i++;
      } else guillemets = false;
    } else if (c === '"') guillemets = true;
    else if (c === sep) {
      ligne.push(champ);
      champ = "";
    } else if (c === "\n") {
      ligne.push(champ.replace(/\r$/, ""));
      lignes.push(ligne);
      ligne = [];
      champ = "";
    } else champ += c;
  }
  if (champ || ligne.length) lignes.push([...ligne, champ]);
  return lignes;
}

export function parserEnseignes(csv: string): Map<string, string> {
  const [entete = [], ...lignes] = lireCsv(csv);
  const id = entete.indexOf("id_station_officiel");
  const nom = entete.indexOf("nom_normalise");
  if (id < 0 || nom < 0) throw new Error("Enseignes : colonnes introuvables");
  const noms = new Map<string, string>();
  for (const l of lignes) {
    const valeur = (l[nom] ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (l[id] && valeur && !/^(inconnue?|non renseignée?|null|nan|n\/a|-)$/i.test(valeur)) {
      noms.set(cleStation(l[id]), valeur);
    }
  }
  return noms;
}

async function telecharger(): Promise<Map<string, string>> {
  let derniere: unknown;
  for (const url of URLS) {
    try {
      const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!rep.ok) throw new Error(`Enseignes : HTTP ${rep.status}`);
      const noms = parserEnseignes(await rep.text());
      if (noms.size < MIN_LIGNES) throw new Error(`Enseignes : ${noms.size} lignes seulement`);
      return noms;
    } catch (e) {
      derniere = e;
    }
  }
  throw derniere;
}

interface Etat {
  noms: Map<string, string>;
  prochainEssai: number;
  enCours: Promise<void> | null;
}
const g = globalThis as typeof globalThis & { __cacheEnseignes?: Etat };
const etat = (g.__cacheEnseignes ??= { noms: new Map(), prochainEssai: 0, enCours: null });

/** Ne rejette jamais : sans enseignes, l'application affiche l'adresse seule. */
export async function getEnseignes(): Promise<Map<string, string>> {
  if (Date.now() >= etat.prochainEssai) {
    etat.enCours ??= telecharger()
      .then((noms) => {
        etat.noms = noms;
        etat.prochainEssai = Date.now() + DUREE_MS;
      })
      .catch((e) => {
        etat.prochainEssai = Date.now() + PAUSE_ECHEC_MS;
        console.error("[enseignes]", e);
      })
      .finally(() => {
        etat.enCours = null;
      });
    // On n'attend que la première fois ; ensuite la mise à jour se fait en arrière-plan.
    if (etat.noms.size === 0) await etat.enCours;
  }
  return etat.noms;
}
