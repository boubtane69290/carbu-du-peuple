"use client";

import Link from "next/link";
import { useState } from "react";
import ChoixLangue from "@/components/ChoixLangue";
import ChoixPays, { nomPays, phrasePrix, statutReel } from "@/components/ChoixPays";
import PrixDuJour, { useTendance } from "@/components/PrixDuJour";
import config from "@/data/config.json";
import { langueCourante, t, useLangue } from "@/lib/langue";
import { usePays } from "@/lib/ou";
import { useStocke } from "@/lib/stockage";
import { proConfigure } from "@/lib/pro";
import { signalementsActifs } from "@/lib/signalements";
import MoinsCher from "@/components/MoinsCher";
import Urgence from "@/components/Urgence";
import Installer from "@/components/Installer";
import { AVEC_HORAIRES } from "@/components/Filtres";

/** Une option de l'application. `limite` : ce qui change ou manque dans le pays choisi. */
interface Option {
  nom: string;
  texte: string;
  trace: string;
  limite?: string | false;
}

const ICONES = {
  station: "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M7 7h5v4H7zM15 12h2a1 1 0 0 1 1 1v4a1.5 1.5 0 0 0 3 0V9l-3-3",
  route: "M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 18h6a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6",
  borne: "M13.5 2 5 13.5h5.5L9.5 22 19 9.8h-6z",
  tendance: "M3 17l6-6 4 4 8-9M15 6h6v6",
  economie: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 8.5a4 4 0 1 0 0 7M7.5 11h5M7.5 13.5h5",
  camion: "M2 5h12v11H2zM14 9h4l4 4v3h-8zM6.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  carte: "M9 4 3 6.5v13L9 17l6 2.5 6-2.5V4l-6 2.5zM9 4v13M15 6.5v13",
  alerte: "M6 10a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10zM10 20.5a2.2 2.2 0 0 0 4 0",
  cout: "M3 17h18M5 17l1.5-5.5A2 2 0 0 1 8.4 10h7.2a2 2 0 0 1 1.9 1.5L19 17v3M5 17v3M8 14h.1M16 14h.1M12 3v4M10 5h4",
  peage: "M6 19 9 5M18 19 15 5M12 5v2M12 10.5v3M12 17v2",
  services: "M12 3v3M12 10a4 4 0 0 0-4 4v6h8v-6a4 4 0 0 0-4-4zM9 6h6M4 12l1.5 1.5M20 12l-1.5 1.5M8 16h8",
  signaler: "M5 21V4M5 5h13l-3 4.5 3 4.5H5",
  horloge: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2",
  frontiere: "M12 2v3M12 8v3M12 14v3M12 20v2M8 12H2M5 9l-3 3 3 3M16 12h6M19 9l3 3-3 3",
  ticket: "M6 2.5h12v19l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  carnet: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 3v18M11.5 8H16M11.5 12H16",
};

/** Tout ce qui n'est pas l'un des trois grands boutons. Chargé seulement quand on l'ouvre. */
function ToutesLesOptions({ pays }: { pays: string }) {
  const td = useTendance(pays);
  const lu = td && td !== "panne" ? td : null;
  const prix = statutReel(pays, td) === "stations";
  const france = pays === "FR";

  const options: Option[] = [
    {
      nom: t("La station la moins chère"),
      texte: t("Les prix officiels, du moins cher au plus cher, autour de vous ou près d'une ville."),
      trace: ICONES.station,
      limite: !prix && t("Ici : les stations les plus proches, sans les prix."),
    },
    {
      nom: t("Pénuries et signalements"),
      texte: t("Les stations sans carburant sont indiquées. En un appui, prévenez les autres : rupture, station fermée, prix différent."),
      trace: ICONES.signaler,
      limite: !signalementsActifs && (france ? t("Pour le moment : les ruptures déclarées à l'État. Les signalements des conducteurs arrivent bientôt.") : t("Bientôt disponible.")),
    },
    {
      nom: t("Ouvert maintenant"),
      texte: t("Les stations ouvertes et les automates 24h/24, pour ne pas trouver porte close la nuit."),
      trace: ICONES.horloge,
      limite: !AVEC_HORAIRES.includes(pays) && t("Pas disponible ici, car les horaires ne sont pas publics."),
    },
    {
      nom: t("Moins cher de l'autre côté de la frontière"),
      texte: t("À moins de 40 km d'un autre pays, vous voyez combien vous gagnez en y faisant le plein, route comprise."),
      trace: ICONES.frontiere,
      limite: !["FR", "ES", "IT"].includes(pays) && t("Disponible en France, en Espagne et en Italie."),
    },
    {
      nom: t("Les stations sur votre trajet"),
      texte: t("Indiquez votre départ et votre arrivée : vous voyez où vous arrêter."),
      trace: ICONES.route,
      limite: !france && !!lu && !lu.capacites.trajetMonde && t("Ici : le trajet s'ouvre dans Google Maps pour le moment."),
    },
    {
      nom: t("Les bornes électriques"),
      texte: t("La puissance, les prises et les places libres, quand l'opérateur les donne."),
      trace: ICONES.borne,
      limite: !france && t("Ici : les bornes les plus proches, sans les places libres."),
    },
    {
      nom: t("Le prix du jour et la tendance"),
      texte: t("Savoir si le carburant monte ou descend, pour choisir le bon moment."),
      trace: ICONES.tendance,
      limite: !!lu && !lu.gazole && !lu.essence && t("Ici : la tendance mondiale seulement, sans le prix du pays."),
    },
    {
      nom: t("La carte avec les prix"),
      texte: t("Tous les prix d'un coup d'œil. Touchez celui qui vous va."),
      trace: ICONES.carte,
      limite: !prix && t("Pas disponible ici, car il faut les prix des stations."),
    },
    {
      nom: t("L'alerte prix"),
      texte: t("Vous fixez un prix, l'application vous prévient quand vos stations favorites y arrivent."),
      trace: ICONES.alerte,
      limite: !prix && t("Pas disponible ici, car il faut les prix des stations."),
    },
    {
      nom: t("Le coût de votre trajet"),
      texte: t("Le carburant et les péages, aller-retour, partagés entre passagers."),
      trace: ICONES.peage,
      limite: !prix && t("Pas disponible ici, car il faut les prix des stations."),
    },
    {
      nom: t("Votre vraie économie"),
      texte: t("Ce que vous gagnez sur un plein, une fois le détour payé. Et le total de l'année dans votre carnet."),
      trace: ICONES.economie,
      limite: !prix && t("Pas disponible ici, car il faut les prix des stations."),
    },
    {
      nom: t("Les services des stations"),
      texte: t("AdBlue, lavage, toilettes, douches, cartes pro acceptées : filtrez selon votre besoin."),
      trace: ICONES.services,
      limite: !france && t("Disponible en France seulement."),
    },
    {
      nom: t("Le mode poids lourd"),
      texte: t("Les stations avec une piste adaptée aux camions."),
      trace: ICONES.camion,
      limite: !france && t("Ici : l'accès des camions est à vérifier sur place."),
    },
    {
      nom: t("Votre carnet et vos rappels"),
      texte: t("Carburant, péages, assurance, amendes : toutes vos dépenses et votre budget du mois. Et la vidange à ne pas oublier."),
      trace: ICONES.carnet,
    },
    {
      nom: t("Mon véhicule"),
      texte: t("Votre consommation estimée, l'entretien à prévoir, et les garages ou lavages proches."),
      trace: ICONES.cout,
    },
    {
      nom: t("Coffre-fort : mes papiers"),
      texte: t("Carte grise, assurance, factures : gardez-les en photo ou en PDF. Tout reste sur ce téléphone."),
      trace: "M6 2.5h8l5 5v14H6zM14 2.5v5h5M9 12.5h7M9 16.5h7",
    },
    {
      nom: t("J'ai prêté ma voiture"),
      texte: t("Notez à qui et à quelles dates. Si une amende arrive, vous savez qui conduisait."),
      trace: "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM1.5 20a6.5 6.5 0 0 1 13 0M15 8h7M19 5l3 3-3 3",
    },
    {
      nom: t("Calculs et aide"),
      texte: t("Le coût de 100 km, réparer ou changer, le temps de charge, la conversion des prix et les mots de la voiture."),
      trace: "M6 3h12v18H6zM9 7h6M9 12h.1M12 12h.1M15 12h.1M9 16h.1M12 16h.1M15 16h.1",
    },
    {
      nom: t("Les rappels constructeurs"),
      texte: t("Airbags Takata, freins, risque d'incendie : vérifiez si votre modèle est rappelé."),
      trace: "M12 3 4 6v6c0 4.5 3.3 7.7 8 9 4.7-1.3 8-4.5 8-9V6zM12 8v4.5M12 15.8v.1",
      limite: !france && t("Base officielle française, textes en français."),
    },
    {
      nom: t("Où est garée ma voiture ?"),
      texte: t("Un appui en vous garant, un autre pour y revenir à pied."),
      trace: "M12 21.5s7-6.3 7-11.5a7 7 0 1 0-14 0c0 5.2 7 11.5 7 11.5zM10 13V7h2.5a2 2 0 0 1 0 4H10",
    },
    {
      nom: t("Le bouton Urgence"),
      texte: t("Les numéros de secours du pays, votre position à envoyer et les consignes en cas de panne sur autoroute."),
      trace: "M12 3 2.5 20h19zM12 10v4.5M12 17.2v.1",
    },
    {
      nom: t("La lecture des tickets"),
      texte: t("Prenez le ticket en photo : les litres, le prix et la date se remplissent tout seuls."),
      trace: ICONES.ticket,
    },
  ];

  const pro = [
    t("Savoir qui a pris chaque véhicule, quand, et retrouver le conducteur en cas d'amende"),
    t("Suivre les pannes et les entretiens à faire"),
    t("Photographier les tickets et préparer la TVA et le rapport du mois pour le comptable"),
    t("Donner à chaque personne les droits qu'il lui faut"),
    t("Jamais de suivi GPS des salariés pendant la route"),
  ];

  return (
    <>
      <section className="bg-white px-4 pt-2 pb-7">
        <PrixDuJour pays={pays} td={td} />
        <p className="mt-4 rounded-lg bg-brume p-3">
          <strong className="font-semibold">{nomPays(pays)}.</strong> {phrasePrix(pays, td)}
        </p>
        <ul className="mt-4 divide-y divide-trait">
          {options.map((o) => (
            <li key={o.trace}>
              <details>
                <summary className="flex min-h-13 cursor-pointer items-center gap-3 py-1.5">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 shrink-0 text-route" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d={o.trace} />
                  </svg>
                  <h3 className="text-lg leading-snug font-semibold">{o.nom}</h3>
                </summary>
                <div className="ps-10 pb-3">
                  <p>{o.texte}</p>
                  {o.limite && <p className="mt-1 text-gris">{o.limite}</p>}
                </div>
              </details>
            </li>
          ))}
        </ul>
        <div className="mt-6"><Installer /></div>
      </section>

      <section className="bg-asphalte px-4 py-7 text-white">
        <h2 className="text-2xl leading-tight font-extrabold">{t("Vous êtes professionnel ?")}</h2>
        <p className="mt-2">{t("Artisan, livreur, transporteur, taxi, auto-école ou loueur : gérez vos véhicules depuis le téléphone.")}</p>
        <ul className="mt-4 space-y-2.5">
          {pro.map((p) => (
            <li key={p} className="flex gap-3">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-signal" fill="none" stroke="currentColor" strokeWidth="3.5">
                <path d="m4 12.5 5.5 5.5L20 6.5" />
              </svg>
              {p}
            </li>
          ))}
        </ul>
        {(!france || langueCourante() !== "fr") && <p className="mt-4">{t("L'Espace Pro est dans votre langue et dans votre monnaie. Les règles sur les amendes et la comptabilité sont celles de la France.")}</p>}
        <Link href="/pro" className="mt-5 flex h-14 items-center justify-center rounded-lg bg-white text-lg font-extrabold text-asphalte">
          {t("Gérer mon entreprise")}
        </Link>
      </section>
    </>
  );
}

const BOUTONS = [
  { vers: "/particulier", nom: "Trouver du carburant", trace: ICONES.station },
  { vers: "/particulier#trajet", nom: "Trouver des stations sur votre trajet", trace: ICONES.route },
  { vers: "/particulier#auto", nom: "Mon véhicule", trace: ICONES.cout },
  { vers: "/particulier#cout", nom: "Le coût de votre trajet", trace: ICONES.economie },
];
// Pour les pros : de vrais raccourcis, chacun ouvre directement le bon onglet de l'Espace Pro.
const RACCOURCIS_PRO = [
  { vers: "/pro#journee", nom: "Ma journée", texte: "Pointage, missions et messages du jour", trace: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2" },
  { vers: "/pro#devis", nom: "Devis et factures", texte: "En quelques minutes, même dictés à la voix", trace: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" },
  { vers: "/pro#chantiers", nom: "Chantiers", texte: "Tâches, photos avant et après, bons signés", trace: "M3 21h18M5 21V10l7-6 7 6v11M9 21v-6h6v6" },
  { vers: "/pro#flotte", nom: "Véhicules", texte: "Qui a pris quel véhicule, réservations", trace: "M2 5h12v11H2zM14 9h4l4 4v3h-8zM6.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" },
  { vers: "/pro#tickets", nom: "Frais", texte: "Tickets en photo, notes de restaurant, bilan PDF", trace: "M6 2.5h12v19l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" },
  { vers: "/pro#gestion", nom: "Clients et équipe", texte: "Clients, relances, droits de chacun", trace: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5" },
];
const PROFILS = [["particulier", "Particulier"], ["pro", "Professionnel"]] as const;

export default function Accueil() {
  const [langue, setLangue] = useLangue();
  const [pays, setPays] = usePays();
  const [ouvert, setOuvert] = useState(false);
  const [profil, setProfil] = useStocke<string>("profil", "particulier");

  return (
    <main className="mx-auto min-h-dvh max-w-xl">
      <div className="px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-4">
        <div className="flex gap-2">
          <ChoixLangue valeur={langue} changer={setLangue} style="border border-gris/40 bg-white" />
          <ChoixPays valeur={pays} changer={setPays} style="flex-1 border border-gris/40 bg-white" />
        </div>
        <div className="mt-8 flex items-center justify-between gap-3">
          <h1 className="text-6xl leading-none font-extrabold tracking-tighter">{config.nom}</h1>
          <Urgence />
        </div>
        <p className="mt-3 text-2xl leading-tight font-semibold tracking-tight text-gris">{t("Le carburant le moins cher et la gestion d'entreprise")}</p>

        <fieldset className="mt-7">
          <legend className="font-semibold">{t("Vous êtes :")}</legend>
          <div className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-asphalte/7 p-1">
            {PROFILS.map(([cle, nom]) => (
              <button key={cle} type="button" aria-pressed={(profil === "pro") === (cle === "pro")} onClick={() => setProfil(cle)}
                className={`min-h-12 rounded-full px-2 py-1 text-lg leading-tight font-extrabold wrap-anywhere ${(profil === "pro") === (cle === "pro") ? "bg-white shadow-sm" : ""}`}>
                {t(nom)}
              </button>
            ))}
          </div>
        </fieldset>

        {profil !== "pro" && <MoinsCher key={pays} pays={pays} />}

        {profil === "pro" ? (
          <nav aria-label={t("Choisir un mode")} className="mt-4 space-y-3">
            <Link href="/pro" className="flex min-h-20 items-center gap-4 rounded-xl bg-signal p-4 text-asphalte active:brightness-95">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-10 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICONES.camion} /></svg>
              <span>
                <span className="block text-2xl leading-tight font-extrabold">{t("Gérer mon entreprise")}</span>
                <span className="block font-semibold">{t("Gratuit, sur le téléphone, pour toute l'équipe")}</span>
              </span>
            </Link>
            <ul className="grid grid-cols-2 gap-3">
              {RACCOURCIS_PRO.map((r) => (
                <li key={r.vers}>
                  <Link href={r.vers} className="flex h-full min-h-32 flex-col justify-between gap-2 rounded-xl bg-white p-4 text-asphalte active:brightness-95">
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-8 shrink-0 text-route" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={r.trace} /></svg>
                    <span>
                      <span className="block text-lg leading-tight font-extrabold wrap-anywhere">{t(r.nom)}</span>
                      <span className="block text-sm leading-snug text-gris">{t(r.texte)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <MoinsCher key={pays} pays={pays} />
            <Link href="/particulier" className="flex min-h-16 items-center gap-4 rounded-xl bg-white p-4 text-asphalte active:brightness-95">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-8 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICONES.station} /></svg>
              <span className="text-lg leading-tight font-extrabold">{t("Carburant le moins cher, près de vous et sur votre trajet")}</span>
            </Link>
          </nav>
        ) : (
        <nav aria-label={t("Choisir un mode")} className="mt-4 grid grid-cols-2 gap-3">
          {BOUTONS.map((b, i) => (
            <Link key={b.vers} href={b.vers} className={`flex min-h-32 flex-col justify-between gap-2 rounded-xl p-4 text-asphalte active:brightness-95 ${i === 0 ? "bg-signal" : "bg-white"}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-9 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={b.trace} />
              </svg>
              <span className="text-lg leading-tight font-extrabold wrap-anywhere">{t(b.nom)}</span>
            </Link>
          ))}
        </nav>
        )}
        {profil !== "pro" && proConfigure && <Link href="/particulier#compte" className="mt-3 flex min-h-11 items-center font-semibold underline underline-offset-4">{t("Mon compte : garder mes données")}</Link>}
      </div>

      {profil !== "pro" && <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="mx-4 flex min-h-16 w-[calc(100%-2rem)] items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-start">
        <span>
          <span className="block text-lg font-extrabold">{t("Toutes les options")}</span>
          <span className="block text-gris">{t("Prix du jour, alertes, installation, Espace Pro")}</span>
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-7 shrink-0 text-route ${ouvert ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 9 7 7 7-7" />
        </svg>
      </button>}
      {ouvert && profil !== "pro" && <ToutesLesOptions pays={pays} />}

      <p className="px-4 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-[0.95rem]">
        {t("Gratuit, avec les prix officiels des États. Application indépendante.")}{" "}
        <Link href="/prix-carburant" className="underline underline-offset-4">{t("Prix par ville en France")}</Link>,{" "}
        <Link href="/confidentialite" className="underline underline-offset-4">{t("Confidentialité")}</Link>,{" "}
        <Link href="/mentions-legales" className="underline underline-offset-4">{t("Mentions légales")}</Link>,{" "}
        <Link href="/conditions" className="underline underline-offset-4">{t("Conditions d'utilisation")}</Link>,{" "}
        <Link href="/entreprises" className="underline underline-offset-4">{t("Pour les entreprises")}</Link>
      </p>
    </main>
  );
}
