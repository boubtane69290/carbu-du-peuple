"use client";
// Langues de l'application. La clé de chaque texte est sa version française :
// un texte oublié s'affiche donc en français, jamais vide.
import { useEffect, useState } from "react";
import { useStocke } from "@/lib/stockage";

export const LANGUES = [
  { id: "fr", nom: "Français", locale: "fr-FR" },
  { id: "es", nom: "Español", locale: "es-ES" },
  { id: "de", nom: "Deutsch", locale: "de-DE" },
  { id: "en", nom: "English", locale: "en-GB" },
  { id: "ar", nom: "العربية", locale: "ar-u-nu-latn" },
] as const;
export type Langue = (typeof LANGUES)[number]["id"];

type Textes = Record<string, string>;
// Chaque langue n'est téléchargée que si elle est choisie.
const CHARGER: Record<Exclude<Langue, "fr">, () => Promise<{ default: Textes }>> = {
  es: () => import("@/lib/textes/es"),
  de: () => import("@/lib/textes/de"),
  en: () => import("@/lib/textes/en"),
  ar: () => import("@/lib/textes/ar"),
};

let courante: Langue = "fr";
let textes: Textes = {};

export const langueCourante = () => courante;
export const locale = () => LANGUES.find((l) => l.id === courante)!.locale;

/** Traduit un texte français ; {nom} est remplacé par la valeur donnée. */
export function t(fr: string, valeurs: Record<string, string | number> = {}): string {
  // En français, « : ; ? ! » ne doivent pas passer seuls à la ligne.
  return (textes[fr] ?? fr.replace(/ ([:;?!»])/g, "\u00a0$1").replace("« ", "«\u00a0")).replace(/\{(\w+)\}/g, (m, cle: string) => String(valeurs[cle] ?? m));
}

function appliquer(l: Langue, d: Textes) {
  courante = l;
  textes = d;
  document.documentElement.lang = l;
  document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
}

/** Pour les pages qui n'existent qu'en français. */
export const enFrancais = () => appliquer("fr", {});

function langueDuTelephone(): Langue {
  for (const l of navigator.languages ?? [navigator.language]) {
    const id = l.slice(0, 2).toLowerCase();
    if (LANGUES.some((x) => x.id === id)) return id as Langue;
  }
  return "en";
}

/** À appeler une fois en haut de l'écran : tout ce qui est dessous est redessiné quand la langue change. */
export function useLangue(): [Langue, (l: Langue) => void] {
  const [choix, setChoix] = useStocke<string>("langue", "");
  const [, redessiner] = useState(0);
  useEffect(() => {
    let actif = true;
    const l = (choix || langueDuTelephone()) as Langue;
    (l === "fr" ? Promise.resolve({ default: {} }) : CHARGER[l]())
      .then((m) => {
        if (!actif) return;
        appliquer(l, m.default);
        redessiner((n) => n + 1);
      })
      .catch(() => {}); // hors réseau : on reste dans la langue affichée
    return () => {
      actif = false;
    };
  }, [choix]);
  return [courante, setChoix];
}
