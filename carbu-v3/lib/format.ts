import { langueCourante, locale, t } from "@/lib/langue";
import { deKm, enMiles, tk } from "@/lib/unites";

export const enEuros = (n: number, devise = "EUR") =>
  new Intl.NumberFormat(locale(), { style: "currency", currency: devise, currencyDisplay: "narrowSymbol" }).format(n);
/** Monnaies proches de l'euro : un litre y coûte entre 0,4 et 4, ce qui aide à relire un ticket. */
export const procheEuro = (devise: string) => ["EUR", "USD", "GBP", "CHF", "CAD", "AUD", "NZD", "SGD"].includes(devise);
/** "€", "$", "MAD" : signe court de la monnaie. */
export const symbole = (devise: string) =>
  new Intl.NumberFormat(locale(), { style: "currency", currency: devise, currencyDisplay: "narrowSymbol" }).formatToParts(1).find((p) => p.type === "currency")?.value ?? devise;
/** "1,950 €/L" */
export const enPrixUnitaire = (n: number, devise: string, unite: string) => `${n >= 10 && n * 2 === Math.round(n * 2) ? enDecimal(n) : prixLitre(n)} ${symbole(devise)}/${unite}`;
export const enDecimal = (n: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(n);
export const enKm = (n: number) =>
  enMiles() ? tk("{n} km", { n: enDecimal(Math.max(0.1, deKm(n))) }) : n < 1 ? t("{n} m", { n: Math.round(n * 100) * 10 }) : t("{n} km", { n: enDecimal(n) });
const separateur = () => (langueCourante() === "en" || langueCourante() === "ar" ? "." : ",");
export const prixLitre = (n: number) => n.toFixed(n >= 100 ? 1 : 3).replace(".", separateur());

/** "6,5" ou "6.5" -> 6.5 ; NaN si ce n'est pas un nombre. */
export const lireNombre = (s: string) =>
  s.trim() === "" ? NaN : Number(s.trim().replace(/\s/g, "").replace(",", "."));

/** 1.649 -> ["1,64", "9"], comme sur le totem d'une station. */
export function prixTotem(prix: number): [string, string] {
  const s = prixLitre(prix);
  return [s.slice(0, -1), s.slice(-1)];
}

/** 75 -> « 1 h 15 » */
export const enDuree = (min: number) => (min < 60 ? t("{m} min", { m: min }) : t("{h} h {m}", { h: Math.floor(min / 60), m: String(min % 60).padStart(2, "0") }));

export function ilYA(iso: string | null): string {
  if (!iso) return t("date inconnue");
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 60) return t("il y a {n} min", { n: minutes });
  const heures = Math.round(minutes / 60);
  if (heures < 24) return t("il y a {n} h", { n: heures });
  // Jours du calendrier : « hier » est bien la veille, et non « entre 24 et 36 h ».
  const minuit = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const jours = Math.max(1, Math.round((minuit(new Date()) - minuit(new Date(iso))) / 86_400_000));
  return jours === 1 ? t("hier") : t("il y a {n} jours", { n: jours });
}

/** « hier (18 déc. à 09:28) » : quand la station a donné ce prix. */
export const quandPrix = (iso: string) =>
  `${ilYA(iso)} (${new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replaceAll(" ", "\u00a0")})`; // la date reste sur une ligne

const PETITS_MOTS = /^(de|du|des|d|l|le|la|les|lès|sur|sous|en|et|aux?)$/;

/** "AVENUE DE LA SOURCE" -> "Avenue de la Source", "RN 20" inchangé. Ne touche pas au texte déjà mixte. */
export const joliNom = (s: string) =>
  /[a-z]/.test(s) // sans tenir compte des accents : le flux contient « LE PéAGE »
    ? s
    : s.replace(/[\p{L}\d]+/gu, (mot, position: number) => {
        const bas = mot.toLowerCase();
        if (position > 0 && PETITS_MOTS.test(bas)) return bas;
        if (/\d/.test(mot) || /^(RN|RD|ZA|ZI|ZAC|CD|CC)$/.test(mot)) return mot;
        return bas.charAt(0).toUpperCase() + bas.slice(1);
      });

/** "de Tours", "d'Orléans", "du Mans", "des Ulis". */
export const deVille = (v: string) =>
  /^le /i.test(v)
    ? `du ${v.slice(3)}`
    : /^les /i.test(v)
      ? `des ${v.slice(4)}`
      : /^[aeiouyàâéèêëîïôœæ]/i.test(v)
        ? `d'${v}`
        : `de ${v}`;
