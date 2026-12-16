import type { Metadata } from "next";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Confidentialité | ${config.nom}` };

export default function Page() {
  return (
    <PageTexte titre="Politique de confidentialité">
      <p>
        La recherche de stations fonctionne sans compte. {config.nom} n'utilise ni cookie publicitaire ni outil de suivi. Seul
        l'Espace Pro demande un compte.
      </p>
      <h2>Votre position</h2>
      <p>
        Elle est demandée seulement quand vous touchez « Trouver autour de moi », ou quand vous cherchez un trajet sans écrire de
        ville de départ, et jamais en arrière-plan. Elle est
        arrondie à une centaine de mètres sur votre téléphone, puis envoyée à notre serveur pour calculer la distance des
        stations. Nous ne l'enregistrons pas dans une base de données. Vous pouvez refuser et chercher une ville à la place.
      </p>
      <h2>Ce qui reste sur votre téléphone</h2>
      <p>
        Vos stations favorites, votre carnet de pleins, votre carburant et les réglages de votre voiture sont gardés sur
        l'appareil. Pour les supprimer, ouvrez l'onglet Infos, puis touchez « Effacer mes données ».
      </p>
      <h2>Services utilisés</h2>
      <p>
        L'hébergeur, {config.hebergeur}, traite des données techniques (adresse IP, adresse de la page demandée, qui peut
        contenir la position arrondie ou le code postal) pour faire fonctionner et protéger le service. Il peut les
        conserver temporairement dans ses journaux techniques, y compris hors de l'Union européenne.
      </p>
      <p>
        Quand vous cherchez des bornes, notre serveur transmet la zone de recherche à data.gouv.fr. Quand vous cherchez un
        trajet, il transmet les coordonnées du départ (arrondies si c'est votre position)
        et de l'arrivée au service d'itinéraire de l'IGN (data.geopf.fr), sans votre adresse IP.
      </p>
      <p>
        Quand vous écrivez le nom ou le code postal d'une ville, il est envoyé à l'API Géo de l'État (geo.api.gouv.fr). Quand vous
        ouvrez Waze, Google Maps ou une publicité, ce sont les règles de ces sites qui s'appliquent.
      </p>
      <h2>Espace Pro</h2>
      <p>
        L'entreprise qui crée un espace décide de son utilisation : elle est responsable du traitement, et nous hébergeons les
        données pour elle. Sont enregistrés : email et nom des membres, téléphone du responsable, véhicules, dépôts, prises et
        retours avec leur heure et leur kilométrage, messages, problèmes signalés, entretiens et tickets de carburant.
      </p>
      <p>
        Les trajets entre la prise et le retour ne sont jamais suivis. La position d'un conducteur est lue une seule fois quand
        il prend ou dépose un véhicule, pour la comparer aux dépôts. Les coordonnées ne sont pas enregistrées : seuls le nom du
        dépôt ou la mention « hors dépôt » le sont. Elle n'est lue ni pendant une pause, ni pour un retour au domicile.
      </p>
      <p>
        Les trajets, l'historique et les messages sont effacés au bout de 12 mois environ. Les tickets sont gardés pour la
        comptabilité, jusqu'à la suppression de l'espace. Chacun peut supprimer son compte, et le responsable peut supprimer
        tout l'espace, dans le dernier onglet. Les comptes et la base sont hébergés par Supabase. Un salarié peut exercer ses
        droits auprès de son employeur ou auprès de nous.
      </p>
      <h2>Publicités</h2>
      <p>
        Les bannières marquées « Sponsorisé » sont les mêmes pour tout le monde. Elles ne dépendent ni de votre position ni
        de vos données, et nous ne mesurons pas qui les regarde.
      </p>
      <h2>Base légale et droits</h2>
      <p>
        La position est traitée avec votre accord, que vous pouvez retirer dans les réglages du téléphone. Les données
        techniques le sont pour assurer la sécurité et le fonctionnement du service. Vous pouvez demander l'accès à vos
        données, leur rectification ou leur effacement
        {config.email ? (
          <>
            {" "}à <a href={`mailto:${config.email}`}>{config.email}</a>
          </>
        ) : (
          " à l'adresse indiquée dans les mentions légales"
        )}
        , et adresser une réclamation à la <a href="https://www.cnil.fr/fr/plaintes">CNIL</a>.
      </p>
    </PageTexte>
  );
}
