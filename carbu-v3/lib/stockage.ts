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
    },
    [cle],
  );
  return [valeur, ecrire];
}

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
