"use client";
// Signature à distance : le client ouvre le lien reçu, lit son devis, l'accepte en signant ou le refuse. Sans compte.
import { useEffect, useState } from "react";
import ChoixLangue from "@/components/ChoixLangue";
import { Signature } from "@/components/pro/Signature";
import { lignesDocument, nomFichier, VueDocument } from "@/components/pro/Ventes";
import config from "@/data/config.json";
import { enregistrer, versPdf } from "@/lib/dessin-document";
import { serveur as S, t as T, useLangue } from "@/lib/langue";
import { TEXTES_PRO } from "@/lib/langue-pro";
import { base, type Tableau, type Vente } from "@/lib/pro";

type DevisPublic = Vente & { structure: string };
const bouton = "min-h-12 w-full rounded-lg px-3 py-2 font-semibold disabled:opacity-50";

export default function SignerDevis() {
  const [langue, setLangue] = useLangue(TEXTES_PRO);
  const [lien, setLien] = useState("");
  const [v, setV] = useState<DevisPublic | null>(null);
  const [erreur, setErreur] = useState("");
  const [choix, setChoix] = useState<"" | "oui" | "non">("");
  const [nom, setNom] = useState("");
  const [signature, setSignature] = useState("");
  const [lu, setLu] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState("");

  const charger = (l: string) =>
    base<DevisPublic>("devis_public", { p_lien: l }, true).then(
      (d) => { setV(d); setErreur(""); },
      (e) => setErreur(e instanceof Error ? e.message : "Ce lien n'est pas valable."),
    );
  useEffect(() => {
    const l = location.hash.slice(1);
    setLien(l);
    if (l) charger(l);
    else setErreur("Ce lien n'est pas valable.");
  }, []);

  const tableau = { structure: { nom: v?.structure ?? "" }, facturation: null, ventes: [] } as unknown as Tableau;
  const d = v ? lignesDocument(v, tableau, signature || null) : null;
  const perime = !!v?.valable && v.valable < new Date().toLocaleDateString("sv-SE");

  async function repondre() {
    setMessage("");
    if (nom.trim().length < 2) return setMessage(T("Écrivez votre nom."));
    if (choix === "oui" && !signature) return setMessage(T("Signez dans le cadre."));
    if (choix === "oui" && !lu) return setMessage(T("Cochez que vous avez lu le devis."));
    setEnvoi(true);
    try {
      await base("devis_signer", { p_lien: lien, p_accepte: choix === "oui", p_nom: nom.trim(), p_signature: choix === "oui" ? signature : null }, true);
      await charger(lien);
      setChoix("");
    } catch (e) {
      setMessage(S(e instanceof Error ? e.message : "L'action n'a pas abouti. Vérifiez les champs, puis réessayez."));
    } finally {
      setEnvoi(false);
    }
  }

  async function pdf() {
    if (!v || !d) return;
    try {
      enregistrer(nomFichier(v, "pdf"), await versPdf({ ...d, rtl: document.documentElement.dir === "rtl" }));
    } catch {
      setMessage(T("Le fichier n'a pas pu être créé. Réessayez."));
    }
  }

  return (
    <div className="mx-auto min-h-dvh max-w-2xl bg-white text-[#141212]">
      <header className="flex items-center justify-between gap-3 bg-brume px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 print:hidden">
        <p className="font-extrabold">{v ? T("Devis de {a}", { a: v.vendeur?.raison || v.structure }) : config.nom}</p>
        <ChoixLangue valeur={langue} changer={setLangue} style="border border-gris/40 bg-white" />
      </header>
      <main className="space-y-4 p-5 text-[0.95rem]">
        {erreur && (
          <div role="alert" className="rounded-lg border-s-8 border-perte bg-brume p-4">
            <p className="font-semibold">{S(erreur)}</p>
            <p className="mt-1">{T("Demandez un nouveau lien à l'entreprise qui vous a envoyé le devis.")}</p>
          </div>
        )}
        {!v && !erreur && <p role="status" className="py-10 text-center text-lg">{T("Chargement…")}</p>}
        {v && d && (
          <>
            {v.statut === "accepte" && <p role="status" className="rounded-lg bg-gain p-4 font-semibold text-white">{T("Merci. Vous avez accepté ce devis. L'entreprise voit votre réponse dans son application.")}</p>}
            {v.statut === "refuse" && <p role="status" className="rounded-lg bg-brume p-4 font-semibold">{T("Vous avez refusé ce devis. L'entreprise voit votre réponse dans son application.")}</p>}
            {v.statut === "emis" && perime && <p role="alert" className="rounded-lg border-s-8 border-perte bg-brume p-4 font-semibold">{T("Ce devis n'est plus valable. Demandez un nouveau devis.")}</p>}
            <VueDocument d={d} />
            <div className="grid grid-cols-2 gap-2 print:hidden">
              <button type="button" onClick={pdf} className={`${bouton} border-2 border-route text-route`}>{T("Enregistrer en PDF")}</button>
              <button type="button" onClick={() => window.print()} className={`${bouton} border-2 border-route text-route`}>{T("Imprimer")}</button>
            </div>
            {v.statut === "emis" && !perime && (
              <section aria-labelledby="reponse" className="space-y-3 rounded-lg bg-brume p-4 print:hidden">
                <h2 id="reponse" className="text-xl font-extrabold">{T("Votre réponse")}</h2>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" aria-pressed={choix === "oui"} onClick={() => setChoix("oui")} className={`${bouton} ${choix === "oui" ? "bg-gain text-white" : "border-2 border-gain bg-white text-gain"}`}>{T("J'accepte le devis")}</button>
                  <button type="button" aria-pressed={choix === "non"} onClick={() => setChoix("non")} className={`${bouton} ${choix === "non" ? "bg-perte text-white" : "border-2 border-perte bg-white text-perte"}`}>{T("Je refuse")}</button>
                </div>
                {choix && (
                  <>
                    <label className="block font-semibold">
                      {T("Votre nom et prénom")}
                      <input value={nom} onChange={(e) => setNom(e.currentTarget.value)} autoComplete="name" maxLength={120} className="mt-1 h-12 w-full rounded-lg border border-gris/60 bg-white px-3 text-lg font-normal" />
                    </label>
                    {choix === "oui" && (
                      <>
                        <label className="flex items-start gap-3">
                          <input type="checkbox" checked={lu} onChange={(e) => setLu(e.currentTarget.checked)} className="mt-1 size-6 shrink-0" />
                          <span>{T("J'ai lu le devis. Bon pour accord, pour un montant de {a}.", { a: d.totaux.find((x) => x.gras)?.valeur ?? "" })}</span>
                        </label>
                        <div className="rounded-lg bg-white p-2">
                          <Signature nom={T("Votre signature")} changer={setSignature} />
                        </div>
                      </>
                    )}
                    {message && <p role="alert" className="font-semibold text-perte">{message}</p>}
                    <button type="button" disabled={envoi} onClick={repondre} className={`${bouton} bg-route text-white`}>
                      {envoi ? T("Un instant…") : choix === "oui" ? T("Signer et accepter") : T("Envoyer mon refus")}
                    </button>
                    <p className="text-sm text-gris">{T("Votre nom, votre signature, la date et l'heure sont gardés avec le devis, chez l'entreprise. Rien d'autre.")}</p>
                  </>
                )}
              </section>
            )}
            {!(v.statut === "emis" && !perime) && message && <p role="alert" className="font-semibold text-perte">{message}</p>}
          </>
        )}
      </main>
    </div>
  );
}
