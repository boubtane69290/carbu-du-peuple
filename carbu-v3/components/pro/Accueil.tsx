"use client";
// Petits éléments de « Ma journée » : résumé du matin, consignes d'un véhicule, contrôles au retour.
import type { ReactNode } from "react";
import { etatVehicule } from "@/lib/parc";
import { NIVEAUX, type Tableau, type Vehicule } from "@/lib/pro";
import { serveur as S, t as T } from "@/lib/langue";

export function Coche({ coche, changer, children }: { coche: boolean; changer: (b: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-6 shrink-0" checked={coche} onChange={(e) => changer(e.currentTarget.checked)} />
      {children}
    </label>
  );
}

/** Note du véhicule (code barrière, bouchon fragile) et équipements à bord. */
export function Consignes({ v }: { v: Vehicule }) {
  return (
    <>
      {v.note && <p className="mt-1 whitespace-pre-line">{v.note}</p>}
      {v.equipements.length > 0 && <p className="text-sm text-gris">{T("À bord : {a}", { a: v.equipements.map(S).join(", ") })}</p>}
    </>
  );
}

export function DernierRetour({ v }: { v: Vehicule }) {
  return (
    <>
      {v.statut === "revision" && <p className="font-semibold">{T("En révision")}</p>}
      {!!v.niveaux?.length && <p>{T("À compléter : {a}", { a: v.niveaux.map((x) => NIVEAUX[x]).join(", ") })}</p>}
      {v.propre === false && <p className="text-gris">{T("Rendu sans être nettoyé")}</p>}
    </>
  );
}

export function Regles({ texte }: { texte: string }) {
  if (!texte) return null;
  return (
    <div className="rounded-lg border-s-4 border-s-signal bg-brume p-3">
      <p className="font-semibold">{T("Règles de l'entreprise")}</p>
      <p className="whitespace-pre-line">{texte}</p>
    </div>
  );
}

export function ControleRetour({ propre, changerPropre, niveaux, changerNiveaux }: { propre: boolean; changerPropre: (b: boolean) => void; niveaux: string[]; changerNiveaux: (n: string[]) => void }) {
  return (
    <div>
      <Coche coche={propre} changer={changerPropre}>{T("Véhicule propre")}</Coche>
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">{T("Un niveau est bas ?{a}", { a: (niveaux.length > 0 && ` (${niveaux.length})`) || "" })}</summary>
        {Object.entries(NIVEAUX).map(([id, nom]) => (
          <Coche key={id} coche={niveaux.includes(id)} changer={(b) => changerNiveaux(b ? [...niveaux, id] : niveaux.filter((x) => x !== id))}>{T("{a} à compléter", { a: nom })}</Coche>
        ))}
      </details>
    </div>
  );
}

/** Trois chiffres pour commencer la journée. */
export function Resume({ t }: { t: Tableau }) {
  const semaine = Date.now() - 7 * 86_400_000;
  const chiffres: [number, string][] = [
    [t.vehicules.filter((v) => etatVehicule(v, t).nom === "Disponible").length, T("disponibles sur {a}", { a: t.vehicules.length })],
    [t.messages.filter((m) => m.type === "probleme" && !m.regle).length + t.vehicules.filter((v) => v.statut === "panne").length, T("pannes ou problèmes")],
    [t.tickets.filter((x) => x.a_verifier.length && Date.parse(x.quand) > semaine).length + t.consos.filter((c) => c.alerte).length, T("anomalies à vérifier")],
  ];
  return (
    <section aria-label={T("Résumé du jour")} className="grid grid-cols-3 gap-2">
      {chiffres.map(([n, nom], i) => (
        <p key={nom} className="compteur min-w-0 rounded-lg border border-trait bg-white p-3 leading-tight break-words hyphens-auto">
          <strong className={`block text-3xl font-extrabold ${i > 0 && n > 0 ? "text-perte" : ""}`}>{n}</strong>
          <span className="text-sm">{nom}</span>
        </p>
      ))}
    </section>
  );
}
