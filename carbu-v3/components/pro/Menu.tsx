"use client";
import { suivreEtapes } from "@/lib/suivre";
// Tout l'Espace Pro rangé par famille, comme un menu de réglages : on touche une ligne, l'application y va et ouvre la rubrique.
import { createPortal } from "react-dom";
import { useState } from "react";
import { t as T } from "@/lib/langue";
import { affiche, type Droit, type Module, type Tableau } from "@/lib/pro";

export type Onglet = "journee" | "chantiers" | "flotte" | "suivi" | "tickets" | "devis" | "gestion";
/** nom, onglet, étapes (sous-onglets puis rubrique), partie de l'application, droit nécessaire */
type Entree = [nom: string, onglet: Onglet, etapes: string[], module?: Module, droit?: Droit, cacher?: (t: Tableau, droit: (d: Droit) => boolean) => boolean];
const FAMILLES: [string, Entree[]][] = [
  ["Ma journée", [
    ["Ma journée", "journee", []], ["Le bilan de la semaine", "journee", ["Le bilan de la semaine"], undefined, "comptabilite"], ["Mes missions", "journee", ["Mes missions"], "missions"], ["Mes réservations", "journee", ["Mes réservations"]],
    ["Mes congés", "journee", ["Mes congés"], undefined, undefined, (t) => t.moi.role === "patron"], ["Messages", "journee", ["Messages pour vous"]], ["Annuaire de l'équipe", "journee", ["Annuaire de l'équipe"]], ["Écrire au responsable", "journee", ["Écrire au responsable"], undefined, undefined, (_t, d) => d("trajets") || d("entretien")],
    ["Envoyer une consigne", "suivi", ["?À faire", "Envoyer une consigne"], undefined, "entretien", (t) => !t.membres.some((m) => m.id !== t.moi.id)],
    ["Poser une question sur les chiffres", "journee", ["Poser une question"]],
  ]],
  ["Chantiers et clients", [
    ["Chantiers", "chantiers", ["?Chantiers", "Chantiers et courses"], "chantiers"], ["Planning de l'équipe", "chantiers", ["Planning de l'équipe"], "chantiers", "trajets"],
    ["Missions jour par jour", "flotte", ["Planning de l'équipe"], "missions", "trajets"], ["Rendez-vous en ligne (le client choisit son heure)", "flotte", ["Planning de l'équipe", "Rendez-vous en ligne"], "missions", "trajets"],
    ["Clients", "gestion", ["Clients"]], ["Stock et entrepôts", "gestion", ["Stock et entrepôts"], "stock", undefined, (_t, d) => !(d("equipe") || d("trajets") || d("entretien") || d("comptabilite"))],
    ["Stock et pièces", "journee", ["Stock et entrepôts"], "stock", undefined, (_t, d) => d("equipe") || d("trajets") || d("entretien") || d("comptabilite")],
    ["Commandes aux fournisseurs", "gestion", ["Stock et entrepôts", "Commandes"], "stock", undefined, (_t, d) => !(d("equipe") || d("trajets") || d("entretien") || d("comptabilite"))],
    ["Préparation et expédition", "gestion", ["Stock et entrepôts", "Préparations"], "stock", undefined, (_t, d) => !(d("equipe") || d("trajets") || d("entretien") || d("comptabilite"))],
    ["Inventaire", "gestion", ["Stock et entrepôts", "Inventaire"], "stock", undefined, (_t, d) => !(d("equipe") || d("trajets") || d("entretien") || d("comptabilite"))],
    ["Outils prêtés", "gestion", ["Outils prêtés"], "stock"],
    ["Atelier", "journee", ["Atelier"], "atelier"], ["Locations et prêts", "flotte", ["Locations"], undefined, "trajets"],
  ]],
  ["Équipe", [
    ["Équipe", "gestion", ["Équipe"], undefined, "equipe"], ["Heures de l'équipe", "gestion", ["Heures de l'équipe"], "heures", "equipe"], ["Tournées de ménage", "gestion", ["Tournées de ménage"], "tournees", "trajets"], ["Heures supplémentaires", "gestion", ["Heures de l'équipe", "Heures supplémentaires"], "heures", "equipe"],
    ["Congés demandés", "journee", ["Congés demandés|Congés"], undefined, "trajets"],
  ]],
  ["Véhicules", [
    ["Où sont les véhicules", "flotte", ["Véhicules"], undefined, "trajets"], ["Planning des véhicules", "flotte", ["Planning des véhicules"], undefined, "trajets"], ["Absences et soldes de congés", "flotte", ["Planning des véhicules", "Absences"], undefined, "trajets"],
    ["État des lieux", "flotte", ["État des lieux"], undefined, "trajets"], ["Historique et amendes", "flotte", ["Historique"], undefined, "trajets"],
    ["Coûts et usage", "flotte", ["Coûts et usage"], undefined, "trajets"], ["Entretiens à faire", "suivi", ["À faire"]],
    ["Garages et sinistres", "suivi", ["Garages et sinistres"]], ["Problèmes signalés", "suivi", ["?À faire", "Problèmes signalés"]],
    ["Consommation et anti-vol", "suivi", ["?À faire", "Consommation réelle"]], ["Ajouter ou modifier un véhicule", "gestion", ["Véhicules|Ajouter un véhicule"], undefined, "equipe"],
    ["Dépôts", "gestion", ["Dépôts"], undefined, "equipe"],
  ]],
  ["Argent", [
    ["Devis et factures", "devis", [], "devis", "comptabilite"], ["Les chiffres (facturé, devis signés, meilleurs clients)", "devis", ["Les chiffres"], "devis", "comptabilite"], ["Comptabilité : rapports du jour, du mois, de l'année…", "devis", ["Comptabilité"], "devis", "comptabilite"], ["L'argent à mettre de côté (TVA, charges)", "devis", ["L'argent à mettre de côté"], "devis", "comptabilite"], ["Mes prix", "devis", ["Mes prix"], "devis", "comptabilite"],
    ["Mes modèles de devis", "devis", ["Mes modèles de devis"], "devis", "comptabilite"], ["Pour le comptable et la loi", "devis", ["Pour le comptable et la loi"], "devis", "comptabilite"],
    ["Noter un plein ou un frais", "tickets", []], ["Faire le plein moins cher", "tickets", ["Faire le plein moins cher"]], ["Carburant moins cher", "tickets", ["Carburant moins cher"], undefined, "comptabilite"], ["Plafond par personne", "tickets", ["Carburant moins cher", "Plafond par personne"], undefined, "comptabilite"], ["Relevé de carte carburant", "tickets", ["Contrôle anti-vol de carburant"], undefined, "comptabilite"],
    ["Avances de frais", "tickets", ["Avances de frais"]], ["Indemnités kilométriques et recharge", "tickets", ["Ma voiture personnelle (indemnités kilométriques)"]],
    ["Bilan des dépenses (PDF)", "tickets", ["Bilan des dépenses (PDF)"], undefined, "comptabilite"], ["Bilan de l'année", "tickets", ["Bilan de l'année"], undefined, "comptabilite"],
    ["Coût par chantier ou client", "tickets", ["Coût par chantier ou client"], undefined, "comptabilite"],
  ]],
  ["Réglages", [
    ["Ce que vous voyez dans l'application", "gestion", ["Ce que vous voyez dans l'application"], undefined, "equipe"],
    ["Réglages de l'entreprise", "gestion", ["Réglages de l'entreprise"], undefined, "equipe"], ["Vos documents et votre matériel", "gestion", ["Vos documents et votre matériel"]],
    ["Votre compte", "gestion", ["Votre compte"]], ["Alertes sur le téléphone", "gestion", ["Votre compte"]], ["Ma carte de visite (QR code)", "gestion", ["Ma carte de visite"]], ["Papiers de l'équipe (fiches de paie, contrats, justificatifs)", "gestion", ["Papiers de l'équipe"], undefined, undefined, (t) => t.moi.role !== "patron" || t.membres.length < 2], ["Mes papiers (fiches de paie, contrat, justificatifs)", "journee", ["Mes papiers"], undefined, undefined, (t) => t.moi.role === "patron"],
  ]],
];

/** Après le changement d'onglet : touche le sous-onglet, ouvre la rubrique et la fait défiler à l'écran. */
export async function suivre(etapes: string[]) {
  return suivreEtapes(etapes, (x) => T(x));
}

export function MenuPanneau({ visibles, aller, t, droit, fermer, pages = [] }: { visibles: Onglet[]; aller: (o: Onglet) => void; t: Tableau; droit: (d: Droit) => boolean; fermer: () => void; pages?: [Onglet, string, string][] }) {
  const [cherche, setCherche] = useState("");
  const q = cherche.trim().toLowerCase();
  const familles = FAMILLES.map(([f, l]) => [f, l.filter(([n, o, , m, d, cacher]) => visibles.includes(o) && (!m || affiche(t, m)) && (!d || droit(d)) && !cacher?.(t, droit) && (!q || T(n).toLowerCase().includes(q) || T(f).toLowerCase().includes(q)))] as const).filter(([, l]) => l.length);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={T("Tout l'Espace Pro")} className="fixed inset-0 z-50 overflow-auto bg-brume">
      <div className="mx-auto max-w-xl space-y-4 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold">{T("Tout l'Espace Pro")}</h2>
          <button type="button" onClick={fermer} className="min-h-11 px-2 font-semibold underline underline-offset-4">{T("Fermer")}</button>
        </div>
        <label className="block">
          <span className="sr-only">{T("Chercher une fonction")}</span>
          <input type="search" value={cherche} onChange={(e) => setCherche(e.currentTarget.value)} placeholder={T("Chercher : facture, clés, congés…")} className="min-h-12 w-full rounded-lg border border-gris/60 bg-white px-3" />
        </label>
        {!q && pages.length > 0 && (
          <section className="space-y-1">
            <h3 className="px-1 text-sm font-semibold text-gris">{T("Autres pages")}</h3>
            <ul className="grid grid-cols-3 gap-2">
              {pages.map(([o, nom, trace]) => (
                <li key={o}>
                  <button type="button" onClick={() => { fermer(); aller(o); }} className="flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-lg bg-white p-2 text-center text-sm font-semibold">
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 text-route" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={trace} /></svg>
                    {nom}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {familles.map(([f, l]) => (
          <section key={f} className="space-y-1">
            <h3 className="px-1 text-sm font-semibold text-gris">{T(f)}</h3>
            <ul className="divide-y divide-trait overflow-hidden rounded-lg bg-white">
              {l.map(([n, o, etapes]) => (
                <li key={n}>
                  <button type="button" onClick={() => { fermer(); aller(o); suivre(etapes); }} className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2 text-start font-semibold">
                    <span>{T(n)}</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0 text-gris rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="m9 5 7 7-7 7" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {familles.length === 0 && <p className="text-gris">{T("Rien trouvé. Essayez un autre mot.")}</p>}
      </div>
    </div>,
    document.body,
  );
}
