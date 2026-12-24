"use client";
// Paquet 38 : la liste « avant de partir » quand on finit une intervention (eau remise, pas de fuite, photos…).
// La liste se règle une fois ; ce qui est coché est ajouté au mot pour le responsable. Elle reste sur ce téléphone.
import { useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { t as T } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";

export const FIN_DE_BASE = ["Eau, gaz ou courant remis", "Pas de fuite, tout fonctionne", "Photo après les travaux", "Lieu propre, déchets emportés", "Client prévenu et d'accord"];

export function AvantDePartir({ coches, changer }: { coches: string[]; changer: (l: string[]) => void }) {
  const [liste, setListe] = useStocke<string[]>("pro-avant-de-partir", FIN_DE_BASE);
  const [regler, setRegler] = useState(false);
  const [neuf, setNeuf] = useState("");
  return (
    <fieldset className="space-y-1 rounded-lg bg-brume p-3">
      <legend className="font-semibold">{T("Avant de partir")}</legend>
      {liste.map((x) => (
        <div key={x} className="flex items-center justify-between gap-2">
          <Coche coche={coches.includes(T(x))} changer={(b) => changer(b ? [...coches, T(x)] : coches.filter((y) => y !== T(x)))}>{T(x)}</Coche>
          {regler && <button type="button" aria-label={T("Retirer « {a} »", { a: T(x) })} onClick={() => setListe(liste.filter((y) => y !== x))} className="min-h-11 px-2">×</button>}
        </div>
      ))}
      {regler ? (
        <div className="flex flex-wrap items-center gap-2">
          <input value={neuf} onChange={(e) => setNeuf(e.currentTarget.value)} maxLength={60} aria-label={T("Nouvelle ligne")} className="h-11 w-full rounded-lg border border-gris/60 bg-white px-3" />
          <button type="button" onClick={() => { if (neuf.trim().length > 1 && !liste.includes(neuf.trim())) setListe([...liste, neuf.trim()]); setNeuf(""); }} className="min-h-11 rounded-3xl border border-asphalte px-3 font-semibold">{T("Ajouter")}</button>
          <button type="button" onClick={() => setRegler(false)} className="min-h-11 px-2 font-semibold underline underline-offset-4">{T("Fini")}</button>
        </div>
      ) : (
        <button type="button" onClick={() => setRegler(true)} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Changer cette liste")}</button>
      )}
    </fieldset>
  );
}

/** Le mot final : les cases cochées, puis ce que la personne a écrit. 300 caractères au plus. */
export const noteAvecCoches = (coches: string[], note: string) => [coches.length ? `✓ ${coches.join(", ")}` : "", note.trim()].filter(Boolean).join(" · ").slice(0, 300);
