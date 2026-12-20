"use client";

import Partager from "@/components/Partager";
import { partager, partagerFichiers } from "@/lib/partage";
import Tiroir from "@/components/Tiroir";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { code128, ean13, estEan13, ressembleAPaiement } from "@/lib/code-barres";
import { t } from "@/lib/langue";
import { compresser } from "@/lib/photo";
import { useStocke } from "@/lib/stockage";

interface CarteFidelite {
  id: number;
  nom: string;
  numero: string; // vide si seule la photo est gardée
  photo?: string; // quand le code-barres n'a pas pu être lu ou redessiné
}
const AUCUNE: CarteFidelite[] = [];
const MAX = 15; // le stockage du téléphone est limité
const ENSEIGNES = ["TotalEnergies", "E.Leclerc", "Carrefour", "Intermarché", "Coopérative U", "Auchan", "Shell", "BP", "Esso", "Avia", "Eni", "Repsol", "Cepsa", "Galp", "Aral", "Q8", "Orlen", "OMV", "Tesco", "Circle K", "Costco"];
const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

/** Lit le code-barres d'une photo, si le navigateur sait le faire (Android surtout). */
async function lireCode(fichier: File): Promise<{ numero: string; dessinable: boolean } | null> {
  const Lecteur = (window as unknown as { BarcodeDetector?: new () => { detect(i: ImageBitmap): Promise<{ rawValue: string; format: string }[]> } }).BarcodeDetector;
  if (!Lecteur) return null;
  try {
    const [code] = await new Lecteur().detect(await createImageBitmap(fichier));
    if (!code?.rawValue) return null;
    const numero = code.format === "upc_a" && code.rawValue.length === 12 ? `0${code.rawValue}` : code.rawValue;
    return { numero, dessinable: ["ean_13", "upc_a", "code_128"].includes(code.format) && numero.length <= 40 };
  } catch {
    return null;
  }
}

function CodeBarres({ numero }: { numero: string }) {
  const largeurs = estEan13(numero) ? ean13(numero) : code128(numero);
  if (!largeurs) return null;
  const total = largeurs.reduce((s, n) => s + n, 0);
  let x = 10; // marge blanche obligatoire de chaque côté
  const barres = largeurs.map((l, i) => {
    const d = i % 2 === 0 ? `M${x} 0h${l}v60h-${l}z` : "";
    x += l;
    return d;
  });
  return (
    <svg viewBox={`0 0 ${total + 20} 60`} preserveAspectRatio="none" shapeRendering="crispEdges" className="toujours-clair h-40 w-full" role="img" aria-label={numero}>
      <path d={barres.join("")} fill="#000" />
    </svg>
  );
}

/** Carte en grand, à montrer à la caisse. */
function Montrer({ carte, fermer, supprimer }: { carte: CarteFidelite; fermer: () => void; supprimer: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={fermer} aria-label={carte.nom} className="m-auto w-full max-w-md rounded-xl bg-white p-4 text-asphalte backdrop:bg-black/70">
      <h3 className="text-2xl font-extrabold wrap-anywhere">{carte.nom}</h3>
      <div dir="ltr" className="-mx-4 mt-4 px-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {carte.photo ? <img src={carte.photo} alt={t("Photo de la carte")} className="mx-auto max-h-[55dvh] w-auto max-w-full" /> : <CodeBarres numero={carte.numero} />}
        {carte.numero && <p className="mt-2 px-3 text-center text-xl font-semibold tracking-wide wrap-anywhere tabular-nums select-all">{carte.numero}</p>}
      </div>
      <p className="mt-3 text-sm text-gris">{t("Montez la luminosité de l'écran si la caisse ne lit pas le code. Sinon, donnez le numéro.")}</p>
      <div className="mt-3">
        <Partager
          large
          nom={t("Partager cette carte")}
          faire={async () => {
            if (carte.photo) await partagerFichiers([new File([await (await fetch(carte.photo)).blob()], "carte.jpg", { type: "image/jpeg" })]);
            else await partager(`${carte.nom} : ${carte.numero}`);
          }}
        />
      </div>
      <button type="button" onClick={() => ref.current?.close()} className="mt-3 h-12 w-full rounded-lg bg-route font-semibold text-white">{t("Fermer")}</button>
      <button type="button" onClick={() => confirm(t("Supprimer cette carte ?")) && supprimer()} className="mt-1 h-11 w-full font-semibold text-perte underline underline-offset-4">{t("Supprimer cette carte")}</button>
    </dialog>
  );
}

/** Cartes de fidélité, gardées sur le téléphone seulement. Aucune carte de paiement. */
export default function CartesFidelite() {
  const [cartes, setCartes] = useStocke<CarteFidelite[]>("fidelite", AUCUNE);
  const [ouverte, setOuverte] = useState<CarteFidelite | null>(null);
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState("");
  const [numero, setNumero] = useState("");
  const [photo, setPhoto] = useState<string | undefined>();
  const [attente, setAttente] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  function vider() {
    setNom("");
    setNumero("");
    setPhoto(undefined);
    setMessage(null);
  }

  async function photographier(fichier: File) {
    setAttente(true);
    setMessage(null);
    try {
      const code = await lireCode(fichier);
      if (code && ressembleAPaiement(code.numero)) throw new Error(t("C'est le numéro d'une carte de paiement. Pour votre sécurité, il n'est pas enregistré."));
      if (code?.dessinable) {
        setNumero(code.numero);
        setPhoto(undefined);
        setMessage({ texte: t("Code-barres lu. Vérifiez le numéro."), erreur: false });
      } else {
        setPhoto(await compresser(fichier, 1000, 130_000));
        setMessage({ texte: t("La photo sera affichée à la caisse. Vous pouvez aussi écrire le numéro."), erreur: false });
      }
    } catch (e) {
      setMessage({ texte: e instanceof Error && e.message.length > 25 ? e.message : t("La photo n'a pas pu être lue. Écrivez le numéro de la carte."), erreur: true });
    } finally {
      setAttente(false);
    }
  }

  function enregistrer(e: FormEvent) {
    e.preventDefault();
    const n = numero.trim().replace(/^[\d\s-]+$/, (s) => s.replace(/[\s-]/g, ""));
    const refus = !nom.trim()
      ? t("Écrivez le nom de la carte.")
      : !n && !photo
        ? t("Écrivez le numéro ou prenez la carte en photo.")
        : ressembleAPaiement(n)
          ? t("C'est le numéro d'une carte de paiement. Pour votre sécurité, il n'est pas enregistré.")
          : n && !photo && !code128(n)
            ? t("Vérifiez le numéro de la carte.")
            : null;
    if (refus) return setMessage({ texte: refus, erreur: true });
    setCartes([...cartes, { id: Date.now(), nom: nom.trim().slice(0, 40), numero: n, ...(photo ? { photo } : {}) }]);
    vider();
    setAjout(false);
  }

  return (
    <Tiroir titre={t("Mes cartes de fidélité")}>
      <p className="mt-1">{t("Montrez votre code-barres à la caisse, sans sortir la carte. Tout reste sur ce téléphone.")}</p>
      {cartes.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-2">
          {cartes.map((c) => (
            <li key={c.id} className="min-w-0">
              <button type="button" onClick={() => setOuverte(c)} className="flex h-24 w-full flex-col justify-between rounded-lg bg-route p-3 text-start text-white active:opacity-80">
                <span className="line-clamp-2 text-lg leading-tight font-extrabold wrap-anywhere">{c.nom}</span>
                <span dir="ltr" className="text-sm tabular-nums">{c.numero ? `… ${c.numero.slice(-4)}` : t("Photo")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!ajout && cartes.length < MAX && (
        <button type="button" onClick={() => setAjout(true)} className="mt-3 h-12 w-full rounded-lg border-2 border-route bg-white font-semibold text-route">{t("Ajouter une carte")}</button>
      )}
      {ajout && (
        <form onSubmit={enregistrer} noValidate className="mt-3 space-y-3 rounded-lg bg-white p-4">
          <label className="block">
            {t("Nom de la carte")}
            <input className={champ} list="enseignes-fidelite" autoComplete="off" maxLength={40} value={nom} onChange={(e) => setNom(e.currentTarget.value)} />
            <datalist id="enseignes-fidelite">
              {ENSEIGNES.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </label>
          <label className={`flex min-h-12 cursor-pointer items-center justify-center rounded-lg border-2 border-route px-4 text-center font-semibold text-route focus-within:outline-3 focus-within:outline-route ${attente ? "opacity-60" : ""}`}>
            {attente ? t("Un instant…") : t("Photographier le code-barres")}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={attente}
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (f) photographier(f);
              }}
            />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={photo} alt={t("Photo de la carte")} className="mx-auto max-h-48 rounded-lg" />}
          <label className="block">
            {t("Numéro sous le code-barres")}
            <input className={champ} dir="ltr" inputMode="text" autoComplete="off" maxLength={40} value={numero} onChange={(e) => setNumero(e.currentTarget.value)} />
          </label>
          <p className="text-sm text-gris">{t("N'enregistrez jamais une carte bancaire ou une carte qui sert à payer. Pour payer, utilisez Google Wallet ou Apple Pay.")}</p>
          <p role="status" className={message?.erreur ? "text-perte" : "font-semibold text-gain"}>{message?.texte}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { vider(); setAjout(false); }} className="h-12 rounded-lg border border-gris/60 font-semibold">{t("Annuler")}</button>
            <button type="submit" disabled={attente} className="h-12 rounded-lg bg-route font-semibold text-white disabled:opacity-50">{t("Enregistrer")}</button>
          </div>
        </form>
      )}
      {ouverte && <Montrer key={ouverte.id} carte={ouverte} fermer={() => setOuverte(null)} supprimer={() => { setCartes(cartes.filter((c) => c.id !== ouverte.id)); setOuverte(null); }} />}
    </Tiroir>
  );
}
