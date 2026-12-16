"use client";

import { type FormEvent, useState } from "react";
import { enDecimal, enEuros, lireNombre } from "@/lib/format";
import { useStocke } from "@/lib/stockage";

export interface Brouillon {
  prix: number;
  litres?: number;
  lieu?: string;
}

export interface Plein {
  id: number;
  date: string; // AAAA-MM-JJ
  litres: number;
  prix: number; // €/L
  km: number | null; // compteur
  lieu: string;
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
  const litres = releves.slice(1).reduce((t, p) => t + p.litres, 0);
  return (litres / distance) * 100;
}

const versTexte = (n?: number) => (n === undefined ? "" : String(n).replace(".", ","));
const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

export default function Carnet({ brouillon, oublierBrouillon }: { brouillon: Brouillon | null; oublierBrouillon: () => void }) {
  const [pleins, setPleins] = useStocke<Plein[]>("pleins", AUCUN);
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
      ? "Indiquez la date du plein."
      : !(l > 0 && l <= 300)
        ? "Indiquez le nombre de litres, entre 1 et 300."
        : !(p > 0.2 && p < 5)
          ? "Indiquez le prix au litre, par exemple 1,649."
          : k !== null && !(k >= 0 && k < 2_000_000)
            ? "Le kilométrage doit être un nombre."
            : null;
    if (refus) return setMessage({ texte: refus, erreur: true });
    const plein: Plein = { id: Date.now(), date, litres: l, prix: p, km: k, lieu: brouillon?.lieu ?? "" };
    setPleins([...pleins, plein].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id));
    setLitres("");
    setPrix("");
    setKm("");
    oublierBrouillon();
    setMessage({ texte: `Plein enregistré : ${enEuros(l * p)}.`, erreur: false });
  }

  const annee = String(new Date().getFullYear());
  const depense = pleins.filter((p) => p.date.startsWith(annee)).reduce((t, p) => t + p.litres * p.prix, 0);
  const conso = consoMoyenne(pleins);

  return (
    <section className="space-y-5 px-4 py-5">
      <div>
        <h2 className="text-xl font-extrabold">Noter un plein</h2>
        {brouillon?.lieu && <p className="mt-1">{brouillon.lieu}</p>}
        <form onSubmit={enregistrer} noValidate className="mt-3 grid grid-cols-2 gap-3">
          <label>
            Litres
            <input className={champ} inputMode="decimal" autoComplete="off" value={litres} onChange={(e) => setLitres(e.currentTarget.value)} />
          </label>
          <label>
            Prix au litre
            <input className={champ} inputMode="decimal" autoComplete="off" value={prix} onChange={(e) => setPrix(e.currentTarget.value)} />
          </label>
          <label>
            Date
            <input className={champ} type="date" max={aujourdhui()} value={date} onChange={(e) => setDate(e.currentTarget.value)} />
          </label>
          <label>
            Compteur (facultatif)
            <input className={champ} inputMode="numeric" autoComplete="off" placeholder="en km" value={km} onChange={(e) => setKm(e.currentTarget.value)} />
          </label>
          <button type="submit" className="col-span-2 h-12 rounded-lg bg-route font-semibold text-white">
            Enregistrer ce plein
          </button>
        </form>
        <p role="status" className={`mt-2 ${message?.erreur ? "text-perte" : "font-semibold text-gain"}`}>
          {message?.texte}
        </p>
      </div>

      {pleins.length > 0 && (
        <div>
          <h2 className="text-xl font-extrabold">Vos pleins</h2>
          <p className="mt-1">
            {enEuros(depense)} dépensés en {annee}.{" "}
            {conso !== null
              ? `Consommation moyenne : ${enDecimal(conso)} L/100 km.`
              : "Notez le compteur à chaque plein pour connaître votre consommation."}
          </p>
          <ul className="mt-3 divide-y divide-trait rounded-lg border border-trait bg-white">
            {pleins.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 pl-4">
                <div className="flex-1">
                  <p className="font-semibold">
                    {new Date(p.date + "T12:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                    {p.lieu && `, ${p.lieu}`}
                  </p>
                  <p className="text-sm text-gris">
                    {enDecimal(p.litres)} L à {p.prix.toFixed(3).replace(".", ",")} €{p.km !== null && `, ${p.km.toLocaleString("fr-FR")} km`}
                  </p>
                </div>
                <p className="font-semibold tabular-nums">{enEuros(p.litres * p.prix)}</p>
                <button
                  type="button"
                  aria-label={`Supprimer le plein du ${p.date}`}
                  onClick={() => {
                    if (confirm("Supprimer ce plein ?")) setPleins(pleins.filter((x) => x.id !== p.id));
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
    </section>
  );
}
