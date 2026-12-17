"use client";

import { type FormEvent, useState } from "react";
import Depenses from "@/components/Depenses";
import LireTicket from "@/components/LireTicket";
import Rappels from "@/components/Rappels";
import Economies from "@/components/Economies";
import type { Reference } from "@/lib/economies";
import { enDecimal, enEuros, lireNombre, prixLitre, symbole } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { deviseDe } from "@/lib/pays";
import { usePays } from "@/lib/ou";
import { useStocke } from "@/lib/stockage";

export interface Brouillon {
  prix: number;
  devise?: string;
  litres?: number;
  lieu?: string;
  ref?: Reference;
}

export interface Plein {
  id: number;
  date: string; // AAAA-MM-JJ
  litres: number;
  prix: number; // €/L
  km: number | null; // compteur
  lieu: string;
  devise?: string; // absente sur les anciens pleins : euro
  ref?: Reference; // absente si le plein n'a pas été noté depuis une station
}

const AUCUN: Plein[] = [];

function aujourdhui() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Consommation moyenne entre le premier et le dernier relevé du compteur. */
export function consoMoyenne(pleins: Plein[]): number | null {
  const releves = pleins.filter((p) => p.km !== null).sort((a, b) => a.km! - b.km!);
  if (releves.length < 2) return null;
  const distance = releves[releves.length - 1].km! - releves[0].km!;
  if (distance < 50) return null;
  const litres = releves.slice(1).reduce((s, p) => s + p.litres, 0);
  return (litres / distance) * 100;
}

const versTexte = (n?: number) => (n === undefined ? "" : String(n).replace(".", ","));
const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

export default function Carnet({ brouillon, oublierBrouillon }: { brouillon: Brouillon | null; oublierBrouillon: () => void }) {
  const [pleins, setPleins] = useStocke<Plein[]>("pleins", AUCUN);
  const [pays] = usePays();
  const devise = brouillon?.devise ?? deviseDe(pays);
  const [date, setDate] = useState(aujourdhui);
  const [litres, setLitres] = useState(versTexte(brouillon?.litres));
  const [prix, setPrix] = useState(versTexte(brouillon?.prix));
  const [km, setKm] = useState("");
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  function enregistrer(e: FormEvent) {
    e.preventDefault();
    const l = lireNombre(litres);
    const p = lireNombre(prix);
    const k = km.trim() ? lireNombre(km) : null;
    const refus = !date
      ? t("Indiquez la date du plein.")
      : !(l > 0 && l <= 1500)
        ? t("Indiquez le nombre de litres, entre 1 et 1500.")
        : !(p > 0.01 && p < 200_000) || (devise === "EUR" && !(p > 0.2 && p < 5))
          ? t("Indiquez le prix au litre, par exemple 1,649.")
          : k !== null && !(k >= 0 && k < 2_000_000)
            ? t("Le kilométrage doit être un nombre.")
            : null;
    if (refus) return setMessage({ texte: refus, erreur: true });
    const plein: Plein = { id: Date.now(), date, litres: l, prix: p, km: k, lieu: brouillon?.lieu ?? "", devise, ...(brouillon?.ref ? { ref: brouillon.ref } : {}) };
    setPleins([...pleins, plein].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
    setLitres("");
    setPrix("");
    setKm("");
    oublierBrouillon();
    setMessage({ texte: t("Plein enregistré : {montant}.", { montant: enEuros(l * p, devise) }), erreur: false });
  }

  const annee = String(new Date().getFullYear());
  // Un total par monnaie : on n'additionne pas des euros et des dirhams.
  const totaux = new Map<string, number>();
  for (const p of pleins) if (p.date.startsWith(annee)) totaux.set(p.devise ?? "EUR", (totaux.get(p.devise ?? "EUR") ?? 0) + p.litres * p.prix);
  const depense = [...totaux].map(([d, total]) => enEuros(total, d)).join(" + ") || enEuros(0, devise);
  const conso = consoMoyenne(pleins);
  const compteur = pleins.reduce<number | null>((m, p) => (p.km !== null && (m === null || p.km > m) ? p.km : m), null);

  return (
    <section className="space-y-5 px-4 py-5">
      <Economies pleins={pleins} devise={devise} />
      <div>
        <h2 className="text-xl font-extrabold">{t("Noter un plein")}</h2>
        {brouillon?.lieu && <p className="mt-1">{brouillon.lieu}</p>}
        <div className="mt-3">
          <LireTicket
            lu={(r) => {
              if (r.litres) setLitres(versTexte(r.litres));
              const p = r.prix ?? (r.litres && r.montant ? Math.round((r.montant / r.litres) * 1000) / 1000 : undefined);
              if (p) setPrix(versTexte(p));
              if (r.quand) setDate(r.quand.slice(0, 10));
            }}
          />
        </div>
        <form onSubmit={enregistrer} noValidate className="mt-3 grid grid-cols-2 gap-3">
          <label>
            {t("Litres")}
            <input className={champ} inputMode="decimal" autoComplete="off" value={litres} onChange={(e) => setLitres(e.currentTarget.value)} />
          </label>
          <label>
            {t("Prix au litre")} ({symbole(devise)})
            <input className={champ} inputMode="decimal" autoComplete="off" value={prix} onChange={(e) => setPrix(e.currentTarget.value)} />
          </label>
          <label>
            {t("Date")}
            <input className={champ} type="date" max={aujourdhui()} value={date} onChange={(e) => setDate(e.currentTarget.value)} />
          </label>
          <label>
            {t("Compteur (facultatif)")}
            <input className={champ} inputMode="numeric" autoComplete="off" placeholder={t("en km")} value={km} onChange={(e) => setKm(e.currentTarget.value)} />
          </label>
          <button type="submit" className="col-span-2 h-12 rounded-lg bg-route font-semibold text-white">
            {t("Enregistrer ce plein")}
          </button>
        </form>
        <p role="status" className={`mt-2 ${message?.erreur ? "text-perte" : "font-semibold text-gain"}`}>
          {message?.texte}
        </p>
      </div>

      {pleins.length > 0 && (
        <div>
          <h2 className="text-xl font-extrabold">{t("Vos pleins")}</h2>
          <p className="mt-1">
            {t("{montant} dépensés en {annee}.", { montant: depense, annee })}{" "}
            {conso !== null
              ? t("Consommation moyenne : {n} L/100 km.", { n: enDecimal(conso) })
              : t("Notez le compteur à chaque plein pour connaître votre consommation.")}
          </p>
          <ul className="mt-3 divide-y divide-trait rounded-lg border border-trait bg-white">
            {pleins.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 ps-4">
                <div className="flex-1">
                  <p className="font-semibold">
                    {new Date(p.date + "T12:00").toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })}
                    {p.lieu && `, ${p.lieu}`}
                  </p>
                  <p className="text-sm text-gris">
                    {t("{litres} L à {prix}", { litres: enDecimal(p.litres), prix: `${prixLitre(p.prix)} ${symbole(p.devise ?? "EUR")}` })}{p.km !== null && `, ${t("{n} km", { n: p.km.toLocaleString(locale()) })}`}
                  </p>
                </div>
                <p className="font-semibold tabular-nums">{enEuros(p.litres * p.prix, p.devise)}</p>
                <button
                  type="button"
                  aria-label={t("Supprimer le plein du {date}", { date: p.date })}
                  onClick={() => {
                    if (confirm(t("Supprimer ce plein ?"))) setPleins(pleins.filter((x) => x.id !== p.id));
                  }}
                  className="grid size-11 place-items-center text-2xl text-gris"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Depenses pleins={pleins} devise={devise} aujourdhui={aujourdhui()} />

      <Rappels compteur={compteur} />
    </section>
  );
}
