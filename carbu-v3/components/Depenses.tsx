"use client";

import Partager from "@/components/Partager";
import Tiroir from "@/components/Tiroir";
import { type FormEvent, useState } from "react";
import type { Plein } from "@/components/Carnet";
import { enDecimal, enEuros, lireNombre, symbole } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";

export interface Depense {
  id: number;
  date: string; // AAAA-MM-JJ
  type: string;
  montant: number;
  devise: string;
}

export const TYPES_DEPENSE = ["Péage", "Stationnement", "Recharge électrique", "Entretien et réparation", "Assurance", "Amende", "Lavage", "Autre"];
const AUCUNE: Depense[] = [];
const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

/** Total par type pour un mois, du plus cher au moins cher, carburant compris. Une seule monnaie. */
export function parType(depenses: Depense[], pleins: Plein[], mois: string, devise: string): [string, number][] {
  const sommes = new Map<string, number>();
  const ajouter = (type: string, n: number) => sommes.set(type, (sommes.get(type) ?? 0) + n);
  for (const p of pleins) if (p.date.startsWith(mois) && (p.devise ?? "EUR") === devise) ajouter("Carburant", p.litres * p.prix);
  for (const d of depenses) if (d.date.startsWith(mois) && d.devise === devise) ajouter(d.type, d.montant);
  return [...sommes].sort((a, b) => b[1] - a[1]);
}

/** Toutes les dépenses de la voiture, avec un budget par mois. Tout reste sur le téléphone. */
export default function Depenses({ pleins, devise, aujourdhui }: { pleins: Plein[]; devise: string; aujourdhui: string }) {
  const [depenses, setDepenses] = useStocke<Depense[]>("depenses", AUCUNE);
  const [budget, setBudget] = useStocke<number>("budget", 0);
  const [type, setType] = useState(TYPES_DEPENSE[0]);
  const [montant, setMontant] = useState("");
  const [date, setDate] = useState(aujourdhui);
  const [saisie, setSaisie] = useState<string | null>(null);
  const [erreur, setErreur] = useState(false);

  const mois = aujourdhui.slice(0, 7);
  const lignes = parType(depenses, pleins, mois, devise);
  const total = lignes.reduce((s, [, n]) => s + n, 0);
  const part = budget > 0 ? (total / budget) * 100 : 0;

  function ajouter(e: FormEvent) {
    e.preventDefault();
    const m = lireNombre(montant);
    if (!(m > 0 && m < 100_000_000) || !date) return setErreur(true);
    setErreur(false);
    setDepenses([{ id: Date.now(), date, type, montant: m, devise }, ...depenses].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
    setMontant("");
  }

  return (
    <Tiroir titre={t("Toutes vos dépenses")}>
      <div className="mt-3 rounded-lg bg-white p-4">
        <p className="first-letter:uppercase">{new Date(`${mois}-15T12:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" })}</p>
        <p className="text-3xl leading-tight font-extrabold tabular-nums">{enEuros(total, devise)}</p>
        {budget > 0 && (
          <div className="mt-2">
            <div className="h-3 overflow-hidden rounded-full bg-brume" aria-hidden="true">
              <div className={`h-full ${part > 100 ? "bg-perte" : "bg-gain"}`} style={{ width: `${Math.min(100, part)}%` }} />
            </div>
            <p className={`mt-1 font-semibold ${part > 100 ? "text-perte" : part >= 80 ? "" : "text-gain"}`}>
              {part > 100
                ? t("Budget dépassé de {montant}", { montant: enEuros(total - budget, devise) })
                : t("Il vous reste {montant} ce mois-ci", { montant: enEuros(budget - total, devise) })}
            </p>
          </div>
        )}
        {lignes.length > 0 && (
          <ul className="mt-3">
            {lignes.map(([nom, n]) => (
              <li key={nom} className="flex justify-between gap-3 border-t border-trait py-1.5">
                <span>{t(nom)}</span>
                <span className="tabular-nums">
                  {enEuros(n, devise)} <span className="text-gris">({enDecimal(Math.round((n / total) * 100))} %)</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {total > 0 && (
          <Partager
            nom={t("Partager mes dépenses")}
            texte={() => [`${new Date(`${mois}-15T12:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" })} : ${enEuros(total, devise)}`, ...lignes.map(([nom, n]) => `${t(nom)} : ${enEuros(n, devise)}`)]}
          />
        )}
        <label className="mt-3 block">
          {t("Budget par mois")} ({symbole(devise)})
          <input
            className={champ}
            inputMode="decimal"
            autoComplete="off"
            placeholder={t("Facultatif")}
            value={saisie ?? (budget ? String(budget).replace(".", ",") : "")}
            onChange={(e) => {
              setSaisie(e.currentTarget.value);
              const n = lireNombre(e.currentTarget.value);
              setBudget(n > 0 && n < 100_000_000 ? n : 0);
            }}
            onBlur={() => setSaisie(null)}
          />
        </label>
      </div>

      <form onSubmit={ajouter} noValidate className="mt-4 grid grid-cols-2 gap-3">
        <label className="col-span-2">
          {t("Type de dépense")}
          <select className={champ} value={type} onChange={(e) => setType(e.currentTarget.value)}>
            {TYPES_DEPENSE.map((x) => (
              <option key={x} value={x}>{t(x)}</option>
            ))}
          </select>
        </label>
        <label>
          {t("Montant")} ({symbole(devise)})
          <input className={champ} inputMode="decimal" autoComplete="off" value={montant} onChange={(e) => setMontant(e.currentTarget.value)} />
        </label>
        <label>
          {t("Date")}
          <input className={champ} type="date" max={aujourdhui} value={date} onChange={(e) => setDate(e.currentTarget.value)} />
        </label>
        {erreur && <p role="alert" className="col-span-2 text-perte">{t("Indiquez le montant et la date.")}</p>}
        <button type="submit" className="col-span-2 h-12 rounded-lg bg-route font-semibold text-white">{t("Ajouter cette dépense")}</button>
      </form>

      {depenses.length > 0 && (
        <ul className="mt-3 divide-y divide-trait rounded-lg border border-trait bg-white">
          {depenses.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-1 ps-4">
              <p className="flex-1">
                <span className="font-semibold">{t(d.type)}</span>
                <span className="block text-sm text-gris">{new Date(`${d.date}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })}</span>
              </p>
              <p className="font-semibold tabular-nums">{enEuros(d.montant, d.devise)}</p>
              <button
                type="button"
                aria-label={t("Supprimer la dépense du {date}", { date: d.date })}
                onClick={() => confirm(t("Supprimer cette dépense ?")) && setDepenses(depenses.filter((x) => x.id !== d.id))}
                className="grid size-11 place-items-center text-2xl text-gris"
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Tiroir>
  );
}
