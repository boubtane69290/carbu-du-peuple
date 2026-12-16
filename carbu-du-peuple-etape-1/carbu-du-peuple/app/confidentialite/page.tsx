import type { Metadata } from "next";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Confidentialité | ${config.nom}` };

export default function Page() {
  return (
    <PageTexte titre="Politique de confidentialité">
      <p>{config.nom} fonctionne sans compte, sans cookie publicitaire et sans outil de suivi.</p>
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
        Quand vous cherchez un trajet, notre serveur transmet les coordonnées du départ (arrondies si c'est votre position)
        et de l'arrivée au service d'itinéraire de l'IGN (data.geopf.fr), sans votre adresse IP.
      </p>
      <p>
        Quand vous écrivez le nom ou le code postal d'une ville, il est envoyé à l'API Géo de l'État (geo.api.gouv.fr). Quand vous
        ouvrez Waze, Google Maps ou une publicité, ce sont les règles de ces sites qui s'appliquent.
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
