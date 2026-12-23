"use client";
// Messages de l'équipe, avec une photo ou un PDF, et notifications sur le téléphone.
import { Dicter, PhrasesPretes, suite } from "@/components/pro/Dicter";
import { pourEnvoi } from "@/lib/stockage-fichiers";
import { useEffect, useState } from "react";
import { ChoisirFichier, VoirFichier } from "@/components/pro/Fichiers";
import { Bloc, Bouton, carte, Choix, dateHeure, Formulaire, Texte } from "@/components/pro/ui";
import { serveur as S, t as T } from "@/lib/langue";
import { allumer, eteindre, type EtatNotifications, etatNotifications, rafraichir } from "@/lib/notifications";
import { compresser } from "@/lib/photo";
import type { MessagePro, PropsPro } from "@/lib/pro";

interface Joint { nom: string; donnees: string }

/** Photo réduite, ou PDF de 2 Mo au plus. */
export function ChoixJoint({ joint, changer }: { joint: Joint | null; changer: (j: Joint | null) => void }) {
  const [erreur, setErreur] = useState("");
  async function choisir(f: File) {
    setErreur("");
    try {
      if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
        if (f.size > 2_000_000) return setErreur(T("Ce PDF est trop lourd : 2 Mo au maximum. Prenez le papier en photo."));
        const brut = new Uint8Array(await f.arrayBuffer());
        let s = "";
        for (let i = 0; i < brut.length; i += 8192) s += String.fromCharCode(...brut.subarray(i, i + 8192));
        changer({ nom: f.name.slice(0, 80), donnees: `data:application/pdf;base64,${btoa(s)}` });
      } else changer({ nom: T("Photo"), donnees: await compresser(f, 1800, 380_000) });
    } catch {
      setErreur(T("Ce fichier ne peut pas être lu. Choisissez une photo ou un PDF."));
    }
  }
  return (
    <div>
      <ChoisirFichier accept="image/*,application/pdf" choisi={choisir}><span className="min-w-0 py-2 wrap-anywhere">{joint ? joint.nom : T("Joindre une photo ou un PDF (facultatif)")}</span></ChoisirFichier>
      {joint && <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => changer(null)}>{T("Retirer le fichier")}</button>}
      {erreur && <p role="alert" className="mt-1 text-perte">{erreur}</p>}
    </div>
  );
}

/** `a` : destinataire déjà connu ; sinon une liste, ou le responsable pour qui ne peut pas choisir. */
function Ecrire({ t, faire, a: fixe, annuler }: PropsPro & { a?: string; annuler?: () => void }) {
  const equipe = t.membres.filter((m) => m.id !== t.moi.id && m.inscrit);
  const [a, setA] = useState("");
  const [texte, setTexte] = useState("");
  const [joint, setJoint] = useState<Joint | null>(null);
  return (
    <Formulaire
      bouton={T("Envoyer")}
      annuler={annuler}
      envoyer={async () => {
        if (!fixe && equipe.length > 0 && !a) return T("Choisissez à qui envoyer le message.");
        // Un fichier seul suffit : son nom sert de message.
        const message = texte.trim() || joint?.nom;
        if (!message) return T("Écrivez un message.");
        const ok = await faire("message", { p_structure: t.structure.id, p_type: "consigne", p_a: fixe ?? (a || null), p_vehicule: null, p_texte: message, p_fichier: joint ? await pourEnvoi(joint.donnees) : null, p_nom_fichier: joint?.nom ?? "" }, T("Message envoyé."));
        if (!ok) return;
        setTexte("");
        setJoint(null);
        annuler?.();
      }}
    >
      {!fixe && equipe.length > 0 && <Choix nom={T("À")} valeur={a} changer={setA} vide={T("Choisir")} options={equipe.map((m) => [m.id, m.nom])} />}
      <Texte nom={T("Message")} maxLength={1000} valeur={texte} changer={setTexte} />
      <Dicter ajouter={(x) => setTexte(suite(texte, x).slice(0, 1000))} />
      <PhrasesPretes t={t} faire={faire} texte={texte} ajouter={(x) => setTexte(suite(texte, x).slice(0, 1000))} />
      <ChoixJoint joint={joint} changer={setJoint} />
    </Formulaire>
  );
}

export const Fichier = ({ m }: { m: MessagePro }) => (m.fichier ? <VoirFichier id={m.fichier.id} nom={m.fichier.nom || T("Voir le fichier")} pdf={m.fichier.pdf} /> : null);

/** Messages reçus : ceux à lire d'abord, les autres restent à portée de main. */
export function Recus(p: PropsPro) {
  const { t, faire } = p;
  const [repondre, setRepondre] = useState("");
  const recus = t.messages.filter((m) => m.pour_moi);
  const aLire = recus.filter((m) => !m.lu);
  const lus = recus.filter((m) => m.lu).slice(0, 20);
  const un = (m: MessagePro) => (
    <article key={m.id} className={`${carte} ${m.lu ? "" : "border-s-8 border-s-route"}`}>
      <p className="whitespace-pre-line wrap-anywhere">{m.texte}</p>
      <p className="text-sm text-gris">{[m.de, dateHeure(m.quand), m.plaque].filter(Boolean).join(", ")}</p>
      <Fichier m={m} />
      {!m.lu && <Bouton onClick={() => faire("message_lu", { p_message: m.id })}>{T("J'ai lu")}</Bouton>}
      {m.de_id && (repondre === m.id ? <Ecrire {...p} a={m.de_id} annuler={() => setRepondre("")} /> : <Bouton style="clair" onClick={() => setRepondre(m.id)}>{T("Répondre")}</Bouton>)}
    </article>
  );
  if (recus.length === 0) return null;
  return (
    <Bloc titre={T("Messages pour vous")}>
      {aLire.map(un)}
      {lus.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">{T("Messages déjà lus ({a})", { a: lus.length })}</summary>
          <div className="space-y-3 pt-2">{lus.map(un)}</div>
        </details>
      )}
    </Bloc>
  );
}

/** Envoyer, et voir si c'est lu. Sans droit sur l'équipe, le message va au responsable. */
export function Envoyer(p: PropsPro) {
  const { t } = p;
  const choisit = t.membres.some((m) => m.id !== t.moi.id);
  const envoyes = t.messages.filter((m) => m.type === "consigne" && (choisit ? !m.pour_moi : m.de_moi)).slice(0, 10);
  if (!choisit && t.moi.role === "patron") return null;
  return (
    <Bloc titre={choisit ? T("Envoyer une consigne") : T("Écrire au responsable")} range>
      <div className={carte}><Ecrire {...p} /></div>
      {envoyes.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {envoyes.map((m) => (
            <li key={m.id} className="space-y-2 px-4 py-3">
              <p className="whitespace-pre-line wrap-anywhere">{m.texte}</p>
              <Fichier m={m} />
              <p className="text-sm text-gris">
                {T("À")} {m.a}, {m.lu ? <strong className="font-semibold text-gain">{T("lu {a}", { a: dateHeure(m.lu) })}</strong> : T("pas encore lu")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Bloc>
  );
}

/** `discret` : seulement le réglage, dans « Votre compte ». Sinon une invitation, tant que ce n'est pas allumé. */
export function Notifications({ discret = false }: { discret?: boolean }) {
  const [etat, setEtat] = useState<EtatNotifications | null>(null);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    setEtat(etatNotifications());
    if (!discret) rafraichir();
  }, [discret]);
  if (!etat || (etat === "impossible" && !discret) || (etat === "allumees" && !discret)) return null;
  const agir = async (f: () => Promise<unknown>) => {
    setOccupe(true);
    setErreur("");
    try {
      await f();
    } catch (e) {
      setErreur(S((e as Error).message));
    }
    setEtat(etatNotifications());
    setOccupe(false);
  };
  return (
    <div className={discret ? "" : `${carte} mb-6`}>
      {etat === "eteintes" && (
        <>
          {!discret && <p className="font-semibold">{T("Être prévenu sur ce téléphone quand un message arrive, même application fermée ?")}</p>}
          <Bouton style={discret ? "clair" : "fort"} disabled={occupe} onClick={() => agir(allumer)}>{occupe ? T("Un instant…") : T("Activer les notifications")}</Bouton>
        </>
      )}
      {etat === "allumees" && <Bouton style="clair" disabled={occupe} onClick={() => agir(eteindre)}>{T("Arrêter les notifications")}</Bouton>}
      {etat === "installer" && <p>{T("Pour être prévenu des messages sur iPhone, ajoutez d'abord l'application à l'écran d'accueil : bouton Partager, puis « Sur l'écran d'accueil ».")}</p>}
      {etat === "bloquees" && <p>{T("Les notifications sont bloquées. Autorisez-les pour ce site dans les réglages du navigateur.")}</p>}
      {etat === "impossible" && <p className="text-gris">{T("Ce navigateur ne peut pas recevoir de notifications.")}</p>}
      {erreur && <p role="alert" className="mt-1 text-perte">{erreur}</p>}
    </div>
  );
}
