"use client";
// Dicter au lieu de taper : le micro du téléphone écrit le texte. Rien ne s'affiche si le navigateur ne sait pas le faire.
import { useEffect, useRef, useState } from "react";
import { langueCourante, t as T } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";
import type { PropsPro } from "@/lib/pro";

type Reco = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const REGIONS: Record<string, string> = { fr: "fr-FR", en: "en-GB", es: "es-ES", de: "de-DE", ar: "ar-SA", it: "it-IT", pt: "pt-PT", nl: "nl-NL", tr: "tr-TR", pl: "pl-PL", ro: "ro-RO", hr: "hr-HR", sl: "sl-SI", is: "is-IS" };

/** continu : la personne parle aussi longtemps qu'elle veut. Le texte s'affiche pendant qu'elle parle (enDirect), et s'ajoute quand elle s'arrête. */
export function Dicter({ ajouter, continu = false, libelle, enDirect }: { ajouter: (texte: string) => void; continu?: boolean; libelle?: string; enDirect?: (texte: string) => void }) {
  const [ok, setOk] = useState(false);
  const [ecoute, setEcoute] = useState(false);
  const [direct, setDirect] = useState("");
  const reco = useRef<Reco | null>(null);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Reco; webkitSpeechRecognition?: new () => Reco };
    setOk(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => reco.current?.stop();
  }, []);
  if (!ok) return null;
  const demarrer = () => {
    if (ecoute) return reco.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => Reco; webkitSpeechRecognition?: new () => Reco };
    const R = (w.SpeechRecognition || w.webkitSpeechRecognition)!;
    const r = new R();
    r.lang = REGIONS[langueCourante()] ?? "fr-FR";
    // Les mots s'affichent dès qu'ils sont entendus, puis le texte final s'ajoute à la fin.
    r.interimResults = true;
    r.continuous = continu;
    let dit = "";
    r.onresult = (e) => {
      // Sur certains Android, chaque morceau répète le précédent : on ne garde que le plus long.
      const morceaux: string[] = [];
      for (const x of Array.from(e.results)) {
        const m = x[0].transcript.trim();
        const avant = morceaux[morceaux.length - 1];
        if (avant !== undefined && m.toLowerCase().startsWith(avant.toLowerCase())) morceaux[morceaux.length - 1] = m;
        else if (m) morceaux.push(m);
      }
      dit = morceaux.join(" ").replace(/\s+/g, " ").trim();
      setDirect(dit);
      enDirect?.(dit);
    };
    r.onend = () => { setEcoute(false); setDirect(""); if (dit) ajouter(dit); dit = ""; };
    r.onerror = () => { setEcoute(false); setDirect(""); };
    reco.current = r;
    setEcoute(true);
    try { r.start(); } catch { setEcoute(false); }
  };
  return (
    <span className="block space-y-1">
    <button type="button" onClick={demarrer} aria-pressed={ecoute} title={T("Le texte dicté passe par la reconnaissance vocale de votre téléphone.")}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-semibold ${ecoute ? "border-perte bg-perte text-white" : "border-route text-route"}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
      {ecoute ? T("J'écoute… touchez pour arrêter") : libelle ?? T("Dicter")}
    </button>
    {ecoute && (
      <span role="status" aria-live="polite" className="block rounded-lg border-2 border-dashed border-perte bg-white p-2 text-[0.95rem]">
        {direct || <span className="text-gris">{T("Parlez, le texte s'écrit ici…")}</span>}
      </span>
    )}
    </span>
  );
}

/** Ajoute le texte dicté à la fin, avec un espace. */
export const suite = (avant: string, texte: string) => (avant.trim() ? `${avant.trimEnd()} ${texte}` : texte);

const DE_BASE = [
  "Travaux réalisés conformément au devis.",
  "Chantier laissé propre, gravats évacués.",
  "Le client a été prévenu et a donné son accord.",
  "Pièce commandée, intervention à reprogrammer.",
  "Merci pour votre confiance.",
];

/** Les phrases qu'on écrit tout le temps : un clic pour les ajouter. Gardées sur ce téléphone. */
export function PhrasesPretes({ texte, ajouter, t, faire, droit }: { texte: string; ajouter: (phrase: string) => void } & Partial<Pick<PropsPro, "t" | "faire" | "droit">>) {
  // Avec l'équipe : les phrases sont partagées. Les anciennes phrases gardées sur ce téléphone restent visibles.
  const [mes, setMes] = useStocke<string[]>("pro-phrases", []);
  const [ouvert, setOuvert] = useState(false);
  const equipe = t?.phrases ?? [];
  // Tant que la base ne renvoie pas encore les phrases de l'équipe, on garde le fonctionnement sur le téléphone.
  const partage = Boolean(t && faire && t.phrases !== undefined);
  const textesEquipe = equipe.map((x) => x.texte);
  const locales = mes.filter((x) => !textesEquipe.includes(x));
  const base = DE_BASE.map((x) => T(x)).filter((x) => !textesEquipe.includes(x) && !mes.includes(x));
  const neuf = texte.trim();
  const connu = [...textesEquipe, ...locales, ...base].includes(neuf);
  const peutRetirer = (par: string | null) => par === t?.moi.id || Boolean(droit?.("equipe"));
  const puce = (x: string, retirer?: () => void, etiquette?: string) => (
    <span key={`${etiquette ?? ""}${x}`} className="inline-flex items-center rounded-3xl border border-asphalte bg-white">
      <button type="button" onClick={() => ajouter(x)} className="min-h-11 px-3 text-start text-sm font-semibold">{x}</button>
      {retirer && <button type="button" aria-label={T("Retirer « {a} »", { a: x })} onClick={retirer} className="min-h-11 px-2 text-sm">×</button>}
    </span>
  );
  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="min-h-11 font-semibold underline underline-offset-4">{T("Phrases toutes prêtes")}</button>
      {ouvert && (
        <div className="space-y-2 rounded-lg bg-brume p-3">
          {partage && equipe.length > 0 && <p className="text-sm font-semibold text-gris">{T("Phrases de l'équipe")}</p>}
          <div className="flex flex-wrap gap-2">
            {equipe.map((x) => puce(x.texte, peutRetirer(x.par) ? () => { if (confirm(T("Retirer cette phrase pour toute l'équipe ?"))) void faire!("phrase_retirer", { p_id: x.id }, T("Phrase retirée.")); } : undefined, "e"))}
            {locales.map((x) => puce(x, () => setMes(mes.filter((y) => y !== x)), "l"))}
            {base.map((x) => puce(x, undefined, "b"))}
          </div>
          {partage && locales.length > 0 && (
            <button type="button" onClick={async () => {
              for (const x of locales) if (!(await faire!("phrase", { p_structure: t!.structure.id, p_texte: x }))) return;
              setMes([]);
            }} className="min-h-11 font-semibold underline underline-offset-4">{T("Partager mes phrases avec l'équipe")}</button>
          )}
          {neuf.length > 3 && !connu && (
            <button type="button" onClick={() => partage ? faire!("phrase", { p_structure: t!.structure.id, p_texte: neuf.slice(0, 300) }, T("Phrase gardée pour toute l'équipe.")) : setMes([neuf.slice(0, 300), ...mes].slice(0, 30))} className="min-h-11 font-semibold underline underline-offset-4">
              {partage ? T("Garder ce texte pour toute l'équipe") : T("Garder ce texte comme phrase toute prête")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
