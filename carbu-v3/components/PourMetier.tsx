"use client";
// Page de vente d'un métier : garages, loueurs, transporteurs. Chaque ligne correspond à une fonction qui existe vraiment dans l'Espace Pro.
import Link from "next/link";
import ChoixLangue from "@/components/ChoixLangue";
import Risques from "@/components/Risques";
import config from "@/data/config.json";
import { t as T, useLangue } from "@/lib/langue";
import { TEXTES_PAGES } from "@/lib/langue-pages";

export type Metier = "garages" | "location" | "transport" | "batiment";
interface Contenu {
  titre: string;
  accroche: string;
  groupes: [string, string[]][];
  valeur: [string, string][]; // [ce qui arrive sans outil, ce que ça coûte]
}

// Les textes sont écrits ici, dans la langue affichée, au moment de les montrer.
function contenu(m: Metier): Contenu {
  if (m === "batiment")
    return {
      titre: T("Vos devis signés sur le chantier, vos camionnettes en ordre."),
      accroche: T("Devis, factures, acomptes et retenue de garantie, plus les utilitaires de l'équipe : tout sur le téléphone, pour l'artisan et ses compagnons."),
      groupes: [
        [T("Devis"), [
          T("Le devis se fait sur le téléphone, devant le client."),
          T("Le client signe le devis avec le doigt : « bon pour accord »."),
          T("Vos prix habituels sont gardés et s'ajoutent en un clic."),
          T("Les unités du bâtiment sont prêtes : m², m³, mètre linéaire, heure, forfait."),
          T("La date de début et la durée des travaux sont écrites sur le devis."),
          T("Une remise s'ajoute en une ligne."),
          T("Un devis se duplique pour un chantier qui ressemble."),
          T("Un devis bientôt plus valable est signalé, pour relancer le client."),
        ]],
        [T("Factures"), [
          T("Le devis signé devient une facture en un bouton."),
          T("La facture d'acompte se fait à la signature, en pourcentage du devis."),
          T("La facture finale retire toute seule les acomptes déjà facturés."),
          T("La retenue de garantie de 5 % est calculée et écrite sur la facture."),
          T("L'autoliquidation de la TVA est prévue pour le sous-traitant."),
          T("La mention de TVA réduite à 10 % ou 5,5 % est imprimée, à la place de l'ancienne attestation."),
          T("L'assurance décennale est écrite sur chaque devis et chaque facture."),
          T("Les numéros se suivent sans trou, et une facture émise ne change plus."),
          T("Une erreur se corrige par un avoir, comme le veut la loi."),
          T("Votre logo est en haut de chaque document."),
          T("Le document s'enregistre en PDF pour l'envoyer au client."),
        ]],
        [T("Les camionnettes"), [
          T("Chaque compagnon prend une camionnette avec son téléphone."),
          T("Le ticket de carburant se lit avec une photo."),
          T("Les rappels d'entretien et de contrôle technique arrivent à temps."),
          T("Une amende est désignée au conducteur du jour."),
          T("Aucun suivi GPS : le compagnon n'est pas surveillé."),
        ]],
        [T("La gestion"), [
          T("Les factures partent vers Excel pour le comptable."),
          T("Le total facturé de l'année est toujours affiché."),
          T("Chaque compagnon a seulement les droits dont il a besoin."),
          T("Ça marche sur téléphone et ordinateur, sans rien installer."),
        ]],
      ],
      valeur: [
        [T("Un devis signé tout de suite au lieu d'un client qui va voir ailleurs"), T("un chantier gagné")],
        [T("Un logiciel de devis du bâtiment"), T("souvent 20 à 50 € par mois")],
        [T("Une heure de papier en moins par semaine"), T("environ 140 € par mois, à 35 € l'heure")],
      ],
    };
  if (m === "garages")
    return {
      titre: T("Votre garage, sans carnet ni post-it."),
      accroche: T("Rendez-vous, atelier, voitures prêtes, rappels de contrôle technique, prêts de courtoisie : tout sur le téléphone, pour le patron et les mécaniciens."),
      groupes: [
        [T("Atelier et rendez-vous"), [
          T("Les rendez-vous sont notés au même endroit, rangés par jour."),
          T("Un rappel du rendez-vous part au client en un message."),
          T("La voiture qui arrive entre à l'atelier avec ses informations déjà remplies."),
          T("Chaque voiture a son étape : à regarder, devis, pièce attendue, réparation, prête."),
          T("Les pièces à commander sont notées sur la fiche de la voiture."),
          T("On sait toujours où est garée chaque voiture."),
          T("Le client apprend que sa voiture est prête, par WhatsApp ou SMS."),
          T("La recherche par plaque retrouve une voiture tout de suite."),
        ]],
        [T("Clients fidèles"), [
          T("Chaque client a sa fiche, ses voitures et son historique."),
          T("Les contrôles techniques à venir sont listés 30 jours avant."),
          T("Les entretiens à venir sont listés aussi, par date ou par kilométrage."),
          T("Le message de rappel est prêt, avec la mention STOP prévue par la loi."),
          T("Seuls les clients qui acceptent les rappels les reçoivent."),
          T("Les messages partent de votre téléphone : pas d'abonnement SMS à payer."),
          T("Un client peut faire effacer sa fiche quand il le veut."),
        ]],
        [T("Véhicules de courtoisie"), [
          T("Le prêt se fait avec un contrat signé sur le téléphone."),
          T("Le permis du client est vérifié avant la remise des clés."),
          T("Les photos du véhicule au départ et au retour sont gardées."),
          T("Une amende pendant le prêt est désignée au bon client."),
          T("Un véhicule prêté ne peut pas être pris par quelqu'un d'autre."),
        ]],
        [T("Vente de voitures"), [
          T("Une fiche de vente se partage sans le prix d'achat ni la panne."),
          T("La liste des voitures à vendre s'imprime ou se partage en une touche."),
          T("Les filtres trouvent une voiture par prix, kilométrage, énergie ou boîte."),
        ]],
        [T("Gestion"), [
          T("Les factures des fournisseurs sont lues avec une photo."),
          T("La TVA de chaque dépense est calculée."),
          T("Le bilan du mois et de l'année est prêt pour le comptable."),
          T("Chaque mécanicien a seulement les droits dont il a besoin."),
          T("Les messages de l'équipe, avec photos, restent dans l'application."),
          T("Les véhicules du garage ont leurs rappels de contrôle technique et d'assurance."),
          T("Ça marche sans réseau, au fond de l'atelier."),
          T("En 14 langues, pour toute l'équipe."),
        ]],
      ],
      valeur: [
        [T("Un rendez-vous oublié de moins par mois"), T("100 à 200 € de main-d'œuvre")],
        [T("Deux contrôles techniques ou entretiens qui reviennent grâce aux rappels"), T("160 € et plus par mois")],
        [T("Deux heures de téléphone et de papier en moins par semaine"), T("environ 280 € par mois, à 35 € l'heure")],
      ],
    };
  if (m === "location")
    return {
      titre: T("Vos locations, signées sur le téléphone."),
      accroche: T("Contrat, caution, état des lieux en photos, frais calculés au retour, retards et amendes : pour les agences de location et les loueurs indépendants."),
      groupes: [
        [T("Le contrat"), [
          T("Le contrat est numéroté tout seul, sans trou ni doublon."),
          T("Le client signe avec le doigt sur le téléphone."),
          T("Le contrat s'imprime ou s'enregistre en PDF."),
          T("Le client reçoit le résumé par WhatsApp ou SMS."),
          T("Vos conditions sont écrites une fois, puis reprises à chaque contrat."),
          T("Le même véhicule ne peut pas être loué deux fois en même temps."),
        ]],
        [T("La remise des clés"), [
          T("Le permis est vérifié avant chaque départ."),
          T("Le kilométrage se lit avec une photo du compteur."),
          T("Le niveau de carburant ou de batterie est noté au départ."),
          T("La caution prise est notée, sans aucun numéro de carte."),
          T("Douze photos du véhicule au départ, rangées par côté, et des gros plans des dégâts."),
          T("Un véhicule loué ne peut pas être pris par l'équipe."),
        ]],
        [T("Le retour"), [
          T("Les kilomètres en trop sont calculés tout seuls."),
          T("Le carburant manquant est calculé avec la taille du réservoir."),
          T("Le retard est compté par jour, après 1 heure de tolérance."),
          T("Les dégâts et le nettoyage s'ajoutent en deux touches."),
          T("La somme gardée sur la caution est notée."),
          T("Les photos du départ et du retour se comparent côte à côte."),
          T("Un litige garde les photos tant qu'il n'est pas réglé."),
        ]],
        [T("Le suivi"), [
          T("Les retards s'affichent en rouge dès l'ouverture."),
          T("Les départs et les retours du jour sont listés le matin."),
          T("Le chiffre du mois est visible tout de suite."),
          T("Les contrats rendus restent faciles à retrouver."),
        ]],
        [T("Clients et amendes"), [
          T("Chaque client a sa fiche : téléphone, adresse, numéro de permis."),
          T("Une amende pendant une location donne le nom et l'adresse du locataire."),
          T("Les informations pour la désignation sur le site de l'ANTAI se copient en une touche."),
          T("Les fiches clients sont effacées 3 ans après le dernier contrat."),
        ]],
        [T("Le parc"), [
          T("Contrôle technique, assurance et entretien de chaque véhicule ont leur rappel."),
          T("Les pleins et les frais sont lus avec une photo du ticket."),
          T("Le coût de chaque véhicule apparaît dans le bilan du mois."),
          T("Un véhicule en panne ne peut pas partir en location."),
          T("Ça marche sans réseau, sur le parking."),
        ]],
      ],
      valeur: [
        [T("Un dégât prouvé par les photos au lieu d'être perdu"), T("souvent plus de 300 €")],
        [T("Trois jours de retard facturés au lieu d'être oubliés"), T("150 € par mois, à 50 € le jour")],
        [T("Une amende désignée au locataire au lieu d'être payée par la société"), T("jusqu'à 675 € évités")],
      ],
    };
  return {
    titre: T("Vos camions et vos conducteurs, en règle sans y penser."),
    accroche: T("Chronotachygraphe, cartes conducteur, missions du jour, contrôle avant départ, carburant et amendes : pour les transporteurs et les sociétés de livraison."),
    groupes: [
      [T("En règle"), [
        T("Le téléchargement du chronotachygraphe a son rappel, tous les 90 jours au plus."),
        T("Le téléchargement de la carte conducteur a son rappel, tous les 28 jours au plus."),
        T("FIMO ou FCO, carte conducteur, ADR, CACES, visite médicale et permis : la date de fin est surveillée."),
        T("Contrôle technique et assurance de chaque véhicule ont leur rappel."),
        T("Une échéance dépassée est montrée à tous avant de partir."),
        T("Une amende donne le nom du conducteur, pour le désigner dans les 45 jours."),
        T("Le Crit'Air de chaque véhicule est noté, pour les zones à faibles émissions."),
        T("Les pneus hiver sont rappelés pendant la période de la loi Montagne."),
      ]],
      [T("La journée"), [
        T("Le chef prépare les missions de demain : client, adresse, heure, conducteur."),
        T("Le conducteur a son itinéraire en une touche."),
        T("Le conducteur coche ce qui est fait et laisse un mot."),
        T("Le contrôle avant départ se fait sur le téléphone : pneus, feux, niveaux."),
        T("Un point qui ne va pas arrive tout de suite au responsable."),
        T("Le kilométrage se lit avec une photo du compteur."),
        T("Le conducteur sait où sont les clés du véhicule."),
        T("Un véhicule qui ne peut plus rouler est bloqué pour tous, avec la raison."),
      ]],
      [T("Le carburant"), [
        T("Le ticket de carburant se lit avec une photo."),
        T("Un plein hors des pays autorisés est repéré."),
        T("Plus de litres que le réservoir : le ticket est marqué à vérifier."),
        T("Une consommation qui monte est signalée."),
        T("La TVA du gazole est calculée pour chaque plein."),
        T("Les cartes carburant et les badges d'un salarié qui part sont à désactiver."),
      ]],
      [T("L'équipe"), [
        T("Chaque conducteur utilise l'application dans sa langue, parmi 14."),
        T("Aucun suivi GPS : le conducteur n'est pas surveillé pendant le trajet."),
        T("Le retour au dépôt est vérifié une seule fois, au moment du dépôt."),
        T("Les absences sont notées dans le planning."),
        T("Les consignes et les messages restent dans l'application."),
        T("Les péages, les parkings et les autres frais sont lus avec une photo."),
      ]],
      [T("La gestion"), [
        T("Le coût de chaque véhicule et de chaque client est dans le bilan."),
        T("Le bilan du mois et de l'année est prêt pour le comptable, en PDF et pour Excel."),
        T("Les sinistres et leur franchise sont suivis."),
        T("Ça marche sans réseau, sur une aire d'autoroute."),
      ]],
    ],
    valeur: [
      [T("Des données du chronotachygraphe qui manquent au contrôle"), T("jusqu'à 1 500 € d'amende")],
      [T("Une amende désignée au conducteur au lieu d'être payée par la société"), T("jusqu'à 675 € évités")],
      [T("Une heure de papier en moins par semaine"), T("environ 140 € par mois, à 35 € l'heure")],
    ],
  };
}

export default function PourMetier({ metier }: { metier: Metier }) {
  const [langue, setLangue] = useLangue(TEXTES_PAGES);
  const c = contenu(metier);
  const total = c.groupes.reduce((s, [, l]) => s + l.length, 0);
  const sujet = encodeURIComponent(T("{a} : tester l'Espace Pro", { a: config.nom }));
  return (
    <div key={langue} className="mx-auto min-h-dvh max-w-3xl bg-white">
      <header className="flex items-center justify-between gap-3 bg-brume px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
        <Link href="/entreprises" className="inline-flex min-h-11 items-center text-lg font-extrabold">{config.nom}</Link>
        <ChoixLangue valeur={langue} changer={setLangue} style="border border-gris/40 bg-white" />
      </header>
      <main className="px-4 pb-14">
        <section className="py-10">
          <h1 className="text-4xl leading-tight font-extrabold text-balance">{c.titre}</h1>
          <p className="mt-4 max-w-prose text-xl text-gris">{c.accroche}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/pro" className="inline-flex min-h-12 items-center rounded-3xl bg-asphalte px-6 font-semibold text-white">{T("Ouvrir l'Espace Pro")}</Link>
            <a href={`mailto:${config.email}?subject=${sujet}`} className="inline-flex min-h-12 items-center rounded-3xl border border-asphalte px-6 font-semibold">{T("Nous écrire")}</a>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-extrabold">{T("{a} problèmes réglés", { a: total })}</h2>
          {c.groupes.map(([titre, lignes]) => (
            <div key={titre} className="mt-6">
              <h3 className="border-b-2 border-route pb-1 text-lg font-extrabold">{titre}</h3>
              <ul className="mt-2 space-y-2">
                {lignes.map((x) => (
                  <li key={x} className="flex gap-3">
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gain" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L19 7" /></svg>
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <Risques />

        <section className="mt-10 rounded-lg bg-brume p-5">
          <h2 className="text-2xl font-extrabold">{T("Pourquoi 150 € par mois, c'est peu")}</h2>
          <p className="mt-2">{T("Un seul de ces cas par mois paie l'abonnement :")}</p>
          <dl className="mt-4 space-y-3">
            {c.valeur.map(([quoi, combien]) => (
              <div key={quoi} className="rounded-lg border border-trait bg-white p-4">
                <dt>{quoi}</dt>
                <dd className="mt-1 text-xl font-extrabold text-route">{combien}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-gris">{T("Exemples moyens, pas une promesse : le résultat dépend de votre activité.")}</p>
          <p className="mt-4 font-semibold">{T("Prix prévu après le lancement : 150 € par mois pour toute l'entreprise, avec tous les véhicules et toute l'équipe. Aujourd'hui, c'est gratuit. Le prix sera annoncé par email au moins 30 jours avant.")}</p>
        </section>

        <section className="pt-10">
          <h2 className="text-2xl font-extrabold">{T("Pourquoi vous pouvez avoir confiance")}</h2>
          <ul className="mt-4 space-y-3">
            {[
              T("Aucun suivi GPS des salariés : la position est lue une seule fois, à la prise et au retour, et n'est pas enregistrée."),
              T("Les données sont hébergées dans l'Union européenne, en Irlande."),
              T("Vos données restent à vous : elles ne sont ni vendues ni publiées. Vous pouvez tout télécharger et tout supprimer à tout moment."),
              T("En 14 langues, sur téléphone et ordinateur, sans rien installer."),
            ].map((x) => (
              <li key={x} className="flex gap-3">
                <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-route" />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="pt-10">
          <h2 className="text-2xl font-extrabold">{T("Les autres métiers")}</h2>
          <div className="mt-3 flex flex-wrap gap-x-5">
            {metier !== "garages" && <Link href="/entreprises/garages" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Garages")}</Link>}
            {metier !== "location" && <Link href="/entreprises/location" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Location de véhicules")}</Link>}
            {metier !== "batiment" && <Link href="/entreprises/batiment" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Artisans et bâtiment")}</Link>}
            {metier !== "transport" && <Link href="/entreprises/transport" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Transport et livraison")}</Link>}
            <Link href="/entreprises" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Toutes les entreprises")}</Link>
          </div>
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
