"use client";
// « Ce que vous voyez dans l'application » : le responsable garde seulement les parties utiles à son métier.
import { useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { Bloc, Bouton } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import { affiche, type Module, MODULES, type PropsPro } from "@/lib/pro";

export function CeQueJeVois({ t, faire }: PropsPro) {
  const [choix, setChoix] = useState<Record<Module, boolean>>(() => Object.fromEntries(MODULES.map(([m]) => [m, affiche(t, m)])) as Record<Module, boolean>);
  const change = MODULES.some(([m]) => choix[m] !== affiche(t, m));
  return (
    <Bloc titre={T("Ce que vous voyez dans l'application")} range>
      <p>{T("Gardez seulement ce qui sert à votre métier : l'écran est plus simple pour toute l'équipe. Une partie cachée garde ses données, et revient d'un toucher.")}</p>
      <ul className="space-y-1">
        {MODULES.map(([m, nom, aide]) => (
          <li key={m} className="rounded-lg bg-white px-3 py-1">
            <Coche coche={choix[m]} changer={(c) => setChoix({ ...choix, [m]: c })}>
              <span>
                <span className="block font-semibold">{T(nom)}</span>
                <span className="block text-sm text-gris">{T(aide)}</span>
              </span>
            </Coche>
          </li>
        ))}
      </ul>
      {change && <Bouton onClick={() => faire("modules", { p_structure: t.structure.id, p_modules: choix }, T("C'est enregistré pour toute l'équipe."))}>{T("Enregistrer")}</Bouton>}
    </Bloc>
  );
}
