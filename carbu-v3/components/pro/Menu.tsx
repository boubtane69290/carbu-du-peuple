"use client";
// Tout l'Espace Pro rangé par famille, comme un menu de réglages : on touche une ligne, l'application y va et ouvre la rubrique.
import { createPortal } from "react-dom";
import { useState } from "react";
import { t as T } from "@/lib/langue";
import { affiche, type Module, type Tableau } from "@/lib/pro";

export type Onglet = "journee" | "flotte" | "suivi" | "tickets" | "devis" | "gestion";
type Entree = [nom: string, onglet: Onglet, etapes: string[], module?: Module];
const FAMILLES: [string, Entree[]][] = [
  ["Ma journée", [["Mes missions", "journee", ["Mes missions"], "missions"], ["Chantiers et courses", "journee", ["Chantiers et courses"], "chantiers"], ["Mes réservations", "journee", ["Mes réservations"]], ["Mes congés", "journee", ["Mes congés"]]]],
  ["Chantiers et clients", [["Chantiers, clients et tournées", "gestion", ["Chantiers, clients et tournées"], "chantiers"], ["Clients", "gestion", ["Clients"]], ["Stock et outils", "gestion", ["Stock et outils"], "stock"]]],
  ["Équipe", [["Équipe", "gestion", ["Équipe"]], ["Heures de l'équipe", "gestion", ["Heures de l'équipe"], "heures"], ["La semaine de l'équipe", "flotte", ["Missions", "La semaine de l'équipe"], "missions"], ["Nouvelle mission", "flotte", ["Missions", "Nouvelle mission"], "missions"]]],
  ["Véhicules", [["Véhicules", "flotte", ["Véhicules"]], ["Planning", "flotte", ["Planning"]], ["État des lieux", "flotte", ["État des lieux"]], ["Historique", "flotte", ["Historique"]], ["Entretiens à faire", "suivi", ["À faire"]], ["Garages et sinistres", "suivi", ["Garages et sinistres"]]]],
  ["Argent", [["Devis et factures", "devis", []], ["Mes prix", "devis", ["Mes prix"]], ["Pour le comptable et la loi", "devis", ["Pour le comptable et la loi"]], ["Noter un plein ou un frais", "tickets", []], ["Coût par chantier ou client", "tickets", ["Coût par chantier ou client"]], ["Bilan de l'année", "tickets", ["Bilan de l'année"]]]],
  ["Réglages", [["Ce que vous voyez dans l'application", "gestion", ["Ce que vous voyez dans l'application"]], ["Réglages de l'entreprise", "gestion", ["Réglages de l'entreprise"]], ["Votre compte", "gestion", ["Votre compte"]]]],
];

/** Après le changement d'onglet : touche le sous-onglet, ouvre la rubrique et la fait défiler à l'écran. */
async function suivre(etapes: string[]) {
  const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let dernier: HTMLElement | null = null;
  for (const e of etapes) {
    const nom = (x: Element) => (x.textContent ?? "").replace(/\s+/g, " ").trim();
    let b: HTMLButtonElement | undefined;
    for (let i = 0; i < 15 && !b; i++) {
      await attendre(80);
      const tous = [...document.querySelectorAll<HTMLButtonElement>("main button")];
      b = tous.find((x) => !x.dataset.tiroir && nom(x) === T(e)) ?? tous.find((x) => x.dataset.tiroir !== undefined && nom(x).startsWith(T(e)));
    }
    if (!b) break;
    if (b.dataset.tiroir === undefined || b.getAttribute("aria-expanded") === "false") b.click();
    dernier = b;
  }
  await attendre(80);
  (dernier ?? document.querySelector("main"))?.scrollIntoView({ block: "start", behavior: "smooth" });
}

export function Menu({ visibles, aller, t }: { visibles: Onglet[]; aller: (o: Onglet) => void; t: Tableau }) {
  const [ouvert, setOuvert] = useState(false);
  const [cherche, setCherche] = useState("");
  const q = cherche.trim().toLowerCase();
  const familles = FAMILLES.map(([f, l]) => [f, l.filter(([n, o, , m]) => visibles.includes(o) && (!m || affiche(t, m)) && (!q || T(n).toLowerCase().includes(q) || T(f).toLowerCase().includes(q)))] as const).filter(([, l]) => l.length);
  return (
    <>
      <button type="button" onClick={() => setOuvert(true)} aria-haspopup="dialog" className="inline-flex min-h-11 items-center gap-2 rounded-3xl border border-asphalte bg-white px-3 font-semibold">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        {T("Menu")}
      </button>
      {ouvert && createPortal(
        <div role="dialog" aria-modal="true" aria-label={T("Tout l'Espace Pro")} className="fixed inset-0 z-50 overflow-auto bg-brume">
          <div className="mx-auto max-w-xl space-y-4 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl font-extrabold">{T("Tout l'Espace Pro")}</h2>
              <button type="button" onClick={() => setOuvert(false)} className="min-h-11 px-2 font-semibold underline underline-offset-4">{T("Fermer")}</button>
            </div>
            <label className="block">
              <span className="sr-only">{T("Chercher une fonction")}</span>
              <input type="search" value={cherche} onChange={(e) => setCherche(e.currentTarget.value)} placeholder={T("Chercher : facture, clés, congés…")} className="min-h-12 w-full rounded-lg border border-gris/60 bg-white px-3" />
            </label>
            {familles.map(([f, l]) => (
              <section key={f} className="space-y-1">
                <h3 className="px-1 text-sm font-semibold text-gris">{T(f)}</h3>
                <ul className="divide-y divide-trait overflow-hidden rounded-lg bg-white">
                  {l.map(([n, o, etapes]) => (
                    <li key={n}>
                      <button type="button" onClick={() => { setOuvert(false); aller(o); suivre(etapes); }} className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2 text-start font-semibold">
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
      )}
    </>
  );
}
