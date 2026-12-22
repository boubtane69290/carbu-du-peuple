// Calculs de parc de l'Espace Pro : location, budget, comparaison des mois. Rien n'est enregistré.
import { locale } from "@/lib/langue";
import type { Contrat, Frais, Tableau, Ticket, Vehicule } from "@/lib/pro";

const JOUR = 86_400_000;

/** Où en sera le compteur à la fin du contrat, au rythme actuel. null pendant le premier mois : trop tôt pour prévoir. */
export function projection(c: Contrat, km: number, maintenant = Date.now()) {
  const [a, b] = [Date.parse(c.debut), Date.parse(c.fin)];
  const faits = Math.max(0, km - c.km_debut);
  const ecoule = maintenant - a;
  const prevu = ecoule >= 30 * JOUR ? Math.round((faits * (b - a)) / Math.min(ecoule, b - a)) : null;
  return { faits, prevu, depasse: prevu !== null && prevu > c.km ? prevu - c.km : 0 };
}

export const moisDe = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const moisAvant = (mois: string, n: number) => {
  const [a, m] = mois.split("-").map(Number);
  const d = new Date(a, m - 1 - n, 15);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
export const nomMois = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" });

export const depense = (t: { tickets: Ticket[]; frais: Frais[] }, mois: string) =>
  [...t.tickets, ...t.frais].filter((x) => moisDe(x.quand) === mois).reduce((s, x) => s + x.montant, 0);

/** Dépensé depuis le 1er janvier, et ce qui était prévu à cette date pour le budget annuel. */
export function budget(t: Pick<Tableau, "tickets" | "frais">, annuel: number, maintenant = new Date()) {
  const an = maintenant.getFullYear();
  const fait = [...t.tickets, ...t.frais].filter((x) => new Date(x.quand).getFullYear() === an).reduce((s, x) => s + x.montant, 0);
  const part = (maintenant.getTime() - new Date(an, 0, 1).getTime()) / (new Date(an + 1, 0, 1).getTime() - new Date(an, 0, 1).getTime());
  return { fait, attendu: annuel * part, prevu: part > 0.08 ? fait / part : null };
}

/** Disponible, En tournée, Réservé, En panne… en un mot. */
export function etatVehicule(v: Vehicule, t: Tableau): { nom: string; couleur: string } {
  if (v.statut === "panne") return { nom: "En panne", couleur: "bg-perte text-white" };
  if (v.statut === "hors_service") return { nom: "Hors service", couleur: "bg-perte text-white" };
  if (v.loue) return { nom: Date.parse(v.loue.fin) < Date.now() ? "Location en retard" : "Chez un client", couleur: Date.parse(v.loue.fin) < Date.now() ? "bg-perte text-white" : "bg-route text-white" };
  if (v.trajet) return { nom: v.trajet.pause ? "En pause" : "En tournée", couleur: "bg-route text-white" };
  if (v.statut === "revision") return { nom: "En révision", couleur: "bg-signal" };
  const maintenant = Date.now();
  if (t.reservations.some((r) => r.statut !== "demandee" && r.vehicule === v.id && Date.parse(r.debut) <= maintenant)) return { nom: "Réservé", couleur: "bg-signal" };
  return { nom: "Disponible", couleur: "bg-gain text-white" };
}
