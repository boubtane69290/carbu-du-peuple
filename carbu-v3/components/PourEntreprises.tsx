"use client";

import Link from "next/link";
import Risques from "@/components/Risques";
import ChoixLangue from "@/components/ChoixLangue";
import config from "@/data/config.json";
import { t as T, useLangue } from "@/lib/langue";
import { TEXTES_PAGES } from "@/lib/langue-pages";

// Ce que règle l'Espace Pro, dit du côté du patron. Chaque ligne correspond à une fonction qui existe vraiment.
const POINTS: [string, string][] = [
  ["Les tickets se tapent tout seuls", "Une photo du ticket ou de la facture remplit le montant, la TVA, la date et le numéro. Le comptable reçoit un fichier Excel prêt."],
  ["La TVA n'est plus oubliée", "Elle est calculée pour chaque plein, avec le taux de récupération de chaque véhicule."],
  ["Le bilan en un bouton", "Bilan du mois et de l'année en PDF : carburant, frais et entretien, par véhicule et par conducteur."],
  ["Les amendes vont à la bonne personne", "Une date et une heure suffisent pour savoir qui avait le véhicule, et le désigner à temps."],
  ["Les pleins anormaux sont repérés", "Plus de litres que le réservoir, deux pleins trop proches, une consommation qui monte : le ticket est marqué à vérifier."],
  ["Plus d'échéance oubliée", "Contrôle technique, assurance, vidange, permis : un rappel arrive avant la date."],
  ["Chacun sait quel véhicule est libre", "Réservations, prise et retour en une touche, photos de l'état du véhicule, clés, pannes signalées."],
  ["Les frais des salariés sont simples", "Indemnités kilométriques au barème officiel, recharge à la maison, avances à justifier."],
];

const CONFIANCE = [
  "Aucun suivi GPS des salariés : la position est lue une seule fois, à la prise et au retour, et n'est pas enregistrée.",
  "Les données sont hébergées dans l'Union européenne, en Irlande.",
  "Vos données restent à vous : elles ne sont ni vendues ni publiées. Vous pouvez tout télécharger et tout supprimer à tout moment.",
  "Marche sans réseau : un plein noté dans un parking part tout seul quand le réseau revient.",
  "En 32 langues, sur téléphone et ordinateur, sans rien installer.",
];

export default function PourEntreprises() {
  const [langue, setLangue] = useLangue(TEXTES_PAGES);
  const sujet = encodeURIComponent(T("{a} : tester l'Espace Pro", { a: config.nom }));
  return (
    <div key={langue} className="mx-auto min-h-dvh max-w-3xl bg-white">
      <header className="flex items-center justify-between gap-3 bg-brume px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
        <Link href="/" className="inline-flex min-h-11 items-center text-lg font-extrabold">{config.nom}</Link>
        <ChoixLangue valeur={langue} changer={setLangue} style="border border-gris/40 bg-white" />
      </header>
      <main className="px-4 pb-14">
        <section className="py-10">
          <h1 className="text-4xl leading-tight font-extrabold text-balance">{T("Vos véhicules, sans papiers ni tableaux.")}</h1>
          <p className="mt-4 max-w-prose text-xl text-gris">{T("Tickets scannés, TVA calculée, bilan pour le comptable, entretien et amendes : tout au même endroit, pour les entreprises, les artisans et les garages.")}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/pro" className="inline-flex min-h-12 items-center rounded-3xl bg-asphalte px-6 font-semibold text-white">{T("Ouvrir l'Espace Pro")}</Link>
            <a href={`mailto:${config.email}?subject=${sujet}`} className="inline-flex min-h-12 items-center rounded-3xl border border-asphalte px-6 font-semibold">{T("Nous écrire")}</a>
          </div>
          <p className="mt-3 font-semibold text-route">{T("Gratuit pendant le lancement. Aucune carte bancaire demandée.")}</p>
        </section>

        <section className="pb-8">
          <h2 className="text-2xl font-extrabold">{T("Votre métier")}</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {[["/entreprises/garages", T("Garages")], ["/entreprises/location", T("Location de véhicules")], ["/entreprises/transport", T("Transport et livraison")], ["/entreprises/batiment", T("Artisans et bâtiment")]].map(([href, nom]) => (
              <Link key={href} href={href} className="flex min-h-14 items-center justify-center rounded-lg border-2 border-asphalte px-4 text-center font-semibold">{nom}</Link>
            ))}
          </div>
        </section>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/presentation.jpg" alt={T("Dix écrans de l'Espace Pro, avec des données d'exemple")} className="w-full rounded-lg border border-trait" loading="lazy" />

        <section className="pt-10">
          <h2 className="text-2xl font-extrabold">{T("Ce que l'Espace Pro règle")}</h2>
          <ul className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            {POINTS.map(([titre, texte]) => (
              <li key={titre} className="border-s-4 border-s-route ps-4">
                <h3 className="text-lg font-extrabold">{T(titre)}</h3>
                <p className="mt-1">{T(texte)}</p>
              </li>
            ))}
          </ul>
        </section>

        <Risques />

        <section className="pt-10">
          <h2 className="text-2xl font-extrabold">{T("Pourquoi vous pouvez avoir confiance")}</h2>
          <ul className="mt-4 space-y-3">
            {CONFIANCE.map((x) => (
              <li key={x} className="flex gap-3">
                <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-route" />
                <span>{T(x)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="pt-10">
          <h2 className="text-2xl font-extrabold">{T("Pour démarrer")}</h2>
          <ol className="mt-4 list-decimal space-y-2 ps-5">
            <li>{T("Créez votre espace gratuitement, avec votre email.")}</li>
            <li>{T("Ajoutez vos véhicules, ou envoyez-nous la liste : nous les ajoutons pour vous.")}</li>
            <li>{T("Invitez vos conducteurs avec un lien. Ils n'ont rien à installer.")}</li>
          </ol>
          <p className="mt-4 rounded-lg bg-brume p-4">{T("Pour votre comptable : les calculs sont indicatifs et se font valider par lui. FULLX prépare la partie véhicules de la comptabilité, il ne remplace pas un logiciel de comptabilité.")}</p>
        </section>

        <p className="pt-10 text-[0.95rem]">
          <Link href="/conditions" className="underline underline-offset-4">{T("Conditions d'utilisation")}</Link>,{" "}
          <Link href="/sous-traitance" className="underline underline-offset-4">{T("Contrat de sous-traitance des données")}</Link>,{" "}
          <Link href="/confidentialite" className="underline underline-offset-4">{T("Confidentialité")}</Link>,{" "}
          <Link href="/mentions-legales" className="underline underline-offset-4">{T("Mentions légales")}</Link>
        </p>
      </main>
    </div>
  );
}
