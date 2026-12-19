// Monnaie de l'entreprise ouverte dans l'Espace Pro. Tous ses montants sont dans cette monnaie.
import { enEuros, lireNombre, symbole } from "@/lib/format";
import { locale, nomIntl } from "@/lib/langue";
import { deviseDe, PAYS_MONDE } from "@/lib/pays";

let devise = "EUR";
/** À appeler avant d'afficher un tableau : l'entreprise ouverte peut changer. */
export const fixerMonnaie = (d?: string) => void (devise = d || "EUR");
export const monnaie = () => devise;
export const argent = (n: number) => enEuros(n, devise);
/** Montant tapé. Sans centimes (franc CFA, yen…), « 60.000 » veut dire soixante mille. */
export const lireArgent = (s: string) =>
  new Intl.NumberFormat("fr", { style: "currency", currency: devise }).resolvedOptions().maximumFractionDigits === 0 && /^\d{1,3}([.,\s]\d{3})+$/.test(s.trim()) ? Number(s.replace(/\D/g, "")) : lireNombre(s);
/** « Montant payé (€) » devient « Montant payé (CHF) ». */
export const avecSigne = (texte: string) => texte.replace("€", () => symbole(devise));

/** Code et nom de chaque monnaie, par ordre alphabétique dans la langue choisie. */
export function listeMonnaies(): [string, string][] {
  return [...new Set(PAYS_MONDE.map(deviseDe))].map((c): [string, string] => [c, `${nomIntl("currency", c)} (${c})`]).sort((a, b) => a[1].localeCompare(b[1], locale()));
}
