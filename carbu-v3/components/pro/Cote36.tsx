"use client";
// Paquet 36 : l'argent à mettre de côté. À partir des factures (mois et trimestre en cours) : la TVA facturée,
// qui n'est pas à vous, et vos charges selon le taux que VOUS indiquez (celui de votre compte URSSAF ou de votre comptable).
// C'est une estimation affichée sur le téléphone ; rien n'est déclaré ni payé.
import { useState } from "react";
import { Bloc, Texte } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import type { Tableau } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";

export function aMettreDeCote(t: Tableau, taux: number, maintenant = new Date()) {
  const mois = maintenant.toLocaleDateString("sv-SE").slice(0, 7);
  const tri = Math.floor(maintenant.getMonth() / 3);
  const an = maintenant.getFullYear();
  const calc = (garder: (j: string) => boolean) => {
    const l = (t.ventes ?? []).filter((v) => v.type !== "devis" && v.statut !== "brouillon" && v.emis && garder(v.emis.slice(0, 10)));
    const s = (v: (typeof l)[number]) => (v.type === "avoir" ? -1 : 1);
    const ht = l.reduce((a, v) => a + s(v) * Math.abs(Number(v.ht) || 0), 0);
    const tva = l.reduce((a, v) => a + s(v) * Math.abs(Number(v.tva) || 0), 0);
    const charges = Math.round(ht * taux) / 100;
    return { ht, tva, charges, total: tva + charges };
  };
  return {
    mois: calc((j) => j.slice(0, 7) === mois),
    trimestre: calc((j) => Number(j.slice(0, 4)) === an && Math.floor((Number(j.slice(5, 7)) - 1) / 3) === tri),
  };
}

export function ArgentDeCote({ t }: { t: Tableau }) {
  const [taux, setTaux] = useStocke<string>("pro-taux-charges", "");
  const [regle, setRegle] = useState(false);
  const n = Number(taux.replace(",", "."));
  const ok = taux !== "" && Number.isFinite(n) && n >= 0 && n <= 80;
  const r = aMettreDeCote(t, ok ? n : 0);
  if (!(t.ventes ?? []).some((v) => v.type !== "devis" && v.statut !== "brouillon")) return null;
  const ligne = (nom: string, x: ReturnType<typeof aMettreDeCote>["mois"]) => (
    <div className="space-y-1 rounded-lg bg-white p-3">
      <p className="font-extrabold">{nom}</p>
      <p className="flex justify-between gap-2"><span>{T("Facturé HT")}</span><span>{argent(x.ht)}</span></p>
      <p className="flex justify-between gap-2"><span>{T("TVA facturée (à reverser)")}</span><span>{argent(x.tva)}</span></p>
      {ok && <p className="flex justify-between gap-2"><span>{T("Charges ({a} %)", { a: taux })}</span><span>{argent(x.charges)}</span></p>}
      <p className="flex justify-between gap-2 border-t border-trait pt-1 text-lg font-extrabold"><span>{T("À mettre de côté")}</span><span>{argent(ok ? x.total : x.tva)}</span></p>
    </div>
  );
  return (
    <Bloc titre={T("L'argent à mettre de côté")} range>
      <p className="text-sm text-gris">{T("Calculé à partir de vos factures. C'est une estimation : vérifiez avec votre comptable ou votre compte URSSAF.")}</p>
      {ligne(T("Ce mois-ci"), r.mois)}
      {ligne(T("Ce trimestre"), r.trimestre)}
      {!ok || regle ? (
        <Texte nom={T("Votre taux de charges (%)")} aide={T("Le taux de votre compte URSSAF ou celui donné par votre comptable. Il reste sur ce téléphone.")} inputMode="decimal" valeur={taux}
          changer={(v) => { setTaux(v.replace(/[^\d.,]/g, "").slice(0, 5)); setRegle(true); }} />
      ) : (
        <button type="button" onClick={() => setRegle(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Changer le taux de charges")}</button>
      )}
    </Bloc>
  );
}
