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
        Vos stations favorites, vos alertes prix, votre carnet de pleins, vos dépenses, vos rappels, votre carburant et les réglages de votre voiture sont gardés sur
        l'appareil. Pour les supprimer, ouvrez l'onglet Infos, puis touchez « Effacer mes données ».
      </p>
      <p>
        Quand une alerte prix est active, votre téléphone demande les prix de vos stations favorites à notre serveur, à
        l'ouverture de l'application et, si vous avez accepté les notifications, de temps en temps en arrière-plan. Votre
        position n'est pas utilisée.
      </p>
      <h2>Vos signalements</h2>
      <p>
        Vous pouvez signaler, sans compte, une rupture de carburant, une station fermée, un prix, de l'AdBlue ou une carte
        acceptée. Nous enregistrons la station, ce que vous signalez et l'heure. Votre position n'est ni demandée ni envoyée. Pour
        compter une seule voix par personne, votre téléphone crée un numéro au hasard ; nous n'en gardons qu'une empreinte.
      </p>
      <p>
        Contre les abus, une empreinte chiffrée de votre adresse IP est gardée 25 heures au plus. Une rupture s'efface après 12 heures
        environ, une fermeture après 24 heures, un prix après 7 jours, l'AdBlue et les cartes après un an. Pour lire les
        signalements, votre téléphone envoie la liste des stations affichées. Ces données sont hébergées par Supabase.
      </p>
      <h2>Urgence et « Ma voiture »</h2>
      <p>
        Le bouton Urgence lit votre position exacte seulement quand vous touchez « Partager ma position GPS ». Elle ne passe pas par
        notre serveur : elle part dans le message que vous envoyez vous-même. Le profil de votre voiture et son entretien restent
        sur votre téléphone. Quand vous ouvrez une recherche de garage, Google Maps reçoit les mots cherchés et, si vous l'avez
        choisi, votre ville ou votre position arrondie à une centaine de mètres.
      </p>
      <p>
        « Où est garée ma voiture ? » lit votre position exacte seulement quand vous touchez « Je me gare ici ». Elle reste sur
        votre téléphone, jusqu'à ce que vous l'effaciez. Elle est donnée à Google Maps seulement si vous touchez « Y aller à pied ».
        Quand vous vérifiez les rappels constructeurs, notre serveur reçoit la marque et le modèle, jamais votre plaque ni votre
        numéro VIN. Si vous avez enregistré un modèle, cette vérification se refait à chaque ouverture de « Ma voiture ».
      </p>
      <h2>Photo d'un ticket</h2>
      <p>
        Quand vous remplissez un plein avec une photo, le ticket est lu sur votre téléphone et la photo n'est envoyée à personne. Le
        programme de lecture est téléchargé chez jsDelivr (cdn.jsdelivr.net), qui voit votre adresse IP. Dans l'Espace Pro
        seulement, la photo jointe à un ticket est enregistrée avec lui.
      </p>
      <h2>Services utilisés</h2>
      <p>
        L'hébergeur, {config.hebergeur}, traite des données techniques (adresse IP, adresse de la page demandée, qui peut
        contenir la position arrondie ou le code postal) pour faire fonctionner et protéger le service. Il peut les
        conserver temporairement dans ses journaux techniques, y compris hors de l'Union européenne.
      </p>
      <p>
        Près d'une frontière allemande ou
        autrichienne, notre serveur transmet le point de recherche au service de prix de ce pays. Hors de France, ou quand les prix ne sont pas publics, notre
        serveur transmet le point de recherche (arrondi à 1 km environ), la ville ou le trajet à TomTom ou aux services
        d'OpenStreetMap (Private.coffee, Nominatim), sans votre adresse IP. Quand vous cherchez des bornes en France, notre serveur transmet la zone de recherche à data.gouv.fr. Quand vous cherchez un
        trajet, il transmet les coordonnées du départ (arrondies si c'est votre position)
        et de l'arrivée au service d'itinéraire de l'IGN (data.geopf.fr), sans votre adresse IP.
      </p>
      <p>
        Quand vous ouvrez la carte, votre téléphone télécharge les images du fond de carte chez l'IGN (data.geopf.fr) en France,
        ou chez OpenStreetMap (tile.openstreetmap.org) ailleurs. Ces services voient votre adresse IP et la zone affichée.
      </p>
      <p>
        Quand vous écrivez le nom ou le code postal d'une ville, il est envoyé à l'API Géo de l'État (geo.api.gouv.fr). Quand vous
        ouvrez Waze, Google Maps ou une publicité, ce sont les règles de ces sites qui s'appliquent.
      </p>
      <h2>Espace Pro</h2>
      <p>
        L'entreprise qui crée un espace décide de son utilisation : elle est responsable du traitement, et nous hébergeons les
        données pour elle. Sont enregistrés : email et nom des membres, téléphone du responsable, véhicules, dépôts, prises et
        retours avec leur heure et leur kilométrage, messages, problèmes signalés, entretiens, tickets de carburant et photos des tickets.
      </p>
      <p>
        Les trajets entre la prise et le retour ne sont jamais suivis. La position d'un conducteur est lue une seule fois quand
        il prend ou dépose un véhicule, pour la comparer aux dépôts. Les coordonnées ne sont pas enregistrées : seuls le nom du
        dépôt ou la mention « hors dépôt » le sont. Elle n'est lue ni pendant une pause, ni pour un retour au domicile.
      </p>
      <p>
        Les trajets, l'historique et les messages sont effacés au bout de 12 mois environ. Les photos des tickets sont effacées au bout de 13 mois environ. Les tickets sont gardés pour la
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
