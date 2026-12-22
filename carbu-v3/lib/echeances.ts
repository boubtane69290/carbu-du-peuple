// Échéances de l'Espace Pro : véhicules et conducteurs suivent les mêmes seuils.
import { locale, t as T } from "@/lib/langue";
import type { Entretien, Tableau, Vehicule } from "@/lib/pro";
import { projection } from "@/lib/parc";
import { VALIDITES } from "@/lib/pro";

/** 0 : dépassée ; 1 : dans 7 jours ; 2 : dans 30 jours (ou 1 000 km) ; 3 : plus tard. */
export type Niveau = 0 | 1 | 2 | 3;

const aujourdhui = () => new Date().toLocaleDateString("sv-SE");
/** Jours entiers jusqu'à une date AAAA-MM-JJ : 0 le jour même, négatif après. */
export const joursAvant = (le: string) => Math.round((Date.parse(le) - Date.parse(aujourdhui())) / 86_400_000);
const parDate = (le: string | null): Niveau => {
  if (!le) return 3;
  const j = joursAvant(le);
  return j < 0 ? 0 : j <= 7 ? 1 : j <= 30 ? 2 : 3;
};

export function niveauEntretien(e: Entretien, v: Vehicule | undefined): Niveau {
  const km = e.km === null || !v ? Infinity : e.km - v.km;
  const parKm: Niveau = km <= 0 ? 0 : km <= 200 ? 1 : km <= 1000 ? 2 : 3;
  return Math.min(parKm, parDate(e.le)) as Niveau;
}
export const niveauDate = parDate;

export const texteDate = (le: string) => new Date(`${le}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
/** « Expiré depuis 3 jours », « Dans 12 jours ». */
export function delai(le: string): string {
  const j = joursAvant(le);
  if (Math.abs(j) === 1) return T(j < 0 ? "Expiré depuis 1 jour" : "Dans 1 jour");
  const n = Math.abs(j).toLocaleString(locale());
  return j < 0 ? T("Expiré depuis {n} jours", { n }) : j === 0 ? T("Aujourd'hui") : T("Dans {n} jours", { n });
}

export interface Alerte {
  niveau: Niveau;
  titre: string;
  qui: string;
  onglet: "suivi" | "gestion" | "journee";
}

/** Ce qu'il faut traiter sous 30 jours, le plus urgent d'abord. Chacun ne reçoit que ce qu'il a le droit de voir. */
export function alertes(t: Tableau, gestion: boolean): Alerte[] {
  const parId = new Map(t.vehicules.map((v) => [v.id, v]));
  const liste: Alerte[] = [
    ...t.entretiens.map((e) => {
      const v = parId.get(e.vehicule);
      return { niveau: niveauEntretien(e, v), titre: e.libelle, qui: v?.nom || v?.plaque || "", onglet: "suivi" as const };
    }),
    ...t.habilitations
      .filter((h) => gestion || h.membre === t.moi.id)
      .map((h) => ({ niveau: niveauDate(h.le), titre: VALIDITES[h.type] ?? h.type, qui: h.membre === t.moi.id ? "" : h.nom, onglet: gestion ? ("gestion" as const) : ("journee" as const) })),
    ...(gestion ? t.materiel : [])
      .filter((m) => m.a_desactiver && !m.desactive)
      .map((m) => ({ niveau: 0 as Niveau, titre: T(m.type === "badge" ? "Badge à désactiver" : "Carte à désactiver"), qui: m.nom, onglet: "gestion" as const })),
    // Pneus été en hiver : à savoir avant de partir en montagne, du 1er novembre au 31 mars.
    ...(gestion && (new Date().getMonth() >= 9 || new Date().getMonth() <= 2) ? t.vehicules : [])
      .filter((v) => v.pneus === "ete")
      .map((v) => ({ niveau: 2 as Niveau, titre: T("Pneus été en hiver"), qui: v.nom || v.plaque, onglet: "gestion" as const })),
    ...t.vehicules.flatMap((v): Alerte[] => {
      if (!v.contrat) return [];
      const p = projection(v.contrat, v.km);
      const fin = { niveau: niveauDate(v.contrat.fin), titre: T("Fin de location"), qui: v.nom || v.plaque, onglet: "gestion" as const };
      return p.depasse ? [fin, { niveau: p.faits > v.contrat.km ? 1 : 2, titre: T("Location : {n} km de trop prévus", { n: p.depasse.toLocaleString(locale()) }), qui: v.nom || v.plaque, onglet: "gestion" }] : [fin];
    }),
    ...t.consos.filter((c) => c.alerte).map((c) => ({ niveau: 2 as Niveau, titre: T("Consommation anormale"), qui: parId.get(c.vehicule)?.nom || parId.get(c.vehicule)?.plaque || "", onglet: "suivi" as const })),
  ];
  return liste.filter((a) => a.niveau < 3).sort((a, b) => a.niveau - b.niveau);
}
