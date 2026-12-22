"use client";
// « Combien voulez-vous mettre ? » : le plein, 20, 30, 50 € ou un autre montant, et la station la plus avantageuse pour chacun.
import { useState } from "react";
import { enDecimal, enEuros, lireNombre } from "@/lib/format";
import { locale, t } from "@/lib/langue";

export interface LigneMontant {
  nom: string;
  litres: number;
  net: number;
  reference: boolean; // la station de comparaison elle-même
}

export const MONTANTS = [20, 30, 50];

export default function ChoixMontant({ montant, changer, devise, ligne, face }: { montant: number; changer: (m: number) => void; devise: string; ligne: (m: number) => LigneMontant | null; face: string }) {
  const [autre, setAutre] = useState("");
  const somme = (n: number) => new Intl.NumberFormat(locale(), { style: "currency", currency: devise, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(n);
  const choix = [...new Set([...MONTANTS, ...(montant > 0 && !MONTANTS.includes(montant) ? [montant] : [])])].sort((a, b) => a - b);
  const rangee = (m: number) => {
    const l = ligne(m);
    if (!l) return null;
    return (
      <li key={m} className={`flex flex-wrap justify-between gap-x-3 rounded-lg px-3 py-2 ${m === montant ? "bg-route/10 font-semibold" : ""}`}>
        <span>{t("{a} : {b}", { a: m > 0 ? t("Pour {a}", { a: somme(m) }) : t("Pour un plein"), b: l.nom })}</span>
        <span>
          {t("{l} L", { l: enDecimal(Math.round(l.litres * 10) / 10) })}
          {l.reference ? ` · ${face}` : Math.abs(l.net) >= 0.01 ? ` · ${t(l.net > 0 ? "vous gagnez {montant}" : "vous perdez {montant}", { montant: enEuros(Math.abs(l.net), devise) })}` : ""}
        </span>
      </li>
    );
  };
  return (
    <div className="rounded-lg bg-white p-4">
      <h3 className="font-semibold">{t("Combien voulez-vous mettre ?")}</h3>
      <div className="mt-2 flex flex-wrap gap-2">
        {[0, ...MONTANTS].map((m) => (
          <button key={m} type="button" aria-pressed={montant === m} onClick={() => { changer(m); setAutre(""); }} className={`min-h-11 rounded-3xl border-2 px-4 font-semibold ${montant === m ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`}>
            {m === 0 ? t("Le plein") : somme(m)}
          </button>
        ))}
        <label className="flex items-center gap-2">
          <span className="sr-only">{t("Autre montant")}</span>
          <input inputMode="decimal" placeholder={t("Autre montant")} value={autre} onChange={(e) => {
            const x = e.currentTarget.value;
            setAutre(x);
            const n = lireNombre(x);
            if (Number.isFinite(n) && n >= 1 && n <= 5000) changer(Math.round(n * 100) / 100);
          }} className="h-11 w-36 rounded-lg border border-gris/60 bg-white px-3" />
        </label>
      </div>
      <p className="mt-3 text-[0.95rem] text-gris">{t("La station la plus avantageuse selon ce que vous mettez, une fois le détour payé :")}</p>
      <ul className="mt-1 space-y-1">
        {choix.map(rangee)}
        {rangee(0)}
      </ul>
    </div>
  );
}
