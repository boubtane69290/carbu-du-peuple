// Textes des pages légales et des pages par ville, téléchargés seulement sur ces pages.
export const TEXTES_PAGES = {
  es: () => import("@/lib/textes/pages/es"),
  de: () => import("@/lib/textes/pages/de"),
  en: () => import("@/lib/textes/pages/en"),
  it: () => import("@/lib/textes/pages/it"),
  pt: () => import("@/lib/textes/pages/pt"),
  nl: () => import("@/lib/textes/pages/nl"),
  pl: () => import("@/lib/textes/pages/pl"),
  ro: () => import("@/lib/textes/pages/ro"),
  hr: () => import("@/lib/textes/pages/hr"),
  sl: () => import("@/lib/textes/pages/sl"),
  is: () => import("@/lib/textes/pages/is"),
  tr: () => import("@/lib/textes/pages/tr"),
  ar: () => import("@/lib/textes/pages/ar"),
  uk: () => import("@/lib/textes/pages/uk"),
  ru: () => import("@/lib/textes/pages/ru"),
  zh: () => import("@/lib/textes/pages/zh"),
};
