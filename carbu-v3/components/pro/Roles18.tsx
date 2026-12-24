"use client";
// Paquet 18 : droits fins (cacher prix, marges, devis et factures, heures), équipe d'un chantier, anciens salariés.
import { useState } from "react";
import { Bouton } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import { ROLES, type Membre, type Projet, type PropsPro, type Tableau } from "@/lib/pro";

export const CACHABLES: [string, string][] = [["prix", "Les prix d'achat"], ["marges", "Les marges"], ["devis", "Les devis et factures"], ["heures", "Les heures de l'équipe"]];

/** Vrai si le responsable a caché cela à la personne connectée. */
export const cache = (t: Tableau, x: "prix" | "marges" | "devis" | "heures") => (t.moi.masquer ?? []).includes(x);

/** Dans la ligne d'une personne : ce qu'elle ne voit pas. */
export function CeQuIlVoit({ t, faire, m }: Pick<PropsPro, "t" | "faire"> & { m: Membre }) {
  const [choix, setChoix] = useState<string[]>(m.masquer ?? []);
  if (m.role === "patron" || m.id === t.moi.id) return null;
  return (
    <fieldset className="space-y-1 rounded-lg bg-brume p-3">
      <legend className="font-extrabold">{T("Cacher à {a}", { a: m.nom })}</legend>
      {CACHABLES.map(([k, l]) => (
        <label key={k} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-6" checked={choix.includes(k)} onChange={(e) => setChoix(e.currentTarget.checked ? [...choix, k] : choix.filter((x) => x !== k))} />
          <span>{T(l)}</span>
        </label>
      ))}
      <Bouton style="clair" onClick={() => faire("masquer", { p_membre: m.id, p_masquer: choix }, T("Enregistré."))}>{T("Enregistrer")}</Bouton>
      <p className="text-sm text-gris">{T("Le rôle donne les droits de base. Ici, vous retirez ce que la personne n'a pas à voir.")}</p>
    </fieldset>
  );
}

/** Dans la fiche d'un chantier : qui y travaille. Vide : tout le monde le voit. */
export function EquipeChantier({ t, faire, p }: Pick<PropsPro, "t" | "faire"> & { p: Projet }) {
  const [ouvert, setOuvert] = useState(false);
  const [choix, setChoix] = useState<string[]>(p.affectes ?? []);
  const noms = new Map(t.membres.map((m) => [m.id, m.nom]));
  const actuels = (p.affectes ?? []).map((id) => noms.get(id)).filter(Boolean);
  return (
    <section className="space-y-2" aria-label={T("Équipe du chantier")}>
      <p><span className="font-semibold">{T("Équipe du chantier")} : </span>{actuels.length ? actuels.join(", ") : T("tout le monde le voit")}</p>
      {!ouvert ? <button type="button" onClick={() => setOuvert(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Choisir l'équipe")}</button> : (
        <div className="space-y-2 rounded-lg bg-brume p-3">
          <div className="flex flex-wrap gap-2">
            {t.membres.filter((m) => m.role !== "patron").map((m) => {
              const on = choix.includes(m.id);
              return <button key={m.id} type="button" aria-pressed={on} onClick={() => setChoix(on ? choix.filter((x) => x !== m.id) : [...choix, m.id])}
                className={`min-h-11 rounded-full border-2 px-3 font-semibold ${on ? "border-asphalte bg-asphalte text-white" : "border-trait bg-white"}`}>{m.nom}</button>;
            })}
          </div>
          <p className="text-sm text-gris">{T("Les salariés ne verront ce chantier que s'ils sont dans son équipe. Sans personne choisie, tout le monde le voit.")}</p>
          <Bouton onClick={async () => { if (await faire("equipe_chantier", { p_projet: p.id, p_membres: choix }, T("Équipe du chantier enregistrée."))) setOuvert(false); }}>{T("Enregistrer")}</Bouton>
        </div>
      )}
    </section>
  );
}

/** Les personnes retirées de l'équipe : leur historique reste, et on peut les réintégrer. */
export function AnciensSalaries({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const l = t.anciens ?? [];
  if (!l.length) return null;
  return (
    <section className="space-y-2" aria-label={T("Anciens membres de l'équipe")}>
      <h3 className="text-lg font-extrabold">{T("Anciens membres de l'équipe")}</h3>
      <p className="text-sm text-gris">{T("Ils n'ont plus accès à votre espace. Leurs tickets, heures et documents restent dans l'historique.")}</p>
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {l.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
            <span><span className="font-semibold">{m.nom}</span> <span className="text-sm text-gris">· {ROLES[m.role as keyof typeof ROLES] ?? m.role}</span></span>
            <button type="button" onClick={() => confirm(T("Réintégrer {a} dans l'équipe ?", { a: m.nom })) && faire("modifier_membre", { p_membre: m.id, p_permissions: m.permissions, p_domicile: m.domicile, p_actif: true }, T("De retour dans l'équipe."))}
              className="min-h-11 shrink-0 font-semibold underline underline-offset-4">{T("Réintégrer")}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
