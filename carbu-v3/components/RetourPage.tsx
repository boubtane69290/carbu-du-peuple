"use client";
// Le bandeau affiché quand on ne voit qu'une rubrique : son nom et le retour à la page entière.
import { useEffect, useState } from "react";
import { toutAfficher } from "@/lib/suivre";

export default function RetourPage({ tr }: { tr: (s: string) => string }) {
  const [seul, setSeul] = useState<string | undefined>(undefined);
  const [vide, setVide] = useState(false);
  useEffect(() => {
    const lire = () => { setSeul(document.documentElement.dataset.seul); setVide(document.documentElement.dataset.vide !== undefined); };
    lire();
    window.addEventListener("fx-seul", lire);
    return () => window.removeEventListener("fx-seul", lire);
  }, []);
  if (seul === undefined) return null;
  if (vide)
    return (
      <div data-garder="" role="status" className="mb-3 space-y-2 rounded-lg bg-white p-4">
        <p className="text-lg font-extrabold wrap-anywhere">{seul}</p>
        <p>{tr("Rien ici pour le moment. Cette rubrique apparaît dès qu'il y a quelque chose à y mettre.")}</p>
        <button type="button" onClick={() => { toutAfficher(); window.scrollTo({ top: 0 }); }} className="min-h-11 font-semibold underline underline-offset-4">{tr("Voir toute la page")}</button>
      </div>
    );
  return (
    <div data-garder="" className="sticky top-0 z-20 mb-3 flex items-center justify-between gap-3 rounded-lg bg-asphalte px-4 py-2 text-white">
      <p className="min-w-0 font-semibold wrap-anywhere">{seul}</p>
      <button type="button" onClick={() => { toutAfficher(); window.scrollTo({ top: 0 }); }} className="min-h-11 shrink-0 font-semibold underline underline-offset-4">
        {tr("Voir toute la page")}
      </button>
    </div>
  );
}
