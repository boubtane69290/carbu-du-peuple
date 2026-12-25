"use client";
// Langues de l'application. La clé de chaque texte est sa version française :
// un texte oublié s'affiche donc en français, jamais vide.
import { useEffect, useState } from "react";
import { localeIslandaise, preparerIslandais } from "@/lib/islandais";
import { useStocke } from "@/lib/stockage";

export const LANGUES = [
  { id: "fr", nom: "Français", locale: "fr-FR" },
  { id: "es", nom: "Español", locale: "es-ES" },
  { id: "de", nom: "Deutsch", locale: "de-DE" },
  { id: "en", nom: "English", locale: "en-GB" },
  { id: "it", nom: "Italiano", locale: "it-IT" },
  { id: "pt", nom: "Português", locale: "pt-PT" },
  { id: "nl", nom: "Nederlands", locale: "nl-NL" },
  { id: "pl", nom: "Polski", locale: "pl-PL" },
  { id: "ro", nom: "Română", locale: "ro-RO" },
  { id: "hr", nom: "Hrvatski", locale: "hr-HR" },
  { id: "sl", nom: "Slovenščina", locale: "sl-SI" },
  { id: "is", nom: "Íslenska", locale: "is-IS" },
  { id: "tr", nom: "Türkçe", locale: "tr-TR" },
  { id: "ar", nom: "العربية", locale: "ar-u-nu-latn" },
  { id: "uk", nom: "Українська", locale: "uk-UA" },
  { id: "ru", nom: "Русский", locale: "ru-RU" },
  { id: "zh", nom: "中文", locale: "zh-CN" },
  { id: "sq", nom: "Shqip", locale: "sq-AL" },
  { id: "bg", nom: "Български", locale: "bg-BG" },
  { id: "vi", nom: "Tiếng Việt", locale: "vi-VN" },
  { id: "hi", nom: "हिन्दी", locale: "hi-IN" },
  { id: "el", nom: "Ελληνικά", locale: "el-GR" },
  { id: "cs", nom: "Čeština", locale: "cs-CZ" },
  { id: "hu", nom: "Magyar", locale: "hu-HU" },
  { id: "sv", nom: "Svenska", locale: "sv-SE" },
  { id: "sk", nom: "Slovenčina", locale: "sk-SK" },
  { id: "da", nom: "Dansk", locale: "da-DK" },
  { id: "fi", nom: "Suomi", locale: "fi-FI" },
  { id: "nb", nom: "Norsk", locale: "nb-NO" },
  { id: "lt", nom: "Lietuvių", locale: "lt-LT" },
  { id: "lv", nom: "Latviešu", locale: "lv-LV" },
  { id: "et", nom: "Eesti", locale: "et-EE" },
] as const;
export type Langue = (typeof LANGUES)[number]["id"];

type Textes = Record<string, string>;
// Chaque langue n'est téléchargée que si elle est choisie.
const CHARGER: Record<Exclude<Langue, "fr">, () => Promise<{ default: Textes }>> = {
  es: () => import("@/lib/textes/es"),
  de: () => import("@/lib/textes/de"),
  en: () => import("@/lib/textes/en"),
  it: () => import("@/lib/textes/it"),
  pt: () => import("@/lib/textes/pt"),
  nl: () => import("@/lib/textes/nl"),
  pl: () => import("@/lib/textes/pl"),
  ro: () => import("@/lib/textes/ro"),
  hr: () => import("@/lib/textes/hr"),
  sl: () => import("@/lib/textes/sl"),
  is: async () => ({ default: { ...(await import("@/lib/textes/noms-is")).default, ...(await import("@/lib/textes/is")).default } }),
  tr: () => import("@/lib/textes/tr"),
  ar: () => import("@/lib/textes/ar"),
  et: () => import("@/lib/textes/et"),
  lv: () => import("@/lib/textes/lv"),
  lt: () => import("@/lib/textes/lt"),
  nb: () => import("@/lib/textes/nb"),
  fi: () => import("@/lib/textes/fi"),
  da: () => import("@/lib/textes/da"),
  sk: () => import("@/lib/textes/sk"),
  sv: () => import("@/lib/textes/sv"),
  hu: () => import("@/lib/textes/hu"),
  cs: () => import("@/lib/textes/cs"),
  el: () => import("@/lib/textes/el"),
  hi: () => import("@/lib/textes/hi"),
  vi: () => import("@/lib/textes/vi"),
  bg: () => import("@/lib/textes/bg"),
  sq: () => import("@/lib/textes/sq"),
  zh: () => import("@/lib/textes/zh"),
  ru: () => import("@/lib/textes/ru"),
  uk: () => import("@/lib/textes/uk"),
};

// Phrases de la base (supabase/base-de-donnees.sql) et de la lecture des relevés qui contiennent des valeurs.
const MODELES = [
  "Ce kilométrage semble trop élevé. Dernier relevé : {a} km.",
  "Ce véhicule est déjà réservé pour {a} sur cette période.",
  "Ce véhicule est réservé pour quelqu'un d'autre jusqu'au {a} à {b}.",
  "Le kilométrage ne peut pas être inférieur au dernier relevé ({a} km).",
  "Vous êtes à {a} du dépôt « {b} ». Rapprochez-vous, ou demandez la clôture à votre responsable.",
  "Kilométrage inférieur au précédent ({a} km)",
  "Kilométrage incohérent : {a} km depuis le plein précédent",
  "Plein hors des pays autorisés ({a})",
  "Plus d'énergie que la batterie ({a} kWh)",
  "Plus de litres que le réservoir ({a} L)",
  "Consommation élevée : {a} {b}/100 km au lieu de {c}",
  "Ce PDF a {a} pages. Le maximum est de {b} : envoyez un mois à la fois.",
  "Ce PDF est un scan de {a} pages. Le maximum est de {b}. Demandez plutôt le fichier d'origine à votre fournisseur.",
  "Choisissez {a} fichiers au maximum.",
  "{a} au lieu de {b}",
  "Ce véhicule est déjà prévu sur le contrat n° {a} (du {b} au {c}).",
  "Ce contrat commence le {a}.",
  "Ce véhicule est pris par {a}. Il doit d'abord être déposé.",
  "Le kilométrage ne peut pas être inférieur au départ ({a} km).",
  "Ce kilométrage semble trop élevé. Départ : {a} km.",
  "La somme gardée doit être entre 0 et la caution ({a}).",
];

let courante: Langue = "fr";
let textes: Textes = {};

export const langueCourante = () => courante;
export const locale = (): string => (courante === "is" ? localeIslandaise() : LANGUES.find((l) => l.id === courante)!.locale);
/** Nom d'un pays ou d'une monnaie dans la langue affichée. */
export const nomIntl = (type: "region" | "currency", code: string) => textes[`${type} ${code}`] ?? new Intl.DisplayNames([locale()], { type }).of(code) ?? code;

/** Traduit un texte français ; {nom} est remplacé par la valeur donnée. */
export function t(fr: string, valeurs: Record<string, string | number> = {}): string {
  // En français, « : ; ? ! » ne doivent pas passer seuls à la ligne.
  return (textes[fr] ?? fr.replace(/ ([:;?!»])/g, "\u00a0$1").replace("« ", "«\u00a0")).replace(/\{(\w+)\}/g, (m, cle: string) => (cle in valeurs ? String(valeurs[cle] ?? "") : m));
}

/** Les tables d'intitulés (types, rôles…) sont traduites au moment où on les lit. */
export function traduits<O extends object>(table: O): O {
  return new Proxy(table, {
    get(o, cle, recepteur) {
      const v = Reflect.get(o, cle, recepteur);
      return typeof v === "string" ? t(v) : typeof v === "object" && v !== null ? traduits(v) : v;
    },
  });
}

/** Phrase envoyée par la base, parfois avec des valeurs : « Dernier relevé : 12 000 km. » retrouve « Dernier relevé : {a} km. ». */
export function serveur(phrase: string | null | undefined): string {
  if (!phrase) return "";
  if (textes[phrase] || courante === "fr") return t(phrase);
  for (const cle of MODELES) {
    const noms = [...cle.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const r = new RegExp(`^${cle.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, "(.+?)")}$`).exec(phrase);
    if (r) return t(cle, Object.fromEntries(noms.map((n, i) => [n, textes[r[i + 1]] ?? r[i + 1]])));
  }
  return phrase;
}

function appliquer(l: Langue, d: Textes) {
  if (l === "is") preparerIslandais(() => courante === "is");
  // Deux écrans peuvent charger la même langue, l'un avec plus de textes : rien ne se perd.
  textes = courante === l ? { ...textes, ...d } : d;
  courante = l;
  document.documentElement.lang = l;
  document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
}

function langueDuTelephone(): Langue {
  // Les robots des moteurs de recherche s'annoncent en anglais : ils gardent la page française, celle qui est indexée.
  if (/bot|crawl|spider|slurp|inspection/i.test(navigator.userAgent)) return "fr";
  for (const l of navigator.languages ?? [navigator.language]) {
    const id = l.slice(0, 2).toLowerCase();
    if (LANGUES.some((x) => x.id === id)) return id as Langue;
  }
  return "en";
}

/** À appeler une fois en haut de l'écran : tout ce qui est dessous est redessiné quand la langue change. */
/** `plus` : textes supplémentaires, par exemple ceux de l'Espace Pro. */
export function useLangue(plus?: typeof CHARGER): [Langue, (l: Langue) => void] {
  const [choix, setChoix] = useStocke<string>("langue", "");
  const [, redessiner] = useState(0);
  useEffect(() => {
    let actif = true;
    const l = (choix || langueDuTelephone()) as Langue;
    (l === "fr" ? Promise.resolve([]) : Promise.all([CHARGER[l](), ...(plus ? [plus[l]()] : [])]))
      .then((m) => {
        if (!actif) return;
        appliquer(l, Object.assign({}, ...m.map((x) => x.default)));
        redessiner((n) => n + 1);
      })
      .catch(() => {}); // hors réseau : on reste dans la langue affichée
    return () => {
      actif = false;
    };
  }, [choix, plus]);
  return [courante, setChoix];
}

/** Une durée en minutes, écrite dans la langue choisie : « 1 h 30 min », « 1 hr 30 min », « 1 घं॰ 30 मि॰ »… */
export function duree(minutes: number): string {
  const f = (n: number, unit: "hour" | "minute") => new Intl.NumberFormat(locale(), { style: "unit", unit, unitDisplay: "short" }).format(n);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? f(h, "hour") + (m ? " " + f(m, "minute") : "") : f(m, "minute");
}
