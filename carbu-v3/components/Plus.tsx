"use client";

import Link from "next/link";
import { useState } from "react";
import { t } from "@/lib/langue";

export type Cible = "stations" | "favoris" | "carnet" | "auto" | "plus";
// [nom, onglet, étapes à ouvrir, vue de « Mon véhicule »]
type Entree = [string, Cible, string[], string?];

const FAMILLES: [string, Entree[]][] = [
  ["Carburant et recharge", [
    ["Stations autour de moi", "stations", ["Autour de moi"]],
    ["Sur mon trajet", "stations", ["Sur mon trajet"]],
    ["Mes stations favorites", "favoris", []],
  ]],
  ["Mes dépenses", [
    ["Noter un plein", "carnet", ["Noter un plein"]],
    ["Vos pleins", "carnet", ["Vos pleins"]],
    ["Calculs", "auto", ["Calculs"]],
  ]],
  ["Ma voiture", [
    ["Que prend votre voiture ?", "auto", ["?Mon véhicule", "Que prend votre voiture ?"]],
    ["Combien consomme votre voiture ?", "auto", ["?Mon véhicule", "Combien consomme votre voiture ?"]],
    ["Entretien de la voiture", "auto", ["?Mon véhicule", "Entretien de la voiture"]],
    ["Fiche", "auto", ["Fiche"]],
    ["Coffre-fort : mes papiers", "auto", ["?Mon véhicule", "Coffre-fort : mes papiers"]],
  ]],
  ["En cas de souci", [
    ["Voiture en panne ?", "auto", ["?Mon véhicule", "Voiture en panne ?"]],
    ["Un garage ou un service près de vous", "auto", ["?Mon véhicule", "Un garage ou un service près de vous"]],
    ["Votre voiture est-elle rappelée ?", "auto", ["?Mon véhicule", "Votre voiture est-elle rappelée ?"]],
  ]],
  ["Au quotidien", [
    ["Où est garée ma voiture ?", "auto", ["?Mon véhicule", "Où est garée ma voiture ?"]],
    ["J'ai prêté ma voiture", "auto", ["?Mon véhicule", "J'ai prêté ma voiture"]],
    ["Mes cartes de fidélité", "auto", ["?Mon véhicule", "Mes cartes de fidélité"]],
  ]],
  ["Réglages et aide", [
    ["Langue", "plus", ["Langue"]],
    ["Affichage", "plus", ["Affichage"]],
    ["Vos données", "plus", ["Vos données"]],
    ["D'où viennent les informations", "plus", ["D'où viennent les informations"]],
  ]],
];

export default function Plus({ aller }: { aller: (o: Cible, etapes: string[], vue?: string) => void }) {
  const [cherche, setCherche] = useState("");
  const q = cherche.trim().toLowerCase();
  const familles = FAMILLES.map(([f, l]) => [f, l.filter(([n]) => !q || t(n).toLowerCase().includes(q) || t(f).toLowerCase().includes(q))] as const).filter(([, l]) => l.length);
  return (
    <div className="space-y-3 px-3 pt-4">
      <label className="block">
        <span className="sr-only">{t("Chercher une rubrique")}</span>
        <input type="search" value={cherche} onChange={(e) => setCherche(e.currentTarget.value)} placeholder={t("Chercher une rubrique")} className="min-h-12 w-full rounded-lg border border-gris/60 bg-white px-3 text-lg" />
      </label>
      {familles.map(([f, l]) => (
        <section key={f} className="rounded-lg bg-white p-3">
          <h2 className="px-1 pb-1 text-base font-extrabold text-gris">{t(f)}</h2>
          <ul className="divide-y divide-trait">
            {l.map(([n, o, e, v]) => (
              <li key={n}>
                <button type="button" onClick={() => aller(o, e, v)} className="flex min-h-12 w-full items-center justify-between gap-3 px-1 text-start text-lg font-semibold">
                  <span className="min-w-0 wrap-anywhere">{t(n)}</span>
                  <span aria-hidden="true" className="text-route">›</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!q && (
        <section className="rounded-lg bg-white p-3">
          <h2 className="px-1 pb-1 text-base font-extrabold text-gris">{t("Autres pages")}</h2>
          <div className="grid grid-cols-2 gap-2">
            <Link href="/" className="flex min-h-12 items-center justify-center rounded-lg border-2 border-gris/40 px-2 text-center font-semibold">{t("Accueil")}</Link>
            <Link href="/pro" className="flex min-h-12 items-center justify-center rounded-lg border-2 border-gris/40 px-2 text-center font-semibold">{t("Espace Pro")}</Link>
          </div>
        </section>
      )}
      {familles.length === 0 && <p className="px-1 text-lg">{t("Aucune rubrique ne correspond.")}</p>}
    </div>
  );
}
