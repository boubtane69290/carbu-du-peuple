"use client";
// Paquet 43 : ce que rapporte vraiment le chantier. Facturé HT (factures et avoirs faits depuis le devis du chantier),
// moins les matériaux au prix d'achat, divisé par les heures pointées : le gain par heure travaillée.
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import type { Projet, Tableau } from "@/lib/pro";

export function rentabilite(t: Tableau, p: Projet) {
  const ventes = t.ventes ?? [];
  const devis = ventes.filter((v) => v.type === "devis" && v.projet === p.id).map((v) => v.id);
  const docs = ventes.filter((v) => v.type !== "devis" && v.statut !== "brouillon" && v.source && devis.includes(v.source));
  const facture = docs.reduce((a, v) => a + (v.type === "avoir" ? -1 : 1) * Math.abs(Number(v.ht) || 0), 0);
  const achats = (t.elements ?? []).filter((e) => e.projet === p.id && e.sorte === "materiau").reduce((a, e) => a + (Number(e.prix_ht) || 0) * (Number(e.quantite) || 1), 0);
  const heures = (p.passe_min ?? 0) / 60;
  return { facture, achats, heures, marge: facture - achats, parHeure: heures >= 0.25 ? (facture - achats) / heures : null, nb: docs.length };
}

export function Rentabilite({ t, p }: { t: Tableau; p: Projet }) {
  const r = rentabilite(t, p);
  if (!r.nb) return null;
  return (
    <div className="space-y-1 rounded-lg bg-brume p-3">
      <p className="font-extrabold">{T("Ce que rapporte ce chantier")}</p>
      <p className="flex justify-between gap-2"><span>{T("Facturé HT")}</span><span>{argent(r.facture)}</span></p>
      <p className="flex justify-between gap-2"><span>{T("Matériaux (prix d'achat)")}</span><span>− {argent(r.achats)}</span></p>
      <p className="flex justify-between gap-2 font-semibold"><span>{T("Reste pour le travail")}</span><span>{argent(r.marge)}</span></p>
      {r.parHeure !== null ? (
        <p className={`flex justify-between gap-2 border-t border-trait pt-1 text-lg font-extrabold ${r.parHeure < 0 ? "text-perte" : ""}`}>
          <span>{T("Gagné par heure travaillée")}</span><span>{argent(r.parHeure)}</span>
        </p>
      ) : <p className="text-sm text-gris">{T("Pointez les heures sur ce chantier pour voir ce que vous gagnez par heure.")}</p>}
      <p className="text-xs text-gris">{T("Avant les charges et l'essence. Les matériaux sans prix d'achat ne sont pas comptés.")}</p>
    </div>
  );
}

/** Paquet 44 : tous les chantiers côte à côte, du plus rentable au moins rentable (par heure travaillée). */
export function ChantiersRentables({ t }: { t: Tableau }) {
  const l = t.projets.map((p) => ({ p, r: rentabilite(t, p) })).filter((x) => x.r.nb && x.r.parHeure !== null).sort((a, b) => b.r.parHeure! - a.r.parHeure!);
  if (l.length < 1) return null;
  const moyenne = l.reduce((a, x) => a + x.r.marge, 0) / Math.max(0.25, l.reduce((a, x) => a + x.r.heures, 0));
  return (
    <div className="space-y-2">
      <h3 className="font-extrabold">{T("Gagné par heure, chantier par chantier")}</h3>
      <ol className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {l.slice(0, 20).map(({ p, r }) => (
          <li key={p.id} className="flex items-baseline justify-between gap-3 px-3 py-2">
            <span className="min-w-0 wrap-anywhere">{p.nom}<span className="block text-sm text-gris">{T("{a} h pointées · {b} pour le travail", { a: r.heures.toLocaleString(locale(), { maximumFractionDigits: 1 }), b: argent(r.marge) })}</span></span>
            <span className={`shrink-0 font-semibold ${r.parHeure! < moyenne * 0.7 ? "text-perte" : ""}`}>{argent(r.parHeure!)}</span>
          </li>
        ))}
      </ol>
      <p className="text-sm">{T("En moyenne : {a} par heure. En rouge : bien en dessous de la moyenne, à revoir dans vos prix.", { a: argent(moyenne) })}</p>
    </div>
  );
}
