import type { Metadata } from "next";
import Essentiel from "@/components/Essentiel";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Confidentialité | ${config.nom}` };

export default function Page() {
  return (
    <PageTexte titre="Politique de confidentialité" essentiel={<Essentiel />}>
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
        Vous pouvez noter à qui vous avez prêté votre voiture (nom, dates, kilométrage) : ces prêts restent sur votre téléphone,
        sauf si vous avez un compte. Prévenez la personne que vous gardez ces informations.
      </p>
      <h2>Votre compte, si vous en créez un</h2>
      <p>
        Le compte est facultatif. Il enregistre votre adresse email, votre mot de passe (illisible pour nous) et une copie de vos
        favoris, carnet de pleins, dépenses, rappels, cartes de fidélité, prêts, entretien, fiche et réglages de votre voiture, pour les
        retrouver sur un autre téléphone. Les papiers du coffre-fort et l'endroit où votre voiture est garée n'y sont jamais
        envoyés. La copie est gardée chez Supabase tant que vous avez un compte. Dans l'onglet Infos, vous pouvez effacer la copie
        ou supprimer le compte : c'est immédiat. Tout est expliqué sur la page <a href="/supprimer-compte">Supprimer mon compte et mes données</a>, qui donne aussi la marche à suivre sans l'application.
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
        Les papiers rangés dans le coffre-fort de « Ma voiture » (photos, PDF, dates) restent sur votre téléphone et ne sont
        envoyés à personne, sauf si vous les partagez vous-même. Ils ne vont pas dans le compte. « Effacer mes données » les efface aussi.
      </p>
      <p>
        Vos cartes de fidélité (nom, numéro, photo éventuelle) restent sur votre téléphone, et dans votre compte si vous en avez un. Elles ne sont envoyées à personne d'autre. Les
        cartes de paiement ne doivent pas y être enregistrées. La fiche de votre voiture, vos numéros utiles, votre forfait
        kilométrique et les calculs restent aussi sur votre téléphone. Quand vous touchez « Comparer sans autoroute », le départ
        et l'arrivée sont envoyés à notre serveur, puis à l'IGN en France ou à TomTom ailleurs, pour calculer la route.
      </p>
      <p>
        « Où est garée ma voiture ? » lit votre position exacte seulement quand vous touchez « Je me gare ici ». Elle reste sur
        votre téléphone, jusqu'à ce que vous l'effaciez. Elle est donnée à Google Maps seulement si vous touchez « Y aller à pied ».
        Quand vous vérifiez les rappels constructeurs, notre serveur reçoit la marque et le modèle, jamais votre plaque ni votre
        numéro VIN. Si vous avez enregistré un modèle, cette vérification se refait à chaque ouverture de « Ma voiture ».
      </p>
      <h2>Photo d'un ticket</h2>
      <p>
        Dans l'Espace Pro, le relevé de carte carburant que vous importez pour le contrôle anti-vol est lu et comparé sur votre
        appareil. Il n'est ni envoyé ni gardé.
      </p>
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
        serveur transmet le point de recherche (arrondi à 1 km environ), la ville, l'adresse ou le trajet à TomTom ou aux services
        d'OpenStreetMap (Private.coffee, overpass-api.de, Nominatim), sans votre adresse IP. Aux États-Unis, pour les bornes et l'E85, il transmet ce point arrondi au service du ministère américain de l'Énergie (developer.nlr.gov), sans votre adresse IP. Quand vous cherchez des bornes en France, notre serveur transmet la zone de recherche à data.gouv.fr. Quand vous cherchez un
        trajet, il transmet les coordonnées du départ (arrondies si c'est votre position)
        et de l'arrivée au service d'itinéraire de l'IGN (data.geopf.fr), sans votre adresse IP.
      </p>
      <p>
        Quand vous ouvrez la carte, votre téléphone télécharge les images du fond de carte chez l'IGN (data.geopf.fr) en France,
        ou chez OpenStreetMap (tile.openstreetmap.org) ailleurs. Ces services voient votre adresse IP et la zone affichée.
      </p>
      <p>
        Quand vous écrivez une ville ou un code postal en France, il est envoyé à l'API Géo de l'État (geo.api.gouv.fr). Une adresse est envoyée au service de géocodage de l'IGN (data.geopf.fr). Nous ne gardons pas ces recherches ; l'endroit trouvé est arrondi à 100 m environ. Quand vous
        ouvrez Waze ou Google Maps, ce sont les règles de ces sites qui s'appliquent. Pour la météo d'un chantier de l'Espace Pro, notre serveur envoie un point arrondi à 1 km environ à Open-Meteo (open-meteo.com), sans votre adresse IP.
      </p>
      <h2>Espace Pro</h2>
      <p>
        L'entreprise qui crée un espace décide de son utilisation : elle est responsable du traitement, et nous hébergeons les
        données pour elle. Sont enregistrés : email et nom des membres, téléphone du responsable, véhicules, dépôts, prises et
        retours avec leur heure et leur kilométrage, messages et photos ou PDF joints, problèmes signalés, entretiens, voitures de l'atelier d'un garage (avec le nom et le téléphone du client, s'ils sont remplis), tickets de carburant, autres frais et leurs
        photos, chantiers ou clients, réservations, papiers des véhicules, dates de fin de validité des permis et habilitations
        (jamais leur copie ni leur numéro), et matériel confié (4 derniers chiffres au plus). Un loueur ou un garage qui prête des
        véhicules peut noter ses clients (nom, téléphone, email, adresse et, s'il le veut, le numéro et la date de leur permis, jamais de
        copie ni de photo du permis) et garder leurs contrats signés, avec les kilométrages, les frais, le montant de la caution (jamais de
        numéro de carte) et les photos du véhicule. Un garage peut aussi noter les voitures de ses clients, leurs rendez-vous et les dates du prochain contrôle technique ou entretien. Il ne leur envoie un rappel, depuis son propre téléphone, que s'ils l'ont accepté. L'entreprise peut
        aussi noter les jours d'absence (les dates seulement, jamais la raison), les sinistres, les avances de frais, ses garages et
        fournisseurs, et des consignes par véhicule. Quand un ticket est corrigé, l'ancienne valeur, l'auteur et la date restent
        visibles. Si l'entreprise le demande, des photos
        du véhicule sont prises au départ et au retour.
      </p>
      <p>
        Un fichier joint à un message n'est visible que par la personne qui l'envoie et celle qui le reçoit. Si vous activez les
        notifications, une adresse technique fournie par votre navigateur est enregistrée, et un avis chiffré passe par Google,
        Apple, Mozilla ou Microsoft. Il dit qui vous écrit, jamais le texte. Vous pouvez l'arrêter dans « Votre compte ».
      </p>
      <p>
        Les trajets entre la prise et le retour ne sont jamais suivis. La position d'un conducteur est lue une seule fois quand
        il prend ou dépose un véhicule, pour la comparer aux dépôts. Les coordonnées ne sont pas enregistrées : seuls le nom du
        dépôt ou la mention « hors dépôt » le sont. Elle n'est lue ni pendant une pause, ni pour un retour au domicile.
      </p>
      <p>
        Les trajets, l'historique et les messages sont effacés au bout de 12 mois environ. Un trajet en
        litige est gardé jusqu'à la fermeture du litige. Les photos d'état des lieux ne sont plus visibles après 30 jours et sont
        effacées à la prise de véhicule suivante, sauf en cas de litige. Les photos des tickets et des frais sont effacées au bout de
        13 mois environ. Une absence est effacée 60 jours après sa fin. Les photos d'une location sont effacées environ 4 mois après le retour (sauf litige), les contrats au bout de 5 ans, et une fiche client (avec ses voitures) 3 ans après le dernier contact. Un rendez-vous est effacé au bout d'un an. Les devis, factures et avoirs ne sont jamais effacés automatiquement, car la loi demande de garder les factures 10 ans : ils restent jusqu'à la suppression de l'espace. Les dates de validité sont effacées quand la personne quitte l'équipe. Les tickets et les frais sont gardés pour la
        comptabilité, jusqu'à la suppression de l'espace. Chacun peut supprimer son compte, et le responsable peut supprimer
        tout l'espace, dans le dernier onglet. Les données de l'Espace Pro ne sont ni vendues, ni publiées, et nous ne les envoyons à
        aucune administration de nous-mêmes. Seule la loi, par exemple la demande d'un juge, peut nous y obliger. Les comptes et la base sont hébergés par Supabase. Un salarié peut exercer ses
        droits auprès de son employeur ou auprès de nous.
      </p>
      <h2>Publicités</h2>
      <p>
        L'application n'affiche pas de publicité.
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
