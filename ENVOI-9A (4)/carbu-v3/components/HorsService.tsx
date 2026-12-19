"use client";

import { useState } from "react";
import { lienMaps } from "@/lib/auto";
import { ilYA } from "@/lib/format";
import { t } from "@/lib/langue";
import { demanderPosition } from "@/lib/lieux";
import { usePays } from "@/lib/ou";
import { partager } from "@/lib/partage";
import { useStocke } from "@/lib/stockage";

/** Voiture en panne : noté sur ce téléphone, et un message prêt à envoyer à la famille. */
export default function HorsService() {
  const [hs, setHs] = useStocke<{ quand: string; note: string } | null>("hs", null);
  const [pays] = usePays();
  const [ouvert, setOuvert] = useState(false);
  const [note, setNote] = useState("");
  const [etat, setEtat] = useState<"" | "attente" | { erreur: string }>("");

  const message = [t("Attention : la voiture est hors service, ne la prenez pas."), hs?.note].filter(Boolean).join("\n");
  async function avecPosition() {
    setEtat("attente");
    try {
      const { coords } = await demanderPosition("", true);
      setEtat("");
      await partager(`${message}\nhttps://www.google.com/maps?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`);
    } catch (e) {
      setEtat({ erreur: e instanceof Error ? e.message.trim() : "" });
    }
  }
  const clair = "min-h-12 w-full rounded-lg border-2 border-route px-3 py-2 font-semibold text-route disabled:opacity-60";

  return (
    <section className={`rounded-lg bg-white p-4 ${hs ? "border-s-8 border-s-perte" : ""}`}>
      <h2 className="text-xl font-extrabold">{hs ? t("Voiture hors service") : t("Voiture en panne ?")}</h2>
      {hs ? (
        <div className="mt-2 space-y-3">
          <p className="text-gris">{t("Signalée {quand}", { quand: ilYA(hs.quand) })}</p>
          {hs.note && <p className="break-words whitespace-pre-line">{hs.note}</p>}
          <button type="button" onClick={() => partager(message)} className="min-h-12 w-full rounded-lg bg-route px-3 py-2 font-semibold text-white">{t("Prévenir la famille")}</button>
          <button type="button" disabled={etat === "attente"} onClick={avecPosition} className={clair}>{etat === "attente" ? t("Recherche de votre position…") : t("Prévenir avec ma position")}</button>
          <a className={`flex items-center justify-center ${clair}`} target="_blank" rel="noopener noreferrer" href={lienMaps("depannage", pays, null)}>{t("Trouver un dépanneur (hors autoroute)")}</a>
          {typeof etat === "object" && <p role="alert" className="text-perte">{etat.erreur}</p>}
          <button type="button" onClick={() => confirm(t("La voiture roule de nouveau ?")) && setHs(null)} className="min-h-11 w-full font-semibold text-route underline underline-offset-4">{t("C'est réparé")}</button>
        </div>
      ) : ouvert ? (
        <form className="mt-2 space-y-3" onSubmit={(e) => { e.preventDefault(); setHs({ quand: new Date().toISOString(), note: note.trim() }); setNote(""); setOuvert(false); }}>
          <label className="block">
            {t("Que se passe-t-il ? (facultatif)")}
            <textarea className="mt-1 min-h-20 w-full rounded-lg border border-gris/60 bg-white px-3 py-2 text-lg" maxLength={300} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
          </label>
          <button type="submit" className="min-h-12 w-full rounded-lg bg-route px-3 py-2 font-semibold text-white">{t("Mettre hors service")}</button>
          <button type="button" onClick={() => setOuvert(false)} className="min-h-11 w-full font-semibold text-route underline underline-offset-4">{t("Annuler")}</button>
        </form>
      ) : (
        <button type="button" onClick={() => setOuvert(true)} className={`mt-2 ${clair}`}>{t("Signaler la voiture hors service")}</button>
      )}
      <p className="mt-2 text-sm text-gris">{t("Noté sur ce téléphone seulement. Pour que toute la famille le voie, créez un espace « Famille » dans l'Espace Pro.")}</p>
    </section>
  );
}
