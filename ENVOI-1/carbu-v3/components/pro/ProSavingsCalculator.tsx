"use client";

import { useState } from "react";
import { BUDGET, economiesPro, HYPOTHESES as H, VEHICULES } from "@/lib/economies-pro";
import { locale, t } from "@/lib/langue";

const euros = (n: number) => new Intl.NumberFormat(locale(), { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

function Curseur({ id, nom, valeur, affiche, min, max, pas = 1, changer }: { id: string; nom: string; valeur: number; affiche: string; min: number; max: number; pas?: number; changer: (n: number) => void }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id}>{nom}</label>
        <output htmlFor={id} className="text-2xl font-extrabold whitespace-nowrap tabular-nums">{affiche}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={pas} value={valeur} aria-valuetext={affiche} onChange={(e) => changer(Number(e.currentTarget.value))} className="mt-2 h-11 w-full cursor-pointer accent-route" />
    </div>
  );
}

const BENEFICES: [titre: string, texte: string, trace: string][] = [
  ["TVA récupérée", "Le ticket est pris en photo à la pompe, puis exporté vers Excel pour le comptable.", "M6 2.5h12v19l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
  ["Le bon conducteur désigné", "Chaque prise de véhicule est datée. Une société qui ne désigne pas le conducteur risque 675 € d'amende.", "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"],
  ["Alerte plein anormal", "Plus de litres que le réservoir, deux pleins trop proches : le ticket est marqué à vérifier.", "M12 3 2.5 20h19zM12 10v4.5M12 17.2v.1"],
  ["Rappels d'entretien", "En kilomètres ou en date, pour éviter la panne et la casse moteur.", "M14.5 6.5a4 4 0 0 0 5 5L11 20a2.5 2.5 0 0 1-3.5-3.5zM14.5 6.5 17 4"],
  ["Coût par véhicule", "Le rapport du mois montre ce que chaque véhicule dépense en carburant.", "M4 20V10M10 20V4M16 20v-7M21 20H3"],
];

/** Simulateur d'économies de l'Espace Pro. `essayer` : ce que fait le bouton ; `note` : précision sous le bouton. */
export default function ProSavingsCalculator({ essayer, note }: { essayer: (() => void) | string; note?: string }) {
  const [vehicules, setVehicules] = useState(VEHICULES.defaut);
  const [budget, setBudget] = useState(BUDGET.defaut);
  const e = economiesPro(vehicules, budget);
  const lignes: [string, number, string][] = [
    [t("À la pompe"), e.pompe, t("{part} % de moins en allant à une station moins chère à moins de 3 km, hors autoroute.", { part: H.partPompe * 100 })],
    [t("TVA récupérée"), e.tva, t("Un ticket de 60 € perdu tous les 2 mois par véhicule, soit {n} € de TVA à chaque fois.", { n: H.tvaParTicket })],
    [t("Amendes évitées"), e.amendes, t("{n} € par an et par tranche de {tranche} véhicules, grâce au conducteur désigné.", { n: H.amendesParTranche, tranche: H.tranche })],
  ];
  const appel = "flex min-h-14 w-full items-center justify-center rounded-lg bg-signal px-4 text-center text-lg font-extrabold text-asphalte active:brightness-95";
  return (
    <section aria-labelledby="simulateur" className="space-y-5">
      <h2 id="simulateur" className="text-2xl leading-tight font-extrabold">{t("Combien votre entreprise peut économiser")}</h2>
      <div className="space-y-3 rounded-xl border border-trait bg-white p-4">
        <Curseur id="nb-vehicules" nom={t("Nombre de véhicules")} valeur={vehicules} affiche={String(vehicules)} min={VEHICULES.min} max={VEHICULES.max} changer={setVehicules} />
        <Curseur id="budget-vehicule" nom={t("Carburant par véhicule et par mois")} valeur={budget} affiche={euros(budget)} min={BUDGET.min} max={BUDGET.max} pas={BUDGET.pas} changer={setBudget} />
        <div aria-live="polite" className="border-t border-trait pt-3">
          <p>{t("Jusqu'à environ")}</p>
          <p className="text-5xl leading-none font-extrabold text-gain tabular-nums">{euros(e.total)}</p>
          <p className="mt-1 text-lg font-semibold">{t("d'économies par an")}</p>
        </div>
        <dl className="divide-y divide-trait">
          {lignes.map(([nom, montant, pourquoi]) => (
            <div key={nom} className="py-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="font-semibold">{nom}</dt>
                <dd className="text-2xl font-extrabold text-gain tabular-nums">{euros(montant)}</dd>
              </div>
              <dd className="text-sm text-gris">{pourquoi}</dd>
            </div>
          ))}
        </dl>
      </div>
      <ul className="space-y-4">
        {BENEFICES.map(([titre, texte, trace]) => (
          <li key={titre} className="flex gap-4">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="mt-0.5 size-8 shrink-0 text-gain" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={trace} />
            </svg>
            <div>
              <h3 className="text-lg leading-snug font-semibold">{t(titre)}</h3>
              <p>{t(texte)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div>
        {typeof essayer === "string" ? (
          <a className={appel} href={essayer}>{t("Tester l'Espace Pro gratuitement")}</a>
        ) : (
          <button type="button" className={appel} onClick={essayer}>{t("Tester l'Espace Pro gratuitement")}</button>
        )}
        {note && <p className="mt-2 font-semibold">{note}</p>}
        <p className="mt-2 text-sm text-gris">
          {t("Estimations moyennes, pas une promesse : le résultat dépend de vos trajets et de vos stations. La TVA du carburant se récupère en totalité sur un utilitaire et à 80 % sur une voiture. Aucun suivi GPS des salariés.")}
        </p>
      </div>
    </section>
  );
}
