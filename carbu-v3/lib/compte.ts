"use client";
// Compte d'un particulier : ses données suivent son adresse email. Rien ne part sans qu'il l'ait demandé.
// Les papiers du coffre-fort et la place de parking restent toujours sur le téléphone.
import { useSyncExternalStore } from "react";
import { base, emailConnecte, ErreurPro, estConnecte } from "@/lib/pro";
import { estVierge, exporterDonnees, importerDonnees, surChangement } from "@/lib/stockage";

interface Lien {
  email: string;
  version: number; // dernière version du compte vue sur ce téléphone
  empreinte: string; // des données au dernier échange
  quand: string;
}
export interface EtatCompte {
  phase: "coupe" | "attente" | "ok" | "conflit" | "erreur";
  quand?: string;
  erreur?: string;
}
const CLE = "pf:compte";
const ATTENDU = "pf:compte-attendu";
let etat: EtatCompte = { phase: "coupe" };
const abonnes = new Set<() => void>();
const dire = (e: EtatCompte) => {
  etat = e;
  abonnes.forEach((f) => f());
};
const COUPE: EtatCompte = { phase: "coupe" };
export const useCompte = () =>
  useSyncExternalStore(
    (f) => (abonnes.add(f), () => abonnes.delete(f)),
    () => etat,
    () => COUPE,
  );

function lireLien(): Lien | null {
  try {
    const l = JSON.parse(localStorage.getItem(CLE) ?? "null") as Lien | null;
    return l && estConnecte() && l.email === emailConnecte() ? l : null;
  } catch {
    return null;
  }
}
const garderLien = (l: Lien | null) => {
  try {
    if (l) localStorage.setItem(CLE, JSON.stringify(l));
    else localStorage.removeItem(CLE);
  } catch {
    // navigation privée : rien n'est gardé
  }
};
export const compteActif = () => lireLien() !== null;

/** La personne part lire son email : le lien la ramènera ici, et pas dans l'Espace Pro. */
export const attendreLien = (oui: boolean) => {
  try {
    if (oui) localStorage.setItem(ATTENDU, "1");
    else localStorage.removeItem(ATTENDU);
  } catch {
    // sans stockage, la personne revient elle-même
  }
};
export const lienAttendu = () => {
  try {
    return localStorage.getItem(ATTENDU) !== null;
  } catch {
    return false;
  }
};

function empreinte(s: string) {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = (Math.imul(a, 33) ^ c) >>> 0;
    b = (Math.imul(b, 31) + c) >>> 0;
  }
  return `${s.length}.${a}.${b}`;
}
const SANS = ["garee"]; // la position exacte de la voiture ne quitte pas le téléphone
const locales = () => exporterDonnees(SANS);

type Distant = { version: number; maj: string; donnees: string | null } | null;

function noter(version: number, donnees: string) {
  const quand = new Date().toISOString();
  garderLien({ email: emailConnecte(), version, empreinte: empreinte(donnees), quand });
  dire({ phase: "ok", quand });
}

async function pousser(version: number) {
  const d = locales();
  const n = await base<number | null>("perso_ecrire", { p_donnees: d, p_version: version });
  if (n === null) return dire({ phase: "conflit" });
  noter(n, d);
}

function reprendre(d: NonNullable<Distant>) {
  if (!importerDonnees(d.donnees!)) throw new ErreurPro("Vos données n'ont pas pu être lues. Réessayez.");
  noter(d.version, locales());
}

let enCours: Promise<void> | null = null;

/** Compare le téléphone et le compte. `garder` répond à un conflit : les données du téléphone, ou celles du compte. */
export function synchroniser(garder?: "telephone" | "compte"): Promise<void> {
  enCours ??= (async () => {
    if (!estConnecte()) return dire({ phase: "coupe" });
    if (etat.phase === "conflit" && !garder) return;
    const lien = lireLien();
    dire({ phase: "attente", quand: lien?.quand });
    try {
      const distant = await base<Distant>("perso_lire", { p_version: garder === "compte" ? null : (lien?.version ?? null) });
      const change = !lien || empreinte(locales()) !== lien.empreinte;
      if (!distant) await pousser(0);
      else if (garder === "telephone") await pousser(distant.version);
      else if (garder === "compte") reprendre(distant);
      else if (lien && distant.version === lien.version) {
        if (change) await pousser(distant.version);
        else noter(distant.version, locales());
      } else if (estVierge() || (lien && !change)) reprendre(distant);
      else if (distant.donnees === locales()) noter(distant.version, locales());
      else dire({ phase: "conflit" });
    } catch (e) {
      dire(e instanceof ErreurPro && e.deconnecte ? { phase: "coupe" } : { phase: "erreur", erreur: e instanceof Error ? e.message : "", quand: lien?.quand });
    }
  })().finally(() => {
    enCours = null;
  });
  return enCours;
}

let minuterie: ReturnType<typeof setTimeout> | undefined;
/** Suit les changements tant que l'écran est ouvert. Ne fait rien pour qui n'a pas activé la sauvegarde. */
export function suivre(): () => void {
  if (compteActif()) synchroniser();
  const bientot = () => {
    if (!compteActif()) return;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      const l = lireLien();
      if (l && empreinte(locales()) !== l.empreinte) synchroniser();
    }, 3000);
  };
  const visible = () => {
    if (compteActif()) synchroniser();
  };
  const fin = surChangement(bientot);
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("online", visible);
  return () => {
    fin();
    clearTimeout(minuterie);
    document.removeEventListener("visibilitychange", visible);
    window.removeEventListener("online", visible);
  };
}

/** Arrête la sauvegarde sur ce téléphone. Les données restent sur le téléphone et dans le compte. */
export function oublierCompte() {
  clearTimeout(minuterie);
  garderLien(null);
  dire({ phase: "coupe" });
}

/** Efface la copie gardée dans le compte, sans toucher au téléphone. */
export async function effacerCopie() {
  await base("perso_effacer");
  oublierCompte();
}
