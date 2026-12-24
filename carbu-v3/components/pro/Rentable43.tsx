"use client";
// Paquet 43 : ce que rapporte vraiment le chantier. Facturé HT (factures et avoirs faits depuis le devis du chantier),
// moins les matériaux au prix d'achat, divisé par les heures pointées : le gain par heure travaillée.
import { t as T } from "@/lib/langue";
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
