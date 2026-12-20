"use client";

import Partager from "@/components/Partager";
import { partagerFichiers, telechargerFichier } from "@/lib/partage";
import Tiroir from "@/components/Tiroir";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { estPdf, lirePapiers, lireSauvegarde, nomFichier, type Papier, POIDS_PDF, rangerPapiers, retirerPapier, sauverCoffre } from "@/lib/coffre";
import { locale, t } from "@/lib/langue";
import { compresser } from "@/lib/photo";

const TYPES = ["Carte grise", "Assurance", "Permis de conduire", "Contrôle technique", "Facture", "Photos de la voiture", "Autre"];
const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";
const choix = "flex min-h-12 cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-center font-semibold focus-within:outline-3 focus-within:outline-route";
const titre = (p: Papier) => p.nom || (TYPES.includes(p.type) ? t(p.type) : p.type);
const enDate = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });

function Validite({ fin }: { fin: string }) {
  if (!fin) return null;
  const jours = (Date.parse(`${fin}T23:59`) - Date.now()) / 86_400_000;
  return jours < 0 ? (
    <span className="block font-semibold text-perte">{t("Expiré depuis le {date}", { date: enDate(fin) })}</span>
  ) : jours < 31 ? (
    <span className="block font-semibold">{t("Expire bientôt : {date}", { date: enDate(fin) })}</span>
  ) : (
    <span className="block text-gris">{t("Valable jusqu'au {date}", { date: enDate(fin) })}</span>
  );
}

const enFichiers = (l: Papier[]) =>
  l.map((p, i) => {
    const nom = nomFichier(p, titre(p));
    // Deux factures du même nom ne doivent pas s'écraser.
    const double = l.slice(0, i).filter((x) => nomFichier(x, titre(x)) === nom).length;
    return new File([p.octets], double ? nom.replace(/(\.\w+)$/, `-${double + 1}$1`) : nom, { type: p.mime });
  });

function Montrer({ papier, fermer, supprimer }: { papier: Papier; fermer: () => void; supprimer: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([papier.octets], { type: papier.mime }));
    setUrl(u);
    ref.current?.showModal();
    return () => URL.revokeObjectURL(u);
  }, [papier]);
  return (
    <dialog ref={ref} onClose={fermer} aria-label={titre(papier)} className="m-auto w-full max-w-md rounded-xl bg-white p-4 text-asphalte backdrop:bg-black/70">
      <h3 className="text-2xl font-extrabold wrap-anywhere">{titre(papier)}</h3>
      <Validite fin={papier.fin} />
      {url && papier.mime === "image/jpeg" && (
        <a href={url} target="_blank" rel="noreferrer" className="mt-3 block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={titre(papier)} className="mx-auto max-h-[55dvh] w-auto max-w-full" />
        </a>
      )}
      {url && papier.mime === "application/pdf" && (
        <a href={url} target="_blank" rel="noreferrer" className="mt-4 flex min-h-12 items-center justify-center rounded-lg border-2 border-route px-3 font-semibold text-route">{t("Ouvrir le PDF")}</a>
      )}
      <button type="button" onClick={() => partagerFichiers(enFichiers([papier]))} className="mt-3 min-h-12 w-full rounded-lg border-2 border-route px-3 font-semibold text-route">{t("Partager ce papier")}</button>
      <button type="button" onClick={() => ref.current?.close()} className="mt-3 h-12 w-full rounded-lg bg-route font-semibold text-white">{t("Fermer")}</button>
      <button type="button" onClick={() => confirm(t("Supprimer ce papier ? C'est définitif.")) && supprimer()} className="mt-1 min-h-11 w-full font-semibold text-perte underline underline-offset-4">{t("Supprimer ce papier")}</button>
    </dialog>
  );
}

/** Papiers de la voiture, gardés sur l'appareil seulement. */
export default function Coffre() {
  const [papiers, setPapiers] = useState<Papier[]>([]);
  const [ouvert, setOuvert] = useState<Papier | null>(null);
  const [ajout, setAjout] = useState(false);
  const [choisis, setChoisis] = useState<number[] | null>(null); // papiers cochés, pour en envoyer plusieurs
  const [type, setType] = useState(TYPES[0]);
  const [nom, setNom] = useState("");
  const [fin, setFin] = useState("");
  const [fichier, setFichier] = useState<{ nom: string; mime: Papier["mime"]; octets: ArrayBuffer } | null>(null);
  const [attente, setAttente] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  const relire = () => lirePapiers().then((l) => setPapiers(l.sort((a, b) => TYPES.indexOf(a.type) - TYPES.indexOf(b.type) || b.id - a.id)), () => {});
  useEffect(() => {
    relire();
  }, []);

  async function occupe(f: () => Promise<void>, erreur: string) {
    setAttente(true);
    setMessage(null);
    try {
      await f();
    } catch {
      setMessage({ texte: erreur, erreur: true });
    } finally {
      setAttente(false);
    }
  }
  const plein = () => t("Impossible d'enregistrer : il n'y a plus de place, ou vous êtes en navigation privée.");

  const choisir = (f: File) =>
    occupe(async () => {
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
        const octets = await f.arrayBuffer();
        if (f.size > POIDS_PDF || !estPdf(octets)) throw new Error("PDF refusé");
        setFichier({ nom: f.name, mime: "application/pdf", octets });
      } else {
        const brut = atob((await compresser(f, 2200, 2_500_000)).split(",")[1]);
        setFichier({ nom: t("Photo"), mime: "image/jpeg", octets: Uint8Array.from(brut, (c) => c.charCodeAt(0)).buffer });
      }
    }, t("Ce fichier ne convient pas. Choisissez une photo, ou un PDF de moins de 15 Mo."));

  function fermerAjout() {
    setAjout(false);
    setNom("");
    setFin("");
    setFichier(null);
  }

  function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (!fichier) return setMessage({ texte: t("Ajoutez une photo ou un PDF."), erreur: true });
    occupe(async () => {
      await rangerPapiers([{ id: Date.now(), type, nom: nom.trim().slice(0, 60), fin, mime: fichier.mime, octets: fichier.octets }]);
      await relire();
      fermerAjout();
      setMessage({ texte: t("Papier enregistré."), erreur: false });
    }, plein());
  }

  return (
    <Tiroir titre={t("Coffre-fort : mes papiers")}>
      <p className="mt-1">{t("Carte grise, assurance, factures : gardez-les en photo ou en PDF. Tout reste sur ce téléphone.")}</p>
      {papiers.length > 0 && (
        <ul className="mt-3 space-y-2">
          {papiers.map((p) => (
            <li key={p.id}>
              <button type="button" aria-pressed={choisis ? choisis.includes(p.id) : undefined} onClick={() => (choisis ? setChoisis(choisis.includes(p.id) ? choisis.filter((x) => x !== p.id) : [...choisis, p.id]) : setOuvert(p))} className="flex min-h-16 w-full items-center gap-3 rounded-lg border border-trait bg-white p-3 text-start active:bg-brume">
                {choisis && <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded border-2 text-lg font-extrabold ${choisis.includes(p.id) ? "border-route bg-route text-white" : "border-gris/60"}`}>{choisis.includes(p.id) && "✓"}</span>}
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-8 shrink-0 text-route" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2.5h8l5 5v14H6zM14 2.5v5h5M9 12.5h7M9 16.5h7" />
                </svg>
                <span className="min-w-0">
                  <span className="block text-lg leading-tight font-semibold wrap-anywhere">{titre(p)}</span>
                  {p.nom && <span className="block text-gris">{TYPES.includes(p.type) ? t(p.type) : p.type}</span>}
                  <Validite fin={p.fin} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {choisis ? (
        <div className="mt-3 space-y-1">
          <p>{t("Touchez les papiers à envoyer.")}</p>
          {choisis.length > 0 && <Partager large nom={t("Partager ({n})", { n: choisis.length })} faire={() => partagerFichiers(enFichiers(papiers.filter((p) => choisis.includes(p.id)))).then(() => setChoisis(null))} />}
          <button type="button" onClick={() => setChoisis(null)} className="min-h-11 w-full font-semibold text-route underline underline-offset-4">{t("Annuler")}</button>
        </div>
      ) : (
        papiers.length > 1 && <div className="mt-2"><Partager nom={t("Partager plusieurs papiers")} faire={() => setChoisis([])} /></div>
      )}
      {!ajout && !choisis && <button type="button" onClick={() => { setAjout(true); setMessage(null); }} className="mt-3 min-h-12 w-full rounded-lg border-2 border-route bg-white px-3 font-semibold text-route">{t("Ajouter un papier")}</button>}
      {ajout && (
        <form onSubmit={enregistrer} noValidate className="mt-3 space-y-3 rounded-lg bg-white p-4">
          <label className="block">
            {t("Quel papier ?")}
            <select className={champ} value={type} onChange={(e) => setType(e.currentTarget.value)}>
              {TYPES.map((x) => <option key={x} value={x}>{t(x)}</option>)}
            </select>
          </label>
          <label className={`${choix} border-2 border-route text-route ${attente ? "opacity-60" : ""}`}>
            <span className="min-w-0 wrap-anywhere">{attente ? t("Un instant…") : (fichier?.nom ?? t("Prendre une photo ou choisir un PDF"))}</span>
            <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={attente} onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (f) choisir(f);
            }} />
          </label>
          <label className="block">
            {t("Nom (facultatif)")}
            <input className={champ} autoComplete="off" maxLength={60} value={nom} onChange={(e) => setNom(e.currentTarget.value)} />
          </label>
          <label className="block">
            {t("Date de fin (facultatif)")}
            <input className={champ} type="date" value={fin} onChange={(e) => setFin(e.currentTarget.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { fermerAjout(); setMessage(null); }} className="h-12 rounded-lg border border-gris/60 font-semibold">{t("Annuler")}</button>
            <button type="submit" disabled={attente} className="h-12 rounded-lg bg-route font-semibold text-white disabled:opacity-50">{t("Enregistrer")}</button>
          </div>
        </form>
      )}
      <p role="status" className={`mt-2 font-semibold ${message?.erreur ? "text-perte" : "text-gain"}`}>{message?.texte}</p>
      <p className="mt-2 text-sm text-gris">{t("Gardez aussi les originaux. Si vous perdez ce téléphone ou effacez l'application, les papiers sont perdus : faites une sauvegarde.")}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={attente || papiers.length === 0}
          onClick={() => occupe(async () => {
            telechargerFichier(await sauverCoffre(papiers, titre), `fullx-papiers-${new Date().toLocaleDateString("sv-SE")}.zip`);
            setMessage({ texte: t("Fichier créé. Gardez-le dans un endroit sûr : il contient vos papiers."), erreur: false });
          }, plein())}
          className="min-h-12 rounded-lg border border-gris/60 bg-white px-2 py-2 font-semibold disabled:opacity-50"
        >
          {t("Sauvegarder mes papiers")}
        </button>
        <label className={`${choix} border border-gris/60 bg-white px-2`}>
          {t("Remettre mes papiers")}
          <input type="file" accept=".zip,application/zip" className="sr-only" disabled={attente} onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (f) occupe(async () => {
              const lus = await lireSauvegarde(f);
              if (!lus) return setMessage({ texte: t("Ce fichier n'est pas une sauvegarde de vos papiers."), erreur: true });
              await rangerPapiers(lus);
              await relire();
              setMessage({ texte: t("Vos papiers sont remis."), erreur: false });
            }, plein());
          }} />
        </label>
      </div>
      {ouvert && <Montrer key={ouvert.id} papier={ouvert} fermer={() => setOuvert(null)} supprimer={() => occupe(async () => { await retirerPapier(ouvert.id); setOuvert(null); await relire(); }, plein())} />}
    </Tiroir>
  );
}
