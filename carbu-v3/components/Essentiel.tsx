"use client";

import config from "@/data/config.json";
import { t as T } from "@/lib/langue";

/** L'essentiel de la politique de confidentialité. À revoir avec le texte complet (app/confidentialite/page.tsx). */
export default function Essentiel() {
  return (
    <>
      <h2>{T("Compte")}</h2>
      <p>{T("Il est facultatif. La recherche de stations marche sans compte, sans cookie publicitaire ni outil de suivi. Si vous en créez un, votre email, votre mot de passe (illisible pour nous) et une copie de vos données sont gardés chez Supabase. Les papiers et la place de parking n'y vont jamais. Vous pouvez tout supprimer à tout moment.")}</p>
      <h2>{T("Votre position")}</h2>
      <p>{T("Elle est lue seulement quand vous la demandez, par exemple avec « Trouver autour de moi », et jamais en arrière-plan. Pour la recherche, elle est arrondie à environ 100 m. Nous ne l'enregistrons pas.")}</p>
      <h2>{T("Ce qui reste sur votre téléphone")}</h2>
      <p>{T("Sans compte, tout reste sur l'appareil : favoris, carnet, dépenses, rappels, fiche de la voiture et cartes de fidélité. Les papiers du coffre-fort y restent toujours, et ne partent que si vous les partagez vous-même. « Effacer mes données », dans l'onglet Infos, supprime tout.")}</p>
      <h2>{T("Vos signalements")}</h2>
      <p>{T("Nous gardons la station, ce que vous signalez et l'heure, sans votre position. Contre les abus, une empreinte chiffrée de votre adresse IP est gardée 25 heures au plus.")}</p>
      <h2>{T("Photo d'un ticket")}</h2>
      <p>{T("Elle est lue sur votre téléphone et n'est envoyée à personne. Le programme de lecture est téléchargé chez jsDelivr, qui voit votre adresse IP. Dans l'Espace Pro seulement, la photo jointe à un ticket est enregistrée avec lui.")}</p>
      <h2>{T("Services utilisés")}</h2>
      <p>{T("Selon la recherche, notre serveur transmet le lieu ou le trajet à un service public du pays, à l'IGN, à TomTom ou à OpenStreetMap, sans votre adresse IP. Les images de la carte viennent directement de l'IGN ou d'OpenStreetMap, qui voient votre adresse IP. L'hébergeur, {a}, traite des données techniques, dont l'adresse IP, parfois hors de l'Union européenne.", { a: config.hebergeur })}</p>
      <h2>{T("Espace Pro")}</h2>
      <p>{T("L'entreprise est responsable de ses données, et nous les hébergeons pour elle. La position d'un conducteur est lue une seule fois, à la prise et au retour du véhicule, jamais pendant le trajet, et ses coordonnées ne sont pas enregistrées. Aucune copie de permis n'est gardée.")}</p>
      <p>{T("Vos données restent à vous. Elles ne sont ni vendues, ni publiées, et nous ne les envoyons à aucune administration de nous-mêmes. Seule la loi, par exemple la demande d'un juge, peut nous y obliger.")}</p>
      <p>{T("Durées : trajets et messages environ 12 mois, photos de tickets environ 13 mois, photos d'état des lieux 30 jours, sauf litige. Les tickets et les frais sont gardés jusqu'à la suppression de l'espace.")}</p>
      <h2>{T("Notifications")}</h2>
      <p>{T("Elles sont envoyées seulement si vous les acceptez. L'avis est chiffré et ne contient jamais le texte du message.")}</p>
      <h2>{T("Vos droits")}</h2>
      <p>{T("Vous pouvez demander l'accès à vos données, leur correction ou leur effacement, et retirer votre accord. Écrivez à {a}. Vous pouvez aussi adresser une réclamation à la CNIL ou à l'autorité de votre pays.", { a: config.email })}</p>
      <p><a href={`mailto:${config.email}`}>{config.email}</a>, <a href="https://www.cnil.fr/fr/plaintes">CNIL</a></p>
    </>
  );
}
