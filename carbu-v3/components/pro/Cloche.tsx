"use client";
// La cloche en haut de chaque écran : tout ce qui demande une action, avec le nombre de nouveautés non lues.
import { garantiesProches, nomCourtAppareil } from "@/components/pro/Securite24";
import { rdvADemander } from "@/components/pro/Rdv27";
import { entretiensProches, TYPES_ENTRETIEN } from "@/components/pro/Fidelite21";
import { nonLus } from "@/components/pro/Fil17";
import { journeesOubliees } from "@/components/pro/Equipe16";
import { controlesProches, outilsDe } from "@/components/pro/Outils15";
import { joursAvant } from "@/lib/echeances";
import { depenseMois } from "@/components/pro/Carburant14";
import { createPortal } from "react-dom";
import { useState } from "react";
import { suivre, type Onglet } from "@/components/pro/Menu";
import { alertes } from "@/lib/echeances";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { absencesValides, niveauStock, totalArticle, type Droit, type Tableau } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";

type Famille = "argent" | "equipe" | "vehicules" | "materiel";
interface Notif { id: string; texte: string; detail?: string; famille: Famille; urgent: boolean; onglet: Onglet; etapes: string[] }
const FAMILLES: [Famille | "tout" | "urgent", string][] = [["tout", "Tout"], ["urgent", "Urgent"], ["argent", "Argent"], ["equipe", "Équipe"], ["vehicules", "Véhicules"], ["materiel", "Matériel"]];

export function notifications(t: Tableau, droit: (d: Droit) => boolean): Notif[] {
  const l: Notif[] = [];
  const auj = new Date().toLocaleDateString("sv-SE");
  for (const a of alertes(t, droit("equipe"))) {
    const onglet: Onglet = a.onglet;
    l.push({ id: `a:${a.titre}:${a.qui}`, texte: a.titre, detail: a.qui, famille: onglet === "devis" ? "argent" : onglet === "gestion" || onglet === "journee" ? "equipe" : "vehicules", urgent: a.niveau < 1, onglet, etapes: [] });
  }
  for (const m of t.messages.filter((x) => x.pour_moi && !x.lu)) l.push({ id: `m:${m.id}`, texte: T("Nouveau message"), detail: m.texte?.slice(0, 80), famille: "equipe", urgent: false, onglet: "journee", etapes: ["Messages pour vous"] });
  for (const m of t.messages.filter((x) => x.type === "probleme" && !x.regle)) l.push({ id: `p:${m.id}`, texte: T("Problème signalé"), detail: m.texte?.slice(0, 80), famille: "vehicules", urgent: true, onglet: "suivi", etapes: ["Problèmes signalés"] });
  if (droit("trajets")) for (const a of (t.absences ?? []).filter((x) => x.statut === "demandee" && x.au >= auj)) l.push({ id: `c:${a.id}`, texte: T("Demande de congés"), detail: t.membres.find((m) => m.id === a.membre)?.nom, famille: "equipe", urgent: false, onglet: "journee", etapes: ["Congés demandés"] });
  if (droit("comptabilite")) {
    for (const v of (t.ventes ?? []).filter((x) => x.type === "devis" && x.statut === "accepte" && x.accepte && Date.now() - Date.parse(x.accepte) < 14 * 86_400_000)) l.push({ id: `d:${v.id}`, texte: T("Devis accepté"), detail: `${v.numero ?? ""} · ${v.client.nom ?? ""} · ${argent(v.ttc)}`, famille: "argent", urgent: false, onglet: "devis", etapes: [] });
    for (const v of (t.ventes ?? []).filter((x) => x.type === "facture" && x.statut === "emis" && x.echeance && x.echeance < auj)) l.push({ id: `f:${v.id}`, texte: T("Facture en retard de paiement"), detail: `${v.numero ?? ""} · ${v.client.nom ?? ""} · ${argent(v.ttc)}`, famille: "argent", urgent: true, onglet: "devis", etapes: [] });
  }
  for (const f of nonLus(t).filter((x) => x.urgent || x.mentions.includes(t.moi.id))) l.push({ id: `fil:${f.id}`, texte: f.urgent ? T("Message urgent") : T("On vous a mentionné"), detail: `${t.projets.find((p) => p.id === f.projet)?.nom ?? ""} · ${f.de} : ${f.texte.slice(0, 60)}`, famille: "equipe", urgent: f.urgent, onglet: "journee", etapes: ["Messages des chantiers"] });
  for (const x of entretiensProches(t)) {
    const c = (t.clients ?? []).find((y) => y.id === x.client);
    if (c) l.push({ id: `ce:${x.id}:${x.prochain}`, texte: T("Entretien client à prévoir"), detail: `${c.nom} · ${x.libelle || TYPES_ENTRETIEN[x.type]}`, famille: "argent", urgent: false, onglet: "gestion", etapes: ["Clients", "Entretiens annuels à prévoir"] });
  }
  for (const p of journeesOubliees(t)) {
    if (p.membre === t.moi.id) l.push({ id: `jo:${p.id}`, texte: T("Journée pas finie"), detail: T("Touchez « Finir ma journée »."), famille: "equipe", urgent: false, onglet: "journee", etapes: [] });
    else if (droit("equipe")) l.push({ id: `jo:${p.id}`, texte: T("Pointage pas fini"), detail: p.nom, famille: "equipe", urgent: false, onglet: "gestion", etapes: ["Heures de l'équipe"] });
  }
  if (droit("comptabilite") || droit("equipe")) for (const m of t.membres.filter((x) => x.plafond)) {
    const dep = depenseMois(t, m);
    if (dep > Number(m.plafond)) l.push({ id: `pl:${m.id}:${auj.slice(0, 7)}`, texte: T("Plafond dépassé"), detail: `${m.nom} : ${argent(dep)} / ${argent(Number(m.plafond))}`, famille: "argent", urgent: false, onglet: "tickets", etapes: ["Carburant moins cher", "Plafond par personne"] });
  }
  if (droit("equipe") || droit("trajets") || droit("entretien")) {
    for (const e of controlesProches(t)) l.push({ id: `oc:${e.id}:${e.controle_le}`, texte: joursAvant(e.controle_le!) < 0 ? T("Contrôle d'outil en retard") : T("Contrôle d'outil à faire"), detail: e.libelle, famille: "materiel", urgent: joursAvant(e.controle_le!) < 0, onglet: "gestion", etapes: ["Outils prêtés"] });
    for (const e of outilsDe(t).filter((x) => x.etat_outil && x.etat_outil !== "ok")) l.push({ id: `oe:${e.id}:${e.etat_outil}`, texte: e.etat_outil === "casse" ? T("Outil cassé") : T("Outil manquant"), detail: e.libelle, famille: "materiel", urgent: false, onglet: "gestion", etapes: ["Outils prêtés"] });
  }
  for (const c of rdvADemander(t)) l.push({ id: `rv:${c.id}:${c.pris}`, texte: T("Rendez-vous demandé par un client"), detail: `${c.nom ?? ""} · ${c.jour} · ${c.heure}`, famille: "equipe", urgent: false, onglet: "flotte", etapes: ["Planning de l'équipe", "Rendez-vous en ligne"] });
  for (const x of garantiesProches(t)) {
    const c = (t.clients ?? []).find((y) => y.id === x.client);
    if (c) l.push({ id: `ga:${x.id}:${x.garantie}`, texte: T("Garantie d'un appareil bientôt finie"), detail: `${c.nom} · ${nomCourtAppareil(x)}`, famille: "materiel", urgent: false, onglet: "gestion", etapes: ["Clients"] });
  }
  for (const d of (t.demandes_client ?? []).filter((x) => !x.traitee)) l.push({ id: `q:${d.id}`, texte: d.panne ? T("Panne signalée par un client") : T("Question d'un client"), detail: `${d.nom} : ${d.texte.slice(0, 70)}`, famille: d.panne ? "materiel" : "argent", urgent: !!d.panne, onglet: "gestion", etapes: ["Clients", "Questions des clients"] });
  for (const a of t.logistique?.articles ?? []) {
    const n = niveauStock(a);
    if (n) l.push({ id: `s:${a.id}:${n}:${totalArticle(a)}`, texte: n === "rupture" ? T("Rupture de stock") : T("À commander"), detail: `${a.nom} : ${totalArticle(a).toLocaleString(locale())}${a.unite ? ` ${a.unite}` : ""}`, famille: "materiel", urgent: n === "rupture", onglet: "gestion", etapes: ["Stock et entrepôts", "Commandes"] });
  }
  for (const a of absencesValides(t.absences ?? []).filter((x) => x.membre === t.moi.id && x.statut === "acceptee" && x.du >= auj)) l.push({ id: `ca:${a.id}`, texte: T("Congés acceptés"), detail: `${a.du} → ${a.au}`, famille: "equipe", urgent: false, onglet: "journee", etapes: ["Mes congés"] });
  return l.sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

export function Cloche({ t, droit, aller }: { t: Tableau; droit: (d: Droit) => boolean; aller: (o: Onglet) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [filtre, setFiltre] = useState<Famille | "tout" | "urgent">("tout");
  const [vues, setVues] = useStocke<string[]>(`pro-notifs-${t.structure.id}`, []);
  const toutes = notifications(t, droit);
  const nonLues = toutes.filter((n) => !vues.includes(n.id));
  const liste = toutes.filter((n) => filtre === "tout" || (filtre === "urgent" ? n.urgent : n.famille === filtre));
  const lire = (ids: string[]) => setVues([...new Set([...vues, ...ids])].slice(-800));
  return (
    <>
      <button type="button" onClick={() => setOuvert(true)} aria-haspopup="dialog" aria-label={nonLues.length ? T("Notifications : {a} non lues", { a: nonLues.length }) : T("Notifications")} className="relative grid size-11 place-items-center rounded-full border border-gris/40 bg-white">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" /></svg>
        {nonLues.length > 0 && <span aria-hidden="true" className="absolute -end-1 -top-1 grid min-w-5 place-items-center rounded-full bg-perte px-1 text-xs font-bold text-white">{nonLues.length > 99 ? "99+" : nonLues.length}</span>}
      </button>
      {ouvert && createPortal(
        <div role="dialog" aria-modal="true" aria-label={T("Notifications")} className="fixed inset-0 z-50 overflow-auto bg-brume">
          <div className="mx-auto max-w-xl space-y-3 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl font-extrabold">{T("Notifications")}</h2>
              <button type="button" onClick={() => setOuvert(false)} className="min-h-11 px-2 font-semibold underline underline-offset-4">{T("Fermer")}</button>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={T("Filtrer")}>
              {FAMILLES.map(([f, n]) => (
                <button key={f} type="button" aria-pressed={filtre === f} onClick={() => setFiltre(f)} className={`min-h-10 rounded-3xl border-2 px-3 text-sm font-semibold ${filtre === f ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`}>{T(n)}</button>
              ))}
            </div>
            {nonLues.length > 0 && <button type="button" onClick={() => lire(toutes.map((n) => n.id))} className="min-h-11 font-semibold underline underline-offset-4">{T("Tout marquer comme lu")}</button>}
            {liste.length === 0 ? <p className="rounded-lg bg-white p-4 text-gris">{T("Rien à signaler. Tout est à jour.")}</p> : (
              <ul className="divide-y divide-trait overflow-hidden rounded-lg bg-white">
                {liste.map((n) => (
                  <li key={n.id}>
                    <button type="button" onClick={() => { lire([n.id]); setOuvert(false); aller(n.onglet); suivre(n.etapes); }} className="flex w-full items-start gap-3 px-4 py-3 text-start">
                      <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${vues.includes(n.id) ? "bg-transparent" : n.urgent ? "bg-perte" : "bg-route"}`} />
                      <span className="min-w-0">
                        <span className={`block ${vues.includes(n.id) ? "font-semibold text-gris" : "font-extrabold"}`}>{n.urgent && <span className="me-1 text-perte">{T("Urgent")} ·</span>}{n.texte}</span>
                        {n.detail && <span className="block text-sm text-gris wrap-anywhere">{n.detail}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
