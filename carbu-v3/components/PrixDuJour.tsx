"use client";

import { useEffect, useState } from "react";
import { nomPays } from "@/components/ChoixPays";
import { enPrixUnitaire } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import type { Sens, Tendance } from "@/lib/types";

/** Lit le prix moyen d'un pays ; null pendant le chargement, "panne" si le service ne répond pas. */
export function useTendance(pays: string): Tendance | "panne" | null {
  const [lu, setLu] = useState<{ pays: string; valeur: Tendance | "panne" } | null>(null);
  useEffect(() => {
    const arret = new AbortController();
    fetch(`/api/tendance?pays=${pays}`, { signal: arret.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((valeur: Tendance) => setLu({ pays, valeur }))
      .catch(() => {
        if (!arret.signal.aborted) setLu({ pays, valeur: "panne" });
      });
    return () => arret.abort();
  }, [pays]);
  return lu?.pays === pays ? lu.valeur : null;
}

function Fleche({ sens }: { sens: Sens }) {
  if (sens === "stable") return null;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-5 shrink-0 ${sens === "baisse" ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20V5M5 12l7-7 7 7" />
    </svg>
  );
}

const couleur = (s: Sens) => (s === "hausse" ? "text-perte" : s === "baisse" ? "text-gain" : "text-gris");

function Ligne({ nom, m, td }: { nom: string; m: Tendance["gazole"]; td: Tendance }) {
  if (!m) return null;
  const v = m.variation;
  const sens: Sens = v === null || Math.abs(v) < 0.5 ? "stable" : v > 0 ? "hausse" : "baisse";
  const pct = v === null ? "" : new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(Math.abs(v));
  return (
    <div className="flex-1">
      <p className="font-semibold">{nom}</p>
      <p dir="ltr" className="w-fit text-3xl leading-tight font-extrabold tabular-nums">{enPrixUnitaire(m.prix, td.devise, td.unite)}</p>
      {v !== null && (
        <p className={`flex items-center gap-1 font-semibold ${couleur(sens)}`}>
          <Fleche sens={sens} />
          {sens === "stable" ? t("Stable sur une semaine") : sens === "hausse" ? t("+{n} % en une semaine", { n: pct }) : t("-{n} % en une semaine", { n: pct })}
        </p>
      )}
    </div>
  );
}

const jour = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });

const CONSEILS: Record<Sens, string> = {
  hausse: "Le gazole pourrait augmenter dans les prochains jours. Si votre réservoir est bas, mieux vaut ne pas trop attendre.",
  baisse: "Le gazole pourrait baisser dans les prochains jours. Si vous le pouvez, attendez un peu avant de faire le plein.",
  stable: "Le gazole devrait peu bouger dans les prochains jours.",
};

export default function PrixDuJour({ pays, td }: { pays: string; td: Tendance | "panne" | null }) {
  const nom = nomPays(pays);
  const prix = td && td !== "panne" && (td.gazole || td.essence) ? td : null;
  const p = td && td !== "panne" ? td.perspective : null;
  const date = prix?.date ? new Date(`${prix.date}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long" }) : "";
  return (
    <section aria-label={t("Prix du jour")} className="rounded-xl bg-white p-4 text-asphalte">
      <h2 className="text-xl leading-snug font-extrabold">{t("Prix du carburant : {pays}", { pays: nom })}</h2>
      {td === null && <p role="status" className="mt-2 text-gris">{t("Recherche des prix…")}</p>}
      {td === "panne" && <p className="mt-2">{t("Le prix moyen n'a pas pu être chargé. Réessayez plus tard.")}</p>}
      {prix && (
        <>
          <p className="text-gris">{prix.fixe ? t("Prix fixé par l'État depuis le {date}", { date: jour(prix.date!) }) : prix.maximum ? t("Prix maximum fixé par l'État, {date}", { date }) : prix.quotidien ? t("Moyenne de toutes les stations, {date}", { date }) : t("Moyenne de la semaine, {date}", { date })}</p>
          <div className="mt-3 flex gap-4">
            <Ligne nom={t("Gazole")} m={prix.gazole} td={prix} />
            <Ligne nom={t("Essence")} m={prix.essence} td={prix} />
          </div>
          {prix.fixe && <p className="mt-2 text-sm text-gris">{t("Vérifié le {date}. Il a pu changer depuis : le prix affiché à la pompe fait foi.", { date: jour(prix.verifie!) })}</p>}
        </>
      )}
      {td && td !== "panne" && !prix && <p className="mt-2">{t("Le prix du carburant n'est pas disponible pour ce pays. Dans beaucoup de pays, l'État le fixe lui-même.")}</p>}
      {p && (
        <details className={`mt-3 border-s-8 ps-3 ${p.gazole === "hausse" ? "border-s-perte" : p.gazole === "baisse" ? "border-s-gain" : "border-s-gris"}`}>
          <summary className={`flex min-h-11 cursor-pointer items-center gap-1 text-lg font-extrabold ${couleur(p.gazole)}`}>
            <Fleche sens={p.gazole} />
            {p.gazole === "hausse" ? t("Hausse possible") : p.gazole === "baisse" ? t("Baisse possible") : t("Prix plutôt stables")}
            <span className="ms-2 text-base font-semibold text-route underline underline-offset-4">{t("En savoir plus")}</span>
          </summary>
          <p className="mt-1">{t(CONSEILS[p.gazole])}</p>
          <p className="mt-1 text-sm text-gris">
            {t("Indice calculé sur le prix de gros du gazole aux États-Unis au {date}. Ce n'est pas une certitude : les taxes et les décisions de chaque pays comptent aussi.", {
              date: new Date(`${p.date}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long" }),
            })}
          </p>
        </details>
      )}
    </section>
  );
}
