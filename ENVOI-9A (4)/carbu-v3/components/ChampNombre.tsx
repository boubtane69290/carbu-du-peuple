"use client";

import { useState } from "react";
import { enDecimal, lireNombre } from "@/lib/format";
import { t } from "@/lib/langue";

/** Champ numérique qui accepte la virgule et ignore les valeurs absurdes. */
export default function ChampNombre({ id, nom, unite, valeur, min, max, changer }: { id: string; nom: string; unite: string; valeur: number; min: number; max: number; changer: (n: number) => void }) {
  const [saisie, setSaisie] = useState<string | null>(null);
  const n = lireNombre(saisie ?? "");
  const invalide = saisie !== null && !(n >= min && n <= max);
  return (
    <div className="flex-1">
      <label htmlFor={id} className="block text-[0.95rem]">
        {nom}
      </label>
      <div className={`mt-1 flex h-12 items-center rounded-lg border bg-white px-3 ${invalide ? "border-perte" : "border-gris/60"}`}>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={invalide}
          aria-describedby={invalide ? `${id}-aide` : undefined}
          value={saisie ?? enDecimal(valeur)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setSaisie(e.currentTarget.value);
            const v = lireNombre(e.currentTarget.value);
            if (v >= min && v <= max) changer(v);
          }}
          onBlur={() => setSaisie(null)}
          className="w-full min-w-0 text-lg font-semibold outline-none"
        />
        <span className="shrink-0 text-gris">{unite}</span>
      </div>
      {invalide && (
        <p id={`${id}-aide`} className="mt-1 text-sm text-perte">
          {t("Entre {min} et {max}", { min, max })}
        </p>
      )}
    </div>
  );
}
