"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Itineraire, NomStation } from "@/components/CarteStation";
import { messageStation } from "@/components/PartagerStation";
import { nomCarburant } from "@/components/ChoixCarburant";
import { coutReel, type Vehicule, VOITURE } from "@/lib/economie";
import { enKm, prixLitre, symbole } from "@/lib/format";
import { t, useLangue } from "@/lib/langue";
import { demanderPosition } from "@/lib/lieux";
import { usePays } from "@/lib/ou";
import { deviseDe, paysDeId } from "@/lib/pays";
import { partager } from "@/lib/partage";
import { useStocke } from "@/lib/stockage";
import type { Carburant, ReponseStations, StationResultat } from "@/lib/types";

const arrondi = (n: number) => Math.round(n * 1000) / 1000;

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
      const { coords } = await demanderPosition(t("Vous pouvez aussi écrire votre ville."));
      const q = new URLSearchParams({ lat: String(arrondi(coords.latitude)), lng: String(arrondi(coords.longitude)), carburant, rayon: "15", limite: "40" });
      const rep = await fetch(`/api/stations?${q}`);
      if (!rep.ok) throw new Error(t("Les prix n'ont pas pu être chargés. Vérifiez votre réseau."));
      const r = (await rep.json()) as ReponseStations;
      const meilleure = r.stations.filter((x) => !x.autoroute).sort((a, b) => coutReel(a, vehicule) - coutReel(b, vehicule))[0] ?? r.stations[0];
      setS(meilleure ?? null);
      setEtat(meilleure ? "pret" : "rien");
    } catch (e) {
      setEtat(e instanceof Error ? e.message : "");
    }
  }, [carburant, vehicule]);
  useEffect(() => void chercher(), [chercher]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col bg-route px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-8 text-white">
      <Link href="/" className="inline-flex h-11 items-center self-start underline underline-offset-4">{t("Accueil")}</Link>
      <h1 className="mt-2 text-2xl font-extrabold">{nomCarburant(carburant)}</h1>
      <div className="flex flex-1 flex-col justify-center" aria-live="polite">
        {etat === "attente" && <p className="text-center text-xl">{t("Recherche des prix…")}</p>}
        {etat === "rien" && <p className="text-xl">{t("Pas de prix connu autour de vous.")}</p>}
        {!["attente", "rien", "pret"].includes(etat) && <p role="alert" className="text-xl">{etat}</p>}
        {etat === "pret" && s && (
          <div className="rounded-xl border-4 border-signal bg-white p-5 text-asphalte">
            <p dir="ltr" className="text-[5.5rem] leading-none font-extrabold tabular-nums">{prixLitre(s.prix)}</p>
            <p className="text-xl font-semibold">{symbole(deviseDe(paysDeId(s.id)))}/L, {enKm(s.distanceKm)}</p>
            <div className="my-4"><NomStation station={s} /></div>
            <Itineraire lat={s.lat} lng={s.lng} />
            <button type="button" onClick={() => partager(messageStation(s, carburant, s.prix))} className="mt-3 min-h-12 w-full font-semibold text-route underline underline-offset-4">{t("Partager")}</button>
          </div>
        )}
      </div>
      {etat !== "attente" && <button type="button" onClick={chercher} className="mt-6 h-14 rounded-lg bg-signal text-lg font-extrabold text-asphalte">{t("Actualiser")}</button>}
    </div>
  );
}
