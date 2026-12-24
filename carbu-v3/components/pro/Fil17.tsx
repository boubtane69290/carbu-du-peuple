"use client";
// Paquet 17 : la discussion de chaque chantier. Texte, photo, message vocal, @collègue, message urgent, « vu par ».
import { useEffect, useRef, useState } from "react";
import { Dicter, suite } from "@/components/pro/Dicter";
import { PhotoJointe } from "@/components/pro/Fichiers";
import { Bloc, Bouton } from "@/components/pro/ui";
import { locale, t as T } from "@/lib/langue";
import { base, type Projet, type PropsPro, type Tableau } from "@/lib/pro";
import { pourEnvoi } from "@/lib/stockage-fichiers";

export type MessageFil = NonNullable<Tableau["fil"]>[number];
const quand = (iso: string) => new Date(iso).toLocaleString(locale(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const luLe = (t: Tableau, membre: string, projet: string) => (t.fil_lus ?? []).find((l) => l.membre === membre && l.projet === projet)?.lu ?? "";

/** Messages pas encore lus par moi, chantier par chantier. */
export function nonLus(t: Tableau, projet?: string) {
  return (t.fil ?? []).filter((f) => (!projet || f.projet === projet) && f.de_id !== t.moi.id && f.quand > luLe(t, t.moi.id, f.projet));
}

/** La discussion d'un chantier, dans sa fiche. */
export function FilChantier({ t, faire, droit, p }: PropsPro & { p: Projet }) {
  const messages = (t.fil ?? []).filter((f) => f.projet === p.id);
  const aLire = nonLus(t, p.id).length;
  useEffect(() => { if (aLire) void base("fil_lu", { p_projet: p.id }).catch(() => {}); }, [aLire, p.id]);
  const equipe = (t.annuaire ?? t.membres).filter((m) => m.id !== t.moi.id);
  return (
    <section className="space-y-3" aria-label={T("Discussion du chantier")}>
      {messages.length === 0 ? <p className="text-gris">{T("Aucun message. Écrivez à l'équipe de ce chantier : une info, une photo, un message vocal.")}</p> : (
        <ol className="space-y-2">
          {messages.map((f) => <UnMessage key={f.id} t={t} faire={faire} f={f} peutRetirer={f.de_id === t.moi.id || droit("trajets") || droit("equipe")} equipe={equipe} />)}
        </ol>
      )}
      <Ecrire faire={faire} p={p} equipe={equipe} />
    </section>
  );
}

function UnMessage({ t, faire, f, peutRetirer, equipe }: Pick<PropsPro, "t" | "faire"> & { f: MessageFil; peutRetirer: boolean; equipe: { id: string; nom: string }[] }) {
  const [piece, setPiece] = useState("");
  const moi = f.de_id === t.moi.id;
  const vus = equipe.filter((m) => m.id !== f.de_id && luLe(t, m.id, f.projet) >= f.quand).map((m) => m.nom);
  const noms = new Map((t.annuaire ?? t.membres).map((m) => [m.id, m.nom]));
  return (
    <li className={`space-y-1 rounded-lg p-3 ${f.urgent ? "border-s-8 border-s-perte bg-white" : moi ? "bg-brume" : "bg-white"}`}>
      <p className="text-sm"><span className="font-semibold">{moi ? T("Vous") : f.de}</span> · <span className="text-gris">{quand(f.quand)}</span>{f.urgent && <span className="ms-2 rounded-full bg-perte px-2 py-0.5 text-xs font-bold text-white">{T("Urgent")}</span>}</p>
      {f.mentions.length > 0 && <p className="text-sm font-semibold">{f.mentions.map((id) => `@${noms.get(id) ?? ""}`).join(" ")}</p>}
      {f.texte && <p className="whitespace-pre-line wrap-anywhere">{f.texte}</p>}
      {f.piece && (piece ? (
        f.piece.startsWith("audio/") ? <audio controls src={piece} className="w-full" /> : /* eslint-disable-next-line @next/next/no-img-element */ <img src={piece} alt={T("Photo envoyée")} className="max-h-72 rounded-lg border border-trait" />
      ) : (
        <button type="button" onClick={async () => setPiece((await base<string>("fil_piece", { p_fil: f.id }).catch(() => "")) || "")} className="min-h-11 font-semibold underline underline-offset-4">
          {f.piece.startsWith("audio/") ? T("Écouter le message vocal") : T("Voir la photo")}
        </button>
      ))}
      <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-gris">
        <span>{moi ? (vus.length ? T("Vu par {a}", { a: vus.join(", ") }) : T("Pas encore vu")) : ""}</span>
        {peutRetirer && <button type="button" onClick={() => confirm(T("Retirer ce message ?")) && faire("fil_retirer", { p_fil: f.id }, T("Message retiré."))} className="min-h-11 underline underline-offset-4">{T("Retirer")}</button>}
      </p>
    </li>
  );
}

function Ecrire({ faire, p, equipe }: Pick<PropsPro, "faire"> & { p: Projet; equipe: { id: string; nom: string }[] }) {
  const [texte, setTexte] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [mentions, setMentions] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [vocal, setVocal] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const envoyer = async () => {
    if (!texte.trim() && !photo && !vocal) return setErreur(T("Écrivez un message."));
    setEnvoi(true); setErreur("");
    const ok = await faire("fil_ecrire", { p_projet: p.id, p_texte: texte, p_urgent: urgent, p_mentions: mentions, p_piece: vocal ?? (photo ? await pourEnvoi(photo) : null) }, T("Message envoyé."));
    setEnvoi(false);
    if (ok) { setTexte(""); setUrgent(false); setMentions([]); setPhoto(null); setVocal(null); }
  };
  return (
    <div className="space-y-2 rounded-lg border border-trait bg-white p-3">
      <label className="block">
        <span className="block font-semibold">{T("Votre message")}</span>
        <textarea value={texte} maxLength={2000} rows={3} onChange={(e) => setTexte(e.currentTarget.value)} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3" />
      </label>
      <Dicter ajouter={(x) => setTexte(suite(texte, x))} />
      {equipe.length > 0 && (
        <fieldset className="space-y-1">
          <legend className="font-semibold">{T("Prévenir un collègue (@)")}</legend>
          <div className="flex flex-wrap gap-2">
            {equipe.map((m) => {
              const on = mentions.includes(m.id);
              return <button key={m.id} type="button" aria-pressed={on} onClick={() => setMentions(on ? mentions.filter((x) => x !== m.id) : [...mentions, m.id])}
                className={`min-h-11 rounded-full border-2 px-3 font-semibold ${on ? "border-asphalte bg-asphalte text-white" : "border-trait bg-white"}`}>@{m.nom}</button>;
            })}
          </div>
        </fieldset>
      )}
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.currentTarget.checked)} className="size-6" />
        <span className="font-semibold">{T("Message urgent")}</span>
      </label>
      {!vocal && <PhotoJointe photo={photo} changer={setPhoto} nom={T("Ajouter une photo")} />}
      {!photo && <Vocal valeur={vocal} changer={setVocal} />}
      {erreur && <p role="alert" className="text-perte">{erreur}</p>}
      <Bouton onClick={envoyer} disabled={envoi}>{envoi ? T("Un instant…") : T("Envoyer")}</Bouton>
    </div>
  );
}

/** Message vocal d'une minute au plus, enregistré sur le téléphone. */
function Vocal({ valeur, changer }: { valeur: string | null; changer: (v: string | null) => void }) {
  const [ok, setOk] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [secondes, setSecondes] = useState(0);
  const [erreur, setErreur] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  useEffect(() => setOk(typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia), []);
  useEffect(() => {
    if (!enCours) return;
    const h = setInterval(() => setSecondes((s) => { if (s + 1 >= 60) rec.current?.stop(); return s + 1; }), 1000);
    return () => clearInterval(h);
  }, [enCours]);
  if (!ok) return null;
  const demarrer = async () => {
    setErreur("");
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((x) => MediaRecorder.isTypeSupported?.(x)) ?? "";
      const r = new MediaRecorder(flux, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      const morceaux: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && morceaux.push(e.data);
      r.onstop = () => {
        flux.getTracks().forEach((x) => x.stop());
        setEnCours(false);
        const blob = new Blob(morceaux, { type: r.mimeType || type || "audio/webm" });
        const lecteur = new FileReader();
        lecteur.onload = () => {
          const brut = String(lecteur.result);
          const net = brut.replace(/^data:audio\/(webm|mp4|ogg)[^,]*?;base64,/, "data:audio/$1;base64,");
          if (!/^data:audio\/(webm|mp4|ogg);base64,/.test(net)) return setErreur(T("Ce téléphone ne peut pas enregistrer de message vocal."));
          changer(net);
        };
        lecteur.readAsDataURL(blob);
      };
      rec.current = r;
      setSecondes(0);
      r.start();
      setEnCours(true);
    } catch {
      setErreur(T("Autorisez le micro pour enregistrer un message vocal."));
    }
  };
  return (
    <div className="space-y-2">
      {valeur ? (
        <div className="space-y-1">
          <audio controls src={valeur} className="w-full" />
          <button type="button" onClick={() => changer(null)} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer le message vocal")}</button>
        </div>
      ) : enCours ? (
        <Bouton style="danger" onClick={() => rec.current?.stop()}>{T("Arrêter ({a} s)", { a: secondes })}</Bouton>
      ) : (
        <Bouton style="clair" onClick={demarrer}>{T("Enregistrer un message vocal")}</Bouton>
      )}
      {erreur && <p role="alert" className="text-perte">{erreur}</p>}
    </div>
  );
}

/** Dans Ma journée : les chantiers où il y a des messages à lire. */
export function DiscussionsALire({ t, aller }: { t: Tableau; aller: (projet: string) => void }) {
  const l = nonLus(t);
  if (!l.length) return null;
  const parChantier = [...l.reduce((m, f) => m.set(f.projet, [...(m.get(f.projet) ?? []), f]), new Map<string, MessageFil[]>())];
  return (
    <Bloc titre={T("Messages des chantiers")} nombre={l.length}>
      <ul className="space-y-2">
        {parChantier.map(([id, fs]) => (
          <li key={id}>
            <button type="button" onClick={() => aller(id)} className={`w-full rounded-lg border-2 p-3 text-start ${fs.some((f) => f.urgent) ? "border-perte" : "border-trait"} bg-white`}>
              <span className="block font-semibold">{t.projets.find((p) => p.id === id)?.nom ?? ""} · {T("{a} nouveau(x)", { a: fs.length })}</span>
              <span className="block text-sm wrap-anywhere">{fs.at(-1)!.de} : {fs.at(-1)!.texte || (fs.at(-1)!.piece?.startsWith("audio/") ? T("Message vocal") : T("Photo"))}</span>
            </button>
          </li>
        ))}
      </ul>
    </Bloc>
  );
}
