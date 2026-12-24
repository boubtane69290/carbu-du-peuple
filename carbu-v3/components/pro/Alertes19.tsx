"use client";
// Paquet 19 : ce que chacun reçoit sur son téléphone, même l'application fermée.
import { useState } from "react";
import { Bouton } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import type { PropsPro } from "@/lib/pro";

const CHOIX: [string, string][] = [
  ["message", "Les messages qui me sont adressés"],
  ["probleme", "Les problèmes signalés (pannes, outils…)"],
  ["urgent", "Les messages urgents des chantiers"],
  ["mention", "Quand on me mentionne (@)"],
  ["fil", "Tous les messages des chantiers"],
];
const DEFAUT = ["message", "probleme", "urgent", "mention"];

export function AlertesTelephone({ t, faire, droit }: Pick<PropsPro, "t" | "faire" | "droit">) {
  const [choix, setChoix] = useState<string[]>(t.moi.push ?? DEFAUT);
  const liste = CHOIX.filter(([k]) => k !== "probleme" || droit("trajets") || droit("entretien"));
  return (
    <fieldset className="space-y-1 rounded-lg bg-brume p-3">
      <legend className="font-extrabold">{T("Ce que je reçois sur mon téléphone")}</legend>
      {liste.map(([k, l]) => (
        <label key={k} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-6" checked={choix.includes(k)} onChange={(e) => setChoix(e.currentTarget.checked ? [...choix, k] : choix.filter((x) => x !== k))} />
          <span>{T(l)}</span>
        </label>
      ))}
      <Bouton style="clair" onClick={() => faire("push", { p_structure: t.structure.id, p_push: choix.filter((x) => liste.some(([k]) => k === x)) }, T("Enregistré."))}>{T("Enregistrer")}</Bouton>
      <p className="text-sm text-gris">{T("Les autres alertes (entretiens, stock, papiers…) restent dans la cloche de l'application.")}</p>
    </fieldset>
  );
}
