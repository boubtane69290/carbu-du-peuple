"use client";

import { useState } from "react";
import { Bouton, dateHeure, enKmPro, entier, Formulaire, Texte } from "@/components/pro/ui";
import { lireNombre } from "@/lib/format";
import { argent, avecSigne, lireArgent } from "@/lib/monnaie-pro";
import type { PropsPro, Ticket } from "@/lib/pro";
import { locale, t as T } from "@/lib/langue";

/** Correction d'un ticket : l'ancienne valeur, l'auteur et l'heure restent visibles. */
export default function Corriger({ x, faire }: { x: Ticket; faire: PropsPro["faire"] }) {
  const virgule = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));
  const [ouvert, setOuvert] = useState(false);
  const [litres, setLitres] = useState(virgule(x.litres));
  const [montant, setMontant] = useState(virgule(x.montant));
  const [km, setKm] = useState(virgule(x.km));
  return (
    <>
      {x.corrections.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">{T("Corrigé {a} fois", { a: x.corrections.length })}</summary>
          <ul className="text-sm text-gris">
            {x.corrections.map((c, i) => (
              <li key={i}>{T("{a}, par {b}. Avant : {c} L, {d}{e}", { a: dateHeure(c.quand), b: c.par, c: c.litres.toLocaleString(locale()), d: argent(c.montant), e: (c.km !== null && `, ${enKmPro(c.km)}`) || "" })}</li>
            ))}
          </ul>
        </details>
      )}
      {ouvert ? (
        <Formulaire
          bouton={T("Enregistrer la correction")}
          annuler={() => setOuvert(false)}
          envoyer={async () => {
            const [l, m] = [lireNombre(litres), lireArgent(montant)];
            if (!(l > 0)) return T("Indiquez le nombre de litres.");
            if (!(m > 0)) return T("Indiquez le montant payé.");
            if (km.trim() && entier(km) === null) return T("Le kilométrage doit être un nombre.");
            if (await faire("corriger_ticket", { p_ticket: x.id, p_litres: l, p_montant: m, p_km: entier(km) }, T("Ticket corrigé."))) setOuvert(false);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={T("Quantité corrigée")} inputMode="decimal" valeur={litres} changer={setLitres} />
            <Texte nom={avecSigne(T("Montant corrigé (€)"))} inputMode="decimal" valeur={montant} changer={setMontant} />
          </div>
          <Texte nom={T("Kilométrage corrigé")} inputMode="numeric" valeur={km} changer={setKm} />
        </Formulaire>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Corriger ce ticket")}</Bouton>
      )}
    </>
  );
}
