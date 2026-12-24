"use client";
// Paquet 42 : les frais de déplacement par zone et la majoration d'urgence (soir, week-end, jour férié),
// ajoutés au devis ou à la facture en un geste. Les montants se règlent une fois et restent sur ce téléphone.
import { useState } from "react";
import { t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { useStocke } from "@/lib/stockage";

export interface Zone { nom: string; prix: number }
const ZONES_DE_BASE: Zone[] = [{ nom: "Zone 1 (moins de 10 km)", prix: 0 }, { nom: "Zone 2 (10 à 25 km)", prix: 0 }, { nom: "Zone 3 (plus de 25 km)", prix: 0 }];
const nombre = (s: string) => { const n = Number(s.replace(",", ".").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : 0; };

export function Deplacement({ ajouter, totalHt }: { ajouter: (designation: string, prixHt: number) => void; totalHt: number }) {
  const [zones, setZones] = useStocke<Zone[]>("pro-zones-deplacement", ZONES_DE_BASE);
  const [taux, setTaux] = useStocke<string>("pro-majoration-urgence", "");
  const [regler, setRegler] = useState(false);
  const pretes = zones.filter((z) => z.prix > 0);
  const t = nombre(taux);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {pretes.map((z) => (
          <button key={z.nom} type="button" onClick={() => ajouter(T("Déplacement : {a}", { a: T(z.nom) }), z.prix)} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">+ {T(z.nom)} · {argent(z.prix)}</button>
        ))}
        {t > 0 && totalHt > 0 && (
          <button type="button" onClick={() => ajouter(T("Majoration urgence (soir, week-end ou jour férié) : {a} %", { a: taux }), Math.round(totalHt * t) / 100)} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">+ {T("Urgence +{a} %", { a: taux })}</button>
        )}
        <button type="button" aria-expanded={regler} onClick={() => setRegler(!regler)} className="min-h-11 px-2 text-sm font-semibold underline underline-offset-4">{pretes.length || t ? T("Régler déplacement et urgence") : T("Ajouter vos frais de déplacement et d'urgence")}</button>
      </div>
      {regler && (
        <div className="space-y-2 rounded-lg bg-brume p-3">
          <p className="text-sm text-gris">{T("Prix HT de chaque zone. Laissez 0 pour ne pas l'afficher.")}</p>
          {zones.map((z, i) => (
            <label key={i} className="flex items-center justify-between gap-2">
              <input defaultValue={T(z.nom)} aria-label={T("Nom de la zone {a}", { a: i + 1 })} maxLength={40} onBlur={(e) => { const n = e.currentTarget.value.trim(); if (n.length > 1 && n !== T(z.nom)) setZones(zones.map((y, j) => (j === i ? { ...y, nom: n } : y))); }} className="h-11 min-w-0 flex-1 rounded-lg border border-gris/60 bg-white px-3" />
              <input inputMode="decimal" defaultValue={z.prix || ""} onBlur={(e) => setZones(zones.map((y, j) => (j === i ? { ...y, prix: nombre(e.currentTarget.value) } : y)))}
                aria-label={T("Prix HT : {a}", { a: T(z.nom) })} className="h-11 w-28 rounded-lg border border-gris/60 bg-white px-3 text-end" />
            </label>
          ))}
          {zones.length < 8 && <button type="button" onClick={() => setZones([...zones, { nom: T("Zone {a}", { a: zones.length + 1 }), prix: 0 }])} className="min-h-11 font-semibold underline underline-offset-4">{T("Ajouter une zone")}</button>}
          <label className="flex items-center justify-between gap-2">
            <span>{T("Majoration urgence (%)")}</span>
            <input inputMode="decimal" value={taux} onChange={(e) => setTaux(e.currentTarget.value.replace(/[^\d.,]/g, "").slice(0, 5))} className="h-11 w-28 rounded-lg border border-gris/60 bg-white px-3 text-end" />
          </label>
          <button type="button" onClick={() => setRegler(false)} className="min-h-11 font-semibold underline underline-offset-4">{T("Fini")}</button>
        </div>
      )}
    </div>
  );
}
