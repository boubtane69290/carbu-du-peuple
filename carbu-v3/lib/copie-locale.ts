"use client";
// Sans réseau, l'équipe voit encore ses chantiers, tâches, clients : la dernière copie reçue reste sur ce téléphone.
// Une seule copie (le dernier espace ouvert), effacée à la déconnexion.
import type { Tableau } from "@/lib/pro";

const CLE = "fullx-tableau";

export function garderTableau(espace: string, t: Tableau) {
  try {
    localStorage.setItem(CLE, JSON.stringify({ espace, le: new Date().toISOString(), t }));
  } catch {
    // Pas assez de place : on garde l'ancienne copie plutôt que rien.
  }
}

export function lireTableau(espace: string): { le: string; t: Tableau } | null {
  try {
    const x = JSON.parse(localStorage.getItem(CLE) ?? "null") as { espace: string; le: string; t: Tableau } | null;
    return x && x.espace === espace ? { le: x.le, t: x.t } : null;
  } catch {
    return null;
  }
}

export const dernierEspace = (): string => {
  try {
    return (JSON.parse(localStorage.getItem(CLE) ?? "null") as { espace?: string } | null)?.espace ?? "";
  } catch {
    return "";
  }
};

export function effacerTableau() {
  try { localStorage.removeItem(CLE); } catch {}
}
