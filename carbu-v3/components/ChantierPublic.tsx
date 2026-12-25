"use client";
// Le chantier vu par un sous-traitant : adresse, note, tâches à cocher et matériaux. Sans compte, sans prix, sans client.
import { useEffect, useState } from "react";
import ChoixLangue from "@/components/ChoixLangue";
import { YAller } from "@/components/pro/Chantiers";
import config from "@/data/config.json";
import { locale, serveur as S, t as T, useLangue } from "@/lib/langue";
import { TEXTES_PRO } from "@/lib/langue-pro";
import { base } from "@/lib/pro";

interface Public {
  nom: string;
  adresse: string;
  note: string;
  pour: string;
  entreprise: string;
  taches: { id: string; libelle: string; etat: string; fait_le: string | null; fait_par: string | null }[];
  materiaux: { libelle: string; quantite: number | null; unite: string; etat: string }[];
}
const ETATS: Record<string, string> = { a_faire: "À acheter", achete: "Acheté", pose: "Posé" };

export default function ChantierPublic() {
  const [langue, setLangue] = useLangue(TEXTES_PRO);
  const [lien, setLien] = useState("");
  const [c, setC] = useState<Public | null>(null);
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const charger = (l: string) => base<Public>("chantier_public", { p_lien: l }, true).then((d) => { setC(d); setErreur(""); }, (e) => setErreur(e instanceof Error ? e.message : "Ce lien n'est pas valable."));
  useEffect(() => {
    const l = location.hash.slice(1);
    setLien(l);
    if (l) charger(l);
    else setErreur("Ce lien n'est pas valable.");
  }, []);
  async function cocher(id: string, fait: boolean) {
    setMessage("");
    try {
      await base("chantier_tache", { p_lien: lien, p_id: id, p_fait: fait }, true);
      await charger(lien);
      setMessage(fait ? T("C'est noté.") : T("Remis à faire."));
    } catch (e) {
      setMessage(S(e instanceof Error ? e.message : "L'action n'a pas abouti. Vérifiez les champs, puis réessayez."));
    }
  }
  const jour = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "short" });
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <header className="flex items-center justify-between gap-3 bg-brume px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
        <p className="font-extrabold">{c ? c.entreprise : config.nom}</p>
        <ChoixLangue valeur={langue} changer={setLangue} style="border border-gris/40 bg-white" />
      </header>
      <main className="space-y-4 p-5">
        {erreur && <p role="alert" className={c ? "fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-xl rounded-xl border-2 border-s-8 border-perte bg-white p-4 font-semibold shadow-lg" : "rounded-lg border-s-8 border-perte bg-brume p-4 font-semibold"}>{S(erreur)}</p>}
        {!c && !erreur && <p role="status" className="py-10 text-center text-lg">{T("Chargement…")}</p>}
        {c && (
          <>
            <div>
              <h1 className="text-2xl font-extrabold wrap-anywhere">{c.nom}</h1>
              {c.pour && <p className="text-gris">{T("Accès pour {a}", { a: c.pour })}</p>}
            </div>
            {c.adresse && <p>{c.adresse}</p>}
            <YAller adresse={c.adresse} />
            {c.note && <p className="whitespace-pre-line rounded-lg bg-brume p-3">{c.note}</p>}
            <section className="space-y-2">
              <h2 className="text-xl font-extrabold">{T("Tâches")}</h2>
              {message && <p role="status" className="font-semibold">{message}</p>}
              {c.taches.length === 0 ? <p className="text-gris">{T("Aucune tâche pour le moment.")}</p> : (
                <ul className="divide-y divide-trait rounded-lg border border-trait">
                  {c.taches.map((x) => (
                    <li key={x.id} className="px-3 py-1">
                      <label className="flex min-h-11 items-center gap-3">
                        <input type="checkbox" className="size-6 shrink-0" checked={x.etat === "fait"} onChange={(e) => cocher(x.id, e.currentTarget.checked)} />
                        <span className={x.etat === "fait" ? "text-gris line-through" : "font-semibold"}>{x.libelle}</span>
                      </label>
                      {x.etat === "fait" && x.fait_par && x.fait_le && <p className="pb-1 text-sm text-gris">{T("{a}, le {b}", { a: x.fait_par, b: jour(x.fait_le) })}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {c.materiaux.length > 0 && (
              <section className="space-y-2">
                <h2 className="text-xl font-extrabold">{T("Matériaux")}</h2>
                <ul className="divide-y divide-trait rounded-lg border border-trait">
                  {c.materiaux.map((x, i) => (
                    <li key={i} className="flex justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 wrap-anywhere">{x.libelle}{x.quantite !== null && ` · ${x.quantite.toLocaleString(locale())} ${x.unite}`}</span>
                      <span className="shrink-0 text-sm text-gris">{T(ETATS[x.etat] ?? "")}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="text-sm text-gris">{T("Ce lien donne accès à ce chantier seulement. L'entreprise peut le couper à tout moment.")}</p>
          </>
        )}
      </main>
    </div>
  );
}
