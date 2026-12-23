"use client";
// Dicter au lieu de taper : le micro du téléphone écrit le texte. Rien ne s'affiche si le navigateur ne sait pas le faire.
import { useEffect, useRef, useState } from "react";
import { langueCourante, t as T } from "@/lib/langue";

type Reco = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
const REGIONS: Record<string, string> = { fr: "fr-FR", en: "en-GB", es: "es-ES", de: "de-DE", ar: "ar-SA", it: "it-IT", pt: "pt-PT", nl: "nl-NL", tr: "tr-TR", pl: "pl-PL", ro: "ro-RO", hr: "hr-HR", sl: "sl-SI", is: "is-IS" };

export function Dicter({ ajouter }: { ajouter: (texte: string) => void }) {
  const [ok, setOk] = useState(false);
  const [ecoute, setEcoute] = useState(false);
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
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const texte = Array.from(e.results).map((x) => x[0].transcript).join(" ").trim();
      if (texte) ajouter(texte);
    };
    r.onend = () => setEcoute(false);
    r.onerror = () => setEcoute(false);
    reco.current = r;
    setEcoute(true);
    try { r.start(); } catch { setEcoute(false); }
  };
  return (
    <button type="button" onClick={demarrer} aria-pressed={ecoute} title={T("Le texte dicté passe par la reconnaissance vocale de votre téléphone.")}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-semibold ${ecoute ? "border-perte bg-perte text-white" : "border-route text-route"}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
      {ecoute ? T("J'écoute… touchez pour arrêter") : T("Dicter")}
    </button>
  );
}

/** Ajoute le texte dicté à la fin, avec un espace. */
export const suite = (avant: string, texte: string) => (avant.trim() ? `${avant.trimEnd()} ${texte}` : texte);
