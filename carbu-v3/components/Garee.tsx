"use client";

import Partager from "@/components/Partager";
import { carteMaps } from "@/lib/partage";
import Tiroir from "@/components/Tiroir";
import { useState } from "react";
import { ilYA } from "@/lib/format";
import { t } from "@/lib/langue";
import { demanderPosition } from "@/lib/lieux";
import { useStocke } from "@/lib/stockage";

interface Place {
  lat: number;
  lng: number;
  precision: number; // mètres
  quand: string;
  note: string;
}

/** « Où est garée ma voiture ? » : une seule place, gardée sur le téléphone et nulle part ailleurs. */
export default function Garee() {
  const [place, setPlace] = useStocke<Place | null>("garee", null);
  const [note, setNote] = useState("");
  const [etat, setEtat] = useState<"" | "attente" | { erreur: string }>("");
  const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

  async function garer() {
    setEtat("attente");
    try {
      const { coords } = await demanderPosition("", true);
      setPlace({ lat: Number(coords.latitude.toFixed(6)), lng: Number(coords.longitude.toFixed(6)), precision: Math.round(coords.accuracy), quand: new Date().toISOString(), note: note.trim() });
      setNote("");
      setEtat("");
    } catch (e) {
      setEtat({ erreur: e instanceof Error ? e.message.trim() : "" });
    }
  }

  return (
    <Tiroir titre={t("Où est garée ma voiture ?")} sous={place && t("Garée {quand}", { quand: ilYA(place.quand) })}>
      {place ? (
        <div className="mt-2 space-y-3">
          <p>
            {t("Garée {quand}", { quand: ilYA(place.quand) })}
            <span className="text-gris">, {t("à {n} mètres près", { n: place.precision })}</span>
          </p>
          <label className="block">
            {t("Étage, allée, numéro")}
            <input className={champ} maxLength={80} autoComplete="off" value={place.note} onChange={(e) => setPlace({ ...place, note: e.currentTarget.value })} />
          </label>
          <a
            className="flex h-14 items-center justify-center rounded-lg bg-signal text-lg font-extrabold"
            target="_blank"
            rel="noopener noreferrer"
            href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}&travelmode=walking`}
          >
            {t("Y aller à pied")}
          </a>
          <Partager large nom={t("Envoyer la place à quelqu'un")} texte={() => [t("Ma voiture est garée ici :"), place.note, carteMaps(place.lat, place.lng)]} />
          <button type="button" onClick={() => confirm(t("Effacer cette place ?")) && setPlace(null)} className="h-11 w-full font-semibold text-route underline underline-offset-4">
            {t("J'ai retrouvé ma voiture")}
          </button>
        </div>
      ) : (
        <div className="mt-2 space-y-3">
          <label className="block">
            {t("Étage, allée, numéro")}
            <input className={champ} maxLength={80} autoComplete="off" placeholder={t("Facultatif")} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
          </label>
          <button type="button" disabled={etat === "attente"} onClick={garer} className="h-12 w-full rounded-lg bg-route font-semibold text-white disabled:opacity-60">
            {etat === "attente" ? t("Recherche de votre position…") : t("Je me gare ici")}
          </button>
          {typeof etat === "object" && <p role="alert" className="text-perte">{etat.erreur}</p>}
        </div>
      )}
      <p className="mt-2 text-sm text-gris">{t("Gardé sur ce téléphone seulement. Dans un parking souterrain, le GPS se trompe : notez l'étage et l'allée.")}</p>
    </Tiroir>
  );
}
