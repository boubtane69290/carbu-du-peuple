"use client";
// Espace client (paquet 20) : avec un seul lien, le client voit ses devis et factures, signe un devis,
// enregistre un PDF, paie par le lien de l'entreprise (sans frais FULLX) et pose une question avec une photo. Sans compte.
import { PrendreRendezVous } from "@/components/pro/Rdv27";
import { useEffect, useState } from "react";
import ChoixLangue from "@/components/ChoixLangue";
import { lignesDocument, nomFichier, pieceFacturX, VueDocument } from "@/components/pro/Ventes";
import config from "@/data/config.json";
import { enregistrer, versPdf } from "@/lib/dessin-document";
import { locale, serveur as S, t as T, useLangue } from "@/lib/langue";
import { TEXTES_PRO } from "@/lib/langue-pro";
import { compresser } from "@/lib/photo";
import { base, type Tableau, type Vente } from "@/lib/pro";

interface DocResume { id: string; type: "devis" | "facture" | "avoir"; numero: string | null; statut: string; emis: string | null; echeance: string | null; valable: string | null; ttc: number; objet: string; lien: string | null }
interface Espace {
  structure: string; telephone: string; email: string; paiement: string | null; client: string;
  documents: DocResume[];
  demandes: { id: string; texte: string; photo: boolean; reponse: string | null; repondu_le: string | null; cree_le: string; vente: string | null }[];
}
const bouton = "min-h-12 w-full rounded-lg px-3 py-2 font-semibold disabled:opacity-50";
const NOMS: Record<DocResume["type"], string> = { devis: "Devis", facture: "Facture", avoir: "Avoir" };
const jour = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }) : "");
const somme = (n: number) => new Intl.NumberFormat(locale(), { style: "currency", currency: "EUR" }).format(n);

export default function EspaceClient() {
  const [langue, setLangue] = useLangue(TEXTES_PRO);
  const [lien, setLien] = useState("");
  const [e, setE] = useState<Espace | null>(null);
  const [erreur, setErreur] = useState("");
  const [ouvert, setOuvert] = useState<(Vente & { structure: string }) | null>(null);
  const [message, setMessage] = useState("");

  const charger = (l: string) =>
    base<Espace>("espace_client", { p_lien: l }, true).then(
      (d) => { setE(d); setErreur(""); },
      (x) => setErreur(x instanceof Error ? x.message : "Ce lien n'est pas valable."),
    );
  useEffect(() => {
    const l = location.hash.slice(1);
    setLien(l);
    if (l) charger(l);
    else setErreur("Ce lien n'est pas valable.");
  }, []);

  const ouvrir = async (id: string) => {
    setMessage("");
    try { setOuvert(await base("espace_document", { p_lien: lien, p_vente: id }, true)); window.scrollTo({ top: 0 }); }
    catch (x) { setMessage(S(x instanceof Error ? x.message : "L'action n'a pas abouti. Vérifiez les champs, puis réessayez.")); }
  };

  const aSigner = e?.documents.filter((d) => d.type === "devis" && d.statut === "emis" && d.lien && !(d.valable && d.valable < new Date().toLocaleDateString("sv-SE"))) ?? [];
  const aPayer = e?.documents.filter((d) => d.type === "facture" && d.statut === "emis") ?? [];

  return (
    <div className="mx-auto min-h-dvh max-w-2xl bg-white text-[#141212]">
      <header className="flex items-center justify-between gap-3 bg-brume px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 print:hidden">
        <p className="font-extrabold">{e ? e.structure : config.nom}</p>
        <ChoixLangue valeur={langue} changer={setLangue} style="border border-gris/40 bg-white" />
      </header>
      <main className="space-y-5 p-5 text-[0.95rem]">
        {erreur && (
          <div role="alert" className="rounded-lg border-s-8 border-perte bg-brume p-4">
            <p className="font-semibold">{S(erreur)}</p>
            <p className="mt-1">{T("Demandez un nouveau lien à l'entreprise.")}</p>
          </div>
        )}
        {!e && !erreur && <p role="status" className="py-10 text-center text-lg">{T("Chargement…")}</p>}
        {e && ouvert && <Document v={ouvert} e={e} fermer={() => setOuvert(null)} />}
        {e && !ouvert && (
          <>
            <div>
              <h1 className="text-2xl font-extrabold">{T("Bonjour {a}", { a: e.client })}</h1>
              <p>{T("Voici vos devis et factures de {a}.", { a: e.structure })}</p>
              <p className="text-sm text-gris">{[e.telephone && <a key="t" href={`tel:${e.telephone.replace(/[^\d+]/g, "")}`} className="font-semibold underline underline-offset-4">{e.telephone}</a>, e.email && <a key="m" href={`mailto:${e.email}`} className="font-semibold underline underline-offset-4">{e.email}</a>].filter(Boolean).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, " · ", x] : [x]), [])}</p>
            </div>
            {message && <p role="alert" className="font-semibold text-perte">{message}</p>}
            {aSigner.length > 0 && (
              <section aria-labelledby="signer" className="space-y-2 rounded-lg border-s-8 border-route bg-brume p-4">
                <h2 id="signer" className="text-lg font-extrabold">{T("À signer")}</h2>
                {aSigner.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 wrap-anywhere"><span className="font-semibold">{T(NOMS[d.type])} {d.numero}</span> · {somme(d.ttc)}{d.objet ? ` · ${d.objet}` : ""}</p>
                    <a href={`/signer#${d.lien}`} className="inline-flex min-h-11 items-center rounded-lg bg-route px-4 font-semibold text-white">{T("Lire et signer")}</a>
                  </div>
                ))}
              </section>
            )}
            {aPayer.length > 0 && (
              <section aria-labelledby="payer" className="space-y-2 rounded-lg bg-brume p-4">
                <h2 id="payer" className="text-lg font-extrabold">{T("Factures à régler")}</h2>
                {aPayer.map((d) => (
                  <div key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 wrap-anywhere"><span className="font-semibold">{T(NOMS[d.type])} {d.numero}</span> · {somme(d.ttc)}{d.echeance ? ` · ${T("à régler avant le {a}", { a: jour(d.echeance) })}` : ""}</p>
                    {e.paiement && <a href={e.paiement} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-gain px-4 font-semibold text-white">{T("Payer en ligne")}</a>}
                  </div>
                ))}
                {e.paiement && <p className="text-sm text-gris">{T("Le paiement se fait sur le site de paiement choisi par {a}. FULLX ne prend aucun frais.", { a: e.structure })}</p>}
              </section>
            )}
            <section aria-labelledby="tous" className="space-y-2">
              <h2 id="tous" className="text-lg font-extrabold">{T("Tous vos documents")}</h2>
              {e.documents.length === 0 ? <p className="text-gris">{T("Aucun document pour le moment.")}</p> : (
                <ul className="divide-y divide-trait rounded-lg border border-trait">
                  {e.documents.map((d) => (
                    <li key={d.id}>
                      <button type="button" onClick={() => ouvrir(d.id)} className="flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-start">
                        <span className="min-w-0">
                          <span className="block font-semibold wrap-anywhere">{T(NOMS[d.type])} {d.numero}{d.objet ? ` · ${d.objet}` : ""}</span>
                          <span className="block text-sm text-gris">{[jour(d.emis), d.statut === "accepte" ? T("Accepté") : d.statut === "refuse" ? T("Refusé") : d.type === "devis" ? T("En attente de votre réponse") : ""].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="shrink-0 font-semibold">{somme(d.ttc)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <PrendreRendezVous lien={lien} entreprise={e.structure} />
            <Question lien={lien} e={e} recharger={() => charger(lien)} />
          </>
        )}
      </main>
    </div>
  );
}

function Document({ v, e, fermer }: { v: Vente & { structure: string }; e: Espace; fermer: () => void }) {
  const [msg, setMsg] = useState("");
  const tableau = { structure: { nom: v.structure }, facturation: null, ventes: [] } as unknown as Tableau;
  const d = lignesDocument(v, tableau, null);
  const resume = e.documents.find((x) => x.id === v.id);
  return (
    <div className="space-y-4">
      <button type="button" onClick={fermer} className="min-h-11 font-semibold underline underline-offset-4 print:hidden">{T("← Tous vos documents")}</button>
      <VueDocument d={d} />
      <div className="grid grid-cols-2 gap-2 print:hidden">
        <button type="button" onClick={async () => { try { enregistrer(nomFichier(v, "pdf"), await versPdf({ ...d, rtl: document.documentElement.dir === "rtl" }, pieceFacturX(v))); } catch { setMsg(T("Le fichier n'a pas pu être créé. Réessayez.")); } }} className={`${bouton} border-2 border-route text-route`}>{T("Enregistrer en PDF")}</button>
        <button type="button" onClick={() => window.print()} className={`${bouton} border-2 border-route text-route`}>{T("Imprimer")}</button>
      </div>
      {resume?.lien && <a href={`/signer#${resume.lien}`} className={`${bouton} flex items-center justify-center bg-route text-white print:hidden`}>{T("Lire et signer")}</a>}
      {v.type === "facture" && v.statut === "emis" && e.paiement && <a href={e.paiement} target="_blank" rel="noopener noreferrer" className={`${bouton} flex items-center justify-center bg-gain text-white print:hidden`}>{T("Payer en ligne")}</a>}
      {msg && <p role="alert" className="font-semibold text-perte">{msg}</p>}
    </div>
  );
}

function Question({ lien, e, recharger }: { lien: string; e: Espace; recharger: () => Promise<void> }) {
  const [texte, setTexte] = useState("");
  const [doc, setDoc] = useState("");
  const [photo, setPhoto] = useState("");
  const [panne, setPanne] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  return (
    <section aria-labelledby="question" className="space-y-3 rounded-lg bg-brume p-4 print:hidden">
      <h2 id="question" className="text-lg font-extrabold">{T("Une question, un problème ?")}</h2>
      <label className="block font-semibold">
        {T("Votre message")}
        <textarea value={texte} onChange={(x) => setTexte(x.currentTarget.value)} maxLength={1000} rows={4} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3 text-lg font-normal" />
      </label>
      {e.documents.length > 0 && (
        <label className="block font-semibold">
          {T("Au sujet de (facultatif)")}
          <select value={doc} onChange={(x) => setDoc(x.currentTarget.value)} className="mt-1 h-12 w-full rounded-lg border border-gris/60 bg-white px-3 font-normal">
            <option value="">{T("Rien de précis")}</option>
            {e.documents.map((d) => <option key={d.id} value={d.id}>{T(NOMS[d.type])} {d.numero}</option>)}
          </select>
        </label>
      )}
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" className="size-6" checked={panne} onChange={(x) => setPanne(x.currentTarget.checked)} />
        {T("C'est une panne : il faut venir réparer")}
      </label>
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-3xl border border-asphalte bg-white px-4 font-semibold">
        {photo ? T("Changer la photo") : T("Ajouter une photo (facultatif)")}
        <input type="file" accept="image/*" className="sr-only" onChange={async (x) => { const f = x.currentTarget.files?.[0]; if (f) try { setPhoto(await compresser(f)); } catch { setMsg({ t: T("Cette photo ne peut pas être lue. Choisissez-en une autre."), ok: false }); } }} />
      </label>
      {photo && <img src={photo} alt={T("Votre photo")} className="max-h-48 rounded-lg" />}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`font-semibold ${msg.ok ? "" : "text-perte"}`}>{msg.t}</p>}
      <button type="button" disabled={envoi} onClick={async () => {
        setMsg(null);
        if (texte.trim().length < 2) return setMsg({ t: T("Écrivez votre question."), ok: false });
        setEnvoi(true);
        try {
          if (panne) await base("espace_panne", { p_lien: lien, p_texte: texte.trim(), p_photo: photo || null }, true);
          else await base("espace_demande", { p_lien: lien, p_texte: texte.trim(), p_photo: photo || null, p_vente: doc || null }, true);
          setTexte(""); setPhoto(""); setDoc(""); setPanne(false);
          setMsg({ t: T("Message envoyé. {a} vous répond ici ou par téléphone.", { a: e.structure }), ok: true });
          await recharger();
        } catch (x) { setMsg({ t: S(x instanceof Error ? x.message : "L'action n'a pas abouti. Vérifiez les champs, puis réessayez."), ok: false }); }
        finally { setEnvoi(false); }
      }} className={`${bouton} bg-route text-white`}>{envoi ? T("Un instant…") : T("Envoyer")}</button>
      {e.demandes.length > 0 && (
        <ul className="space-y-2">
          {e.demandes.map((d) => (
            <li key={d.id} className="rounded-lg bg-white p-3">
              <p className="text-sm text-gris">{jour(d.cree_le)}{d.photo ? ` · ${T("avec une photo")}` : ""}</p>
              <p className="whitespace-pre-line">{d.texte}</p>
              {d.reponse ? <p className="mt-2 whitespace-pre-line rounded-lg bg-brume p-2"><span className="font-semibold">{T("Réponse de {a} :", { a: e.structure })}</span> {d.reponse}</p> : <p className="mt-1 text-sm text-gris">{T("En attente de réponse.")}</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-gris">{T("Votre message et votre photo sont gardés chez l'entreprise, rien d'autre.")}</p>
    </section>
  );
}
