"use client";

import { useState } from "react";
import { DatePrix, Itineraire, NomStation } from "@/components/CarteStation";
import { type Energie, energiesDuPays, nomCarburant } from "@/components/ChoixCarburant";
import { useTendance } from "@/components/PrixDuJour";
import { type Vehicule, VOITURE } from "@/lib/economie";
import { enKm, enPrixUnitaire, prixLitre, symbole } from "@/lib/format";
import { t } from "@/lib/langue";
import { meilleureStation } from "@/lib/meilleure";
import { deviseDe, paysDeId } from "@/lib/pays";
import { useStocke } from "@/lib/stockage";
import type { Carburant, StationResultat } from "@/lib/types";

/** Sur l'accueil : le prix moyen du pays, puis la station la moins chère en un appui. La position n'est lue qu'à cet appui. */
export default function MoinsCher({ pays }: { pays: string }) {
  const [carburant, setCarburant] = useStocke<Carburant>("carburant", "Gazole");
  const [vehicule] = useStocke<Vehicule>("vehicule", VOITURE);
  const [etat, setEtat] = useState<"" | "attente" | "rien" | { erreur: string } | { s: StationResultat }>("");
  const td = useTendance(pays);
  const lu = td && td !== "panne" ? td : null;
  const moyen = lu && (carburant === "Gazole" ? lu.gazole : carburant === "SP95" || carburant === "E10" ? lu.essence : null);

  async function chercher() {
    setEtat("attente");
    try {
      const s = await meilleureStation(carburant, vehicule);
      setEtat(s ? { s } : "rien");
    } catch (e) {
      setEtat({ erreur: e instanceof Error ? e.message : "" });
    }
  }
  const s = typeof etat === "object" && "s" in etat ? etat.s : null;

  return (
    <section aria-label={t("Le moins cher près de vous")} className="mt-5 rounded-xl bg-white p-4 text-asphalte">
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 text-lg leading-tight font-extrabold">{t("Le moins cher près de vous")}</h2>
        <label className="min-w-0">
          <span className="sr-only">{t("Votre carburant")}</span>
          <select className="h-11 max-w-full rounded-lg border border-gris/60 bg-white px-2 font-semibold" value={carburant} onChange={(e) => { setCarburant(e.currentTarget.value as Carburant); setEtat(""); }}>
            {[...new Set<Energie>([...energiesDuPays(pays), carburant])].filter((c) => c !== "Electrique").map((c) => <option key={c} value={c}>{nomCarburant(c, pays)}</option>)}
          </select>
        </label>
      </div>
      <div aria-live="polite">
        {s && (
          <div className="mt-2">
            <p className="font-extrabold"><span dir="ltr" className="text-5xl leading-none tabular-nums">{prixLitre(s.prix)}</span> <span className="text-lg">{symbole(deviseDe(paysDeId(s.id)))}/L, {enKm(s.distanceKm)}</span></p>
            <DatePrix maj={s.maj} />
            <div className="my-3"><NomStation station={s} /></div>
            <Itineraire lat={s.lat} lng={s.lng} />
          </div>
        )}
        {etat === "rien" && <p className="mt-2">{t("Pas de prix connu autour de vous.")}</p>}
        {typeof etat === "object" && "erreur" in etat && <p role="alert" className="mt-2 text-perte">{etat.erreur}</p>}
      </div>
      {!s && moyen && <p className="mt-1">{t("Prix moyen dans le pays : {prix}", { prix: enPrixUnitaire(moyen.prix, lu!.devise, lu!.unite) })}</p>}
      {!s && <button type="button" disabled={etat === "attente"} onClick={chercher} className="mt-3 min-h-12 w-full rounded-lg bg-route px-3 font-semibold text-white disabled:opacity-60">{etat === "attente" ? t("Recherche des prix…") : t("Voir la station la moins chère")}</button>}
    </section>
  );
}
