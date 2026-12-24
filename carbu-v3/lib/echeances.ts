// Échéances de l'Espace Pro : véhicules et conducteurs suivent les mêmes seuils.
import { locale, t as T } from "@/lib/langue";
import type { Entretien, Tableau, Vehicule } from "@/lib/pro";
import { projection } from "@/lib/parc";
import { etatLocation } from "@/lib/location";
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
  onglet: "suivi" | "gestion" | "journee" | "flotte" | "devis";
  detail?: string; // à la place de « Dans les 7 jours »
  vue?: string; // sous-onglet de Flotte à ouvrir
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
    // Au printemps (avril à juin), les pneus hiver s'usent vite : repasser en pneus été.
    ...(gestion && new Date().getMonth() >= 3 && new Date().getMonth() <= 5 ? t.vehicules : [])
      .filter((v) => v.pneus === "hiver")
      .map((v) => ({ niveau: 2 as Niveau, titre: T("Repasser en pneus été"), qui: v.nom || v.plaque, onglet: "suivi" as const })),
    // Relevé de la semaine demandé : le kilométrage n'a pas été donné depuis 2 semaines.
    ...(gestion && t.structure.releve_km ? t.vehicules : []).filter((v) => !v.km_le || Date.now() - Date.parse(v.km_le) > 14 * 86_400_000)
      .map((v) => ({ niveau: 2 as Niveau, titre: T("Kilométrage pas relevé depuis 2 semaines"), qui: v.nom || v.plaque, onglet: "flotte" as const })),
    ...t.vehicules.flatMap((v): Alerte[] => {
      if (!v.contrat) return [];
      const p = projection(v.contrat, v.km);
      const fin = { niveau: niveauDate(v.contrat.fin), titre: T("Fin de location"), qui: v.nom || v.plaque, onglet: "gestion" as const };
      return p.depasse ? [fin, { niveau: p.faits > v.contrat.km ? 1 : 2, titre: T("Location : {n} km de trop prévus", { n: p.depasse.toLocaleString(locale()) }), qui: v.nom || v.plaque, onglet: "gestion" }] : [fin];
    }),
    // Locations : retards, et ce qui part ou revient aujourd'hui.
    ...(t.locations ?? []).flatMap((l): Alerte[] => {
      const v = parId.get(l.vehicule);
      const qui = [l.client.nom, v?.nom || v?.plaque].filter(Boolean).join(", ");
      const e = etatLocation(l);
      const heure = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
      const auj = (iso: string) => new Date(iso).toLocaleDateString("sv-SE") === aujourdhui();
      if (e === "retard") return [{ niveau: 0, titre: T("Location en retard, contrat n° {a}", { a: l.numero }), qui, onglet: "flotte", vue: "locations", detail: T("Retour prévu le {a}", { a: new Date(l.fin).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }) }];
      if (e === "en_cours" && auj(l.fin)) return [{ niveau: 1, titre: T("Retour de location aujourd'hui"), qui, onglet: "flotte", vue: "locations", detail: T("À {a}", { a: heure(l.fin) }) }];
      if (e === "a_venir" && Date.parse(l.debut) < Date.now() + 86_400_000 && (auj(l.debut) || Date.parse(l.debut) < Date.now())) return [{ niveau: 1, titre: T("Départ de location aujourd'hui"), qui, onglet: "flotte", vue: "locations", detail: T("À {a}", { a: heure(l.debut) }) }];
      return [];
    }),
    // Demandes de réservation à accepter ou refuser.
    ...(gestion || t.moi.permissions.includes("trajets") ? t.reservations : [])
      .filter((r) => r.statut === "demandee" && !r.pour_moi)
      .map((r) => ({ niveau: 1 as Niveau, titre: T("Demande de réservation"), qui: [r.nom, parId.get(r.vehicule)?.nom || parId.get(r.vehicule)?.plaque].filter(Boolean).join(", "), onglet: "flotte" as const, detail: T("Du {a} au {b}", { a: new Date(r.debut).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), b: new Date(r.fin).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }), vue: "planning" })),
    // Devis envoyés qui ne seront bientôt plus valables : relancer le client.
    ...(t.moi.permissions.includes("comptabilite") ? t.ventes ?? [] : [])
      .filter((v) => v.type === "devis" && v.statut === "emis" && v.valable && Math.round((new Date(`${v.valable}T12:00`).getTime() - Date.now()) / 86_400_000) >= 0 && Math.round((new Date(`${v.valable}T12:00`).getTime() - Date.now()) / 86_400_000) <= 7)
      .map((v) => ({ niveau: 2 as Niveau, titre: T("Devis bientôt plus valable : relancez le client"), qui: [v.numero, v.client.nom].filter(Boolean).join(", "), onglet: "devis" as const, detail: T("Valable jusqu'au {a}", { a: new Date(`${v.valable}T12:00`).toLocaleDateString(locale()) }) })),
    ...t.consos.filter((c) => c.alerte).map((c) => ({ niveau: 2 as Niveau, titre: T("Consommation anormale"), qui: parId.get(c.vehicule)?.nom || parId.get(c.vehicule)?.plaque || "", onglet: "suivi" as const })),
  ];
  // Papiers à compléter (fin d'assurance, vignette Crit'Air) : une seule ligne chacun, après le reste.
  const noms = (l: typeof t.vehicules) => l.slice(0, 3).map((v) => v.nom || v.plaque).join(", ") + (l.length > 3 ? ` +${l.length - 3}` : "");
  const sansAssurance = gestion ? t.vehicules.filter((v) => !t.entretiens.some((e) => e.vehicule === v.id && e.type === "assurance")) : [];
  const sansCritair = gestion ? t.vehicules.filter((v) => !v.critair) : [];
  const papiers: Alerte[] = [
    ...(sansAssurance.length ? [{ niveau: 2 as Niveau, titre: T("Indiquez la fin d'assurance"), qui: noms(sansAssurance), onglet: "suivi" as const }] : []),
    ...(sansCritair.length ? [{ niveau: 2 as Niveau, titre: T("Indiquez la vignette Crit'Air"), qui: noms(sansCritair), onglet: "gestion" as const }] : []),
  ];
  return [...liste.filter((a) => a.niveau < 3).sort((a, b) => a.niveau - b.niveau), ...papiers];
}
