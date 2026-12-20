"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DatePrix, Itineraire, NomStation } from "@/components/CarteStation";
import { messageStation } from "@/components/PartagerStation";
import { nomCarburant } from "@/components/ChoixCarburant";
import { type Vehicule, VOITURE } from "@/lib/economie";
import { enKm, prixLitre, symbole } from "@/lib/format";
import { t, useLangue } from "@/lib/langue";
import { meilleureStation } from "@/lib/meilleure";
import { usePays } from "@/lib/ou";
import { deviseDe, paysDeId } from "@/lib/pays";
import { partager } from "@/lib/partage";
import { useStocke } from "@/lib/stockage";
import type { Carburant, StationResultat } from "@/lib/types";

/** Une seule station, en très gros : la plus avantageuse autour de soi. */
export default function Rapide() {
  useLangue();
  usePays();
  const [carburant] = useStocke<Carburant>("carburant", "Gazole");
  const [vehicule] = useStocke<Vehicule>("vehicule", VOITURE);
  const [etat, setEtat] = useState<"attente" | "rien" | "pret" | string>("attente");
  const [s, setS] = useState<StationResultat | null>(null);

  const chercher = useCallback(async () => {
    setEtat("attente");
    try {
      const meilleure = await meilleureStation(carburant, vehicule);
      setS(meilleure);
      setEtat(meilleure ? "pret" : "rien");
    } catch (e) {
      setEtat(e instanceof Error ? e.message : "");
    }
  }, [carburant, vehicule]);
  useEffect(() => void chercher(), [chercher]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-brume px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-8">
      <Link href="/" className="inline-flex h-11 items-center self-start underline underline-offset-4">{t("Accueil")}</Link>
      <h1 className="mt-2 text-2xl font-extrabold">{nomCarburant(carburant)}</h1>
      <div className="flex flex-1 flex-col justify-center" aria-live="polite">
        {etat === "attente" && <p className="text-center text-xl">{t("Recherche des prix…")}</p>}
        {etat === "rien" && <p className="text-xl">{t("Pas de prix connu autour de vous.")}</p>}
        {!["attente", "rien", "pret"].includes(etat) && <p role="alert" className="text-xl">{etat}</p>}
        {etat === "pret" && s && (
          <div className="rounded-xl bg-white shadow-sm p-5 text-asphalte">
            <p dir="ltr" className="text-[5.5rem] leading-none font-extrabold tabular-nums">{prixLitre(s.prix)}</p>
            <p className="text-xl font-semibold">{symbole(deviseDe(paysDeId(s.id)))}/L, {enKm(s.distanceKm)}</p>
            <DatePrix maj={s.maj} />
            <div className="my-4"><NomStation station={s} /></div>
            <Itineraire lat={s.lat} lng={s.lng} />
            <button type="button" onClick={() => partager(messageStation(s, carburant, s.prix, s.maj))} className="mt-3 min-h-12 w-full font-semibold text-route underline underline-offset-4">{t("Partager")}</button>
          </div>
        )}
      </div>
      {etat !== "attente" && <button type="button" onClick={chercher} className="mt-6 h-14 rounded-lg bg-signal text-lg font-extrabold text-asphalte">{t("Actualiser")}</button>}
    </div>
  );
}
