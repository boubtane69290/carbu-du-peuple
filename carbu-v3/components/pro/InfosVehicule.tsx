"use client";
// Vignette Crit'Air, pneus en hiver et clés : ce qu'il faut savoir avant de partir.
import { useState } from "react";
import { dateHeure } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import type { PropsPro, Vehicule } from "@/lib/pro";

export const CRITAIR: [string, string][] = [
  ["0", "Crit'Air 0 (électrique ou hydrogène)"],
  ["1", "Crit'Air 1"],
  ["2", "Crit'Air 2"],
  ["3", "Crit'Air 3"],
  ["4", "Crit'Air 4"],
  ["5", "Crit'Air 5"],
  ["aucune", "Sans vignette (non classé)"],
];
export const PNEUS: [string, string][] = [
  ["ete", "Pneus été"],
  ["hiver", "Pneus hiver"],
  ["quatre_saisons", "Pneus 4 saisons"],
];
export const LIEUX_CLES = ["Boîte à clés du dépôt", "À l'accueil", "Sur le véhicule (boîte à code)", "Avec le conducteur"];

/** Du 1er novembre au 31 mars : la période des équipements d'hiver en montagne. */
export const enHiver = (d = new Date()) => d.getMonth() >= 10 || d.getMonth() <= 2;

export default function InfosVehicule({ v, faire }: { v: Vehicule; faire: PropsPro["faire"] }) {
  const [ouvert, setOuvert] = useState(false);
  const [cles, setCles] = useState(v.cles ?? "");
  const vieux = v.critair === "4" || v.critair === "5" || v.critair === "aucune";
  const nomCritair = CRITAIR.find(([k]) => k === v.critair)?.[1];
  return (
    <div className="mt-1 space-y-1">
      {nomCritair && <p className={vieux ? "font-semibold" : "text-gris"}>{T(nomCritair)}{vieux && `. ${T("Vérifiez les règles de la zone à faibles émissions (ZFE) avant d'entrer en ville.")}`}</p>}
      {v.pneus === "ete" && enHiver() && <p className="font-semibold">{T("Pneus été : dans les zones de montagne signalées, chaînes ou chaussettes à neige obligatoires jusqu'au 31 mars.")}</p>}
      {ouvert ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await faire("cles", { p_vehicule: v.id, p_cles: cles }, T("C'est noté."))) setOuvert(false);
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="block">{T("Où sont les clés ?")}</span>
            <input list={`cles-${v.id}`} maxLength={80} value={cles} onChange={(e) => setCles(e.currentTarget.value)} className="mt-1 h-12 w-full rounded-lg border border-gris/60 bg-white px-3" />
            <datalist id={`cles-${v.id}`}>{LIEUX_CLES.map((x) => <option key={x} value={T(x)} />)}</datalist>
          </label>
          <button type="submit" className="h-12 rounded-3xl bg-asphalte px-5 font-semibold text-white">{T("Enregistrer")}</button>
        </form>
      ) : (
        <p>
          {v.cles ? T("Clés : {a}", { a: v.cles }) : T("Clés : pas encore indiqué")}
          {v.cles && v.cles_le && <span className="text-gris"> ({dateHeure(v.cles_le)})</span>}{" "}
          <button type="button" onClick={() => setOuvert(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Changer")}</button>
        </p>
      )}
    </div>
  );
}
