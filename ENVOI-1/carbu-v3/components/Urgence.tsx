"use client";

import { useRef, useState } from "react";
import ChoixPays from "@/components/ChoixPays";
import config from "@/data/config.json";
import { lienMaps } from "@/lib/auto";
import { t } from "@/lib/langue";
import { demanderPosition } from "@/lib/lieux";
import { usePays } from "@/lib/ou";
import { urgencesDe } from "@/lib/urgences";

/** Panne sur autoroute : consignes communes des sociétés d'autoroutes françaises. */
const CONSIGNES = [
  "Allumez vos feux de détresse et garez-vous le plus à droite possible, sur la bande d'arrêt d'urgence ou un refuge.",
  "Enfilez votre gilet avant de sortir.",
  "Faites sortir tout le monde par la droite, puis passez derrière la glissière de sécurité.",
  "Appelez depuis une borne orange, qui vous localise. Sinon, composez le 112.",
  "Attendez derrière la glissière. Ne réparez rien, ne traversez jamais.",
  "En France, ne posez pas le triangle sur l'autoroute : c'est trop dangereux.",
];

interface Position {
  lat: string;
  lng: string;
  precision: number; // mètres
}

/** Position exacte, préparée sur le téléphone. Rien ne passe par notre serveur. */
function PartagerPosition() {
  const [etat, setEtat] = useState<"" | "attente" | { erreur: string } | Position>("");
  const [copie, setCopie] = useState(false);
  const lu = typeof etat === "object" && "lat" in etat ? etat : null;
  const lien = lu && `https://www.google.com/maps?q=${lu.lat},${lu.lng}`;
  const texte = lien && `${t("J'ai besoin d'aide. Je suis ici :")} ${lien}`;
  const style = "flex min-h-12 items-center justify-center rounded-lg px-3 text-center font-semibold";

  async function chercher() {
    setEtat("attente");
    setCopie(false);
    try {
      const { coords } = await demanderPosition("", true);
      setEtat({ lat: coords.latitude.toFixed(5), lng: coords.longitude.toFixed(5), precision: Math.round(coords.accuracy) });
    } catch (e) {
      setEtat({ erreur: e instanceof Error ? e.message.trim() : "" });
    }
  }

  return (
    <section className="space-y-2">
      <button type="button" disabled={etat === "attente"} onClick={chercher} className={`${style} w-full bg-route text-white disabled:opacity-60`}>
        {etat === "attente" ? t("Recherche de votre position…") : lu ? t("Actualiser ma position") : t("Partager ma position GPS")}
      </button>
      {typeof etat === "object" && "erreur" in etat && <p role="alert" className="text-perte">{etat.erreur}</p>}
      {lu && texte && (
        <div className="space-y-2 rounded-lg bg-brume p-3">
          <p>
            <span className="text-gris">{t("Votre position :")}</span> <strong dir="ltr" className="font-extrabold tabular-nums select-all">{lu.lat}, {lu.lng}</strong>
          </p>
          <p className="text-sm text-gris">{t("Précise à {n} mètres environ. Vous pouvez aussi la dicter aux secours.", { n: lu.precision })}</p>
          <div className="grid grid-cols-2 gap-2">
            <a className={`${style} bg-gain text-white`} target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(texte)}`}>WhatsApp</a>
            {/* « ?& » : forme comprise par les iPhone et par Android. */}
            <a className={`${style} bg-gain text-white`} href={`sms:?&body=${encodeURIComponent(texte)}`}>SMS</a>
          </div>
          <button type="button" onClick={() => navigator.clipboard.writeText(texte).then(() => setCopie(true), () => {})} className={`${style} w-full border border-gris/60 bg-white`}>
            {copie ? t("Copié") : t("Copier le message")}
          </button>
        </div>
      )}
    </section>
  );
}

/** Bouton rouge présent en haut de tous les écrans, et fenêtre d'urgence. */
export default function Urgence() {
  const fenetre = useRef<HTMLDialogElement | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [defaut] = usePays();
  const [choix, setChoix] = useState<string | null>(null); // ne change pas le pays de l'application
  const pays = choix ?? defaut;
  const { numeros, sur } = urgencesDe(pays);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOuvert(true);
          fenetre.current?.showModal();
        }}
        className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg border-2 border-white bg-perte px-2.5 font-extrabold text-white"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3 2.5 20h19zM12 10v4.5M12 17.2v.1" />
        </svg>
        {t("Urgence")}
      </button>
      <dialog
        ref={fenetre}
        aria-label={t("Urgences sur la route")}
        onClose={() => setOuvert(false)}
        className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-0 text-start text-asphalte backdrop:bg-asphalte/70"
      >
        {ouvert && (
          <div className="space-y-5 p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-2xl leading-tight font-extrabold text-perte">{t("Urgences sur la route")}</h2>
              <button type="button" aria-label={t("Fermer")} onClick={() => fenetre.current?.close()} className="-me-2 grid size-12 shrink-0 place-items-center text-3xl">
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <label className="flex items-center gap-3">
              {t("Vous êtes en :")}
              <ChoixPays id="pays-urgence" valeur={pays} changer={setChoix} style="flex-1 border border-gris/60 bg-white" />
            </label>
            <ul className="space-y-2">
              {numeros.map((x) => (
                <li key={x.nom + x.tel}>
                  <a href={`${x.sms ? "sms" : "tel"}:${x.tel}`} className="flex min-h-14 items-center justify-between gap-3 rounded-lg bg-perte px-4 py-2 text-white active:brightness-90">
                    <span className="text-lg leading-tight font-semibold">{t(x.nom)}</span>
                    <span dir="ltr" className="text-3xl font-extrabold tabular-nums">{x.tel}</span>
                  </a>
                </li>
              ))}
            </ul>
            {!sur && <p className="rounded-lg border-2 border-perte p-3 font-semibold">{t("Nous n'avons pas vérifié les numéros de ce pays. Le 112 marche depuis un mobile dans beaucoup de pays, mais pas partout : demandez le numéro local.")}</p>}
            <PartagerPosition />
            <details open className="rounded-lg border border-trait px-3">
              <summary className="flex min-h-12 cursor-pointer items-center text-lg font-extrabold">{t("En panne sur autoroute ?")}</summary>
              <ol className="list-decimal space-y-2 ps-5 pb-3">
                {CONSIGNES.map((c) => (
                  <li key={c}>{t(c)}</li>
                ))}
              </ol>
            </details>
            <a className="flex min-h-12 items-center justify-center rounded-lg border border-gris/60 px-3 text-center font-semibold" target="_blank" rel="noopener noreferrer" href={lienMaps("depannage", pays, null)}>
              {t("Trouver un dépanneur (hors autoroute)")}
            </a>
            <p className="text-sm text-gris">{t("Sur autoroute, le dépanneur est envoyé par le gestionnaire : passez par la borne ou le 112.")} {t("{app} n'est pas un service de secours.", { app: config.nom })}</p>
          </div>
        )}
      </dialog>
    </>
  );
}
