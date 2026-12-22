import type { Metadata } from "next";
import EssentielSousTraitance from "@/components/EssentielSousTraitance";
import Imprimer from "@/components/Imprimer";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Contrat de sous-traitance des données | ${config.nom}` };

const signature = "mt-2 h-10 border-b border-asphalte";

export default function Page() {
  return (
    <PageTexte titre="Contrat de sous-traitance des données" essentiel={<EssentielSousTraitance />}>
      <p>
        Version du 22 décembre 2026. Ce contrat applique l'article 28 du Règlement général sur la protection des données (RGPD). Il
        s'applique dès qu'une entreprise crée un Espace Pro. Elle peut aussi l'imprimer, le signer et nous l'envoyer.
      </p>
      <h2>1. Les parties</h2>
      <p>
        Le <strong>responsable du traitement</strong> est l'entreprise, l'association ou la personne qui crée l'Espace Pro (ci-dessous
        « le client »). Le <strong>sous-traitant</strong> est {config.editeur}, {config.statut.toLowerCase()}
        {config.siret ? `, SIRET ${config.siret}` : ""}{config.adresse ? `, ${config.adresse}` : ""}, éditeur de {config.nom}, joignable à <a href={`mailto:${config.email}`}>{config.email}</a>.
      </p>
      <h2>2. Objet et durée</h2>
      <p>
        Le sous-traitant héberge et traite les données de l'Espace Pro pour le compte du client, seulement pour faire fonctionner le
        service. Le contrat dure tant que l'espace existe.
      </p>
      <h2>3. Ce qui est traité</h2>
      <ul className="list-disc space-y-1 ps-5">
        <li><strong>Finalité</strong> : gérer les véhicules, les trajets, les tickets et frais, l'entretien, les messages et la comptabilité des véhicules.</li>
        <li><strong>Personnes concernées</strong> : le responsable, les salariés et les membres de l'équipe, et les clients d'un garage ou d'un loueur si le client les note.</li>
        <li>
          <strong>Données</strong> : nom et email des membres, téléphone du responsable, heures et kilométrages des prises et retours, nom du dépôt de
          retour (jamais les coordonnées GPS), tickets, frais et factures avec leurs photos, indemnités kilométriques, recharges, messages et
          fichiers joints, dates de fin de validité des permis et habilitations (jamais leur copie ni leur numéro), absences (les dates
          seulement), sinistres, avances, informations des véhicules. Pour la location et le prêt de véhicules : fiche du client final (nom,
          téléphone, email, adresse et, s'ils sont remplis, numéro et date de son permis de conduire, jamais de copie ni de photo du permis),
          contrat avec sa signature, kilométrages, niveaux, frais, caution (le montant seulement, jamais de numéro de carte) et photos du véhicule. Pour un garage : voitures des clients (plaque, modèle, dates du prochain contrôle technique et entretien), rendez-vous, et accord du client pour recevoir des rappels. Les rappels partent du téléphone du garage, jamais de nos serveurs. Pour les devis et factures : informations légales de l'entreprise, client (nom, adresse, email, SIREN pour un professionnel), lignes, montants et signature du client sur un devis accepté. Jamais de paiement, jamais d'information médicale.
        </li>
        <li><strong>Aucune donnée sensible</strong> n'est demandée. Le client s'engage à ne pas en écrire dans les champs libres.</li>
      </ul>
      <h2>4. Les engagements du sous-traitant</h2>
      <ul className="list-disc space-y-1 ps-5">
        <li>Ne traiter les données que sur les instructions du client, données par ses réglages et ses actions dans l'application, ou par écrit. Si une instruction lui semble contraire à la loi, il prévient le client.</li>
        <li>Ne jamais vendre, louer, publier ni utiliser les données pour lui-même ou pour de la publicité.</li>
        <li>Garder les données confidentielles. Toute personne qui y aurait accès pour le service est tenue au secret.</li>
        <li>Protéger les données (article 32 du RGPD) : connexions chiffrées (HTTPS), mots de passe stockés de façon illisible, accès limités par les droits donnés à chaque membre, contrôle des droits dans la base elle-même.</li>
        <li>Aider le client à répondre aux personnes qui demandent l'accès, la correction ou l'effacement de leurs données, et lui transmettre sans délai une telle demande reçue directement.</li>
        <li>Prévenir le client d'une violation de données qui le concerne dans les meilleurs délais, et au plus tard 48 heures après l'avoir découverte, avec les informations utiles pour qu'il puisse, si besoin, la déclarer à la CNIL.</li>
        <li>Aider le client, si besoin, pour une analyse d'impact.</li>
        <li>Mettre à la disposition du client les informations nécessaires pour vérifier le respect de ce contrat, et répondre à ses questions.</li>
        <li>Tenir le registre des traitements faits pour le compte de ses clients.</li>
      </ul>
      <h2>5. Les autres prestataires (sous-traitants ultérieurs)</h2>
      <p>Le client autorise le recours aux prestataires suivants, qui sont tenus aux mêmes obligations de protection :</p>
      <ul className="list-disc space-y-1 ps-5">
        <li><strong>Supabase</strong> : base de données et comptes, données hébergées en Irlande (Union européenne).</li>
        <li><strong>Vercel Inc.</strong> (États-Unis) : hébergement du site. Il traite des données techniques (adresse IP, page demandée), parfois hors de l'Union européenne, avec les garanties prévues par le RGPD pour ces transferts.</li>
        <li><strong>Google, Apple, Mozilla ou Microsoft</strong>, selon le téléphone : envoi des notifications, si le membre les accepte. L'avis est chiffré et ne contient jamais le texte du message.</li>
        <li><strong>jsDelivr</strong> : téléchargement du programme de lecture des tickets, qui voit l'adresse IP. La photo, elle, est lue sur le téléphone.</li>
      </ul>
      <p>
        Tout nouveau prestataire est annoncé au client par email au moins 30 jours avant. Le client peut s'y opposer : il peut alors
        télécharger ses données et supprimer son espace sans frais.
      </p>
      <h2>6. Durées de conservation</h2>
      <p>
        Trajets, historique et messages : environ 12 mois. Photos des tickets et des frais : environ 13 mois. Photos d'état des lieux :
        30 jours, sauf litige. Photos de location : environ 4 mois après le retour, sauf litige. Contrats de location : 5 ans. Fiches
        clients et leurs voitures : 3 ans après le dernier contact, ou dès que le client les supprime. Rendez-vous : 1 an. Absences : 60 jours après leur fin. Tickets, frais, indemnités et recharges : jusqu'à la suppression de
        l'espace, pour la comptabilité. Devis, factures et avoirs : jamais effacés automatiquement, jusqu'à la suppression de l'espace ; l'entreprise doit en garder une copie 10 ans (export CSV et impression en PDF).
      </p>
      <h2>7. Les engagements du client</h2>
      <ul className="list-disc space-y-1 ps-5">
        <li>Avoir une raison légale de traiter ces données, et n'utiliser l'Espace Pro que pour la gestion des véhicules.</li>
        <li>Informer ses salariés (et le CSE s'il y en a un) avant de l'utiliser : ce qui est noté, pourquoi, et pendant combien de temps.</li>
        <li>Donner à chaque membre seulement les droits dont il a besoin, et retirer un membre qui quitte l'équipe.</li>
        <li>Garder lui-même les justificatifs originaux que la loi l'oblige à conserver.</li>
      </ul>
      <h2>8. Fin du contrat</h2>
      <p>
        Avant de partir, le client peut télécharger ses données (fichiers pour Excel et PDF). Quand le responsable supprime l'espace,
        toutes ses données sont effacées de la base tout de suite, sans copie gardée par le sous-traitant. Il ne reste que des
        données techniques effacées automatiquement par les hébergeurs.
      </p>
      <h2>9. Signature (facultative)</h2>
      <div className="space-y-4">
        <p>Pour le client — entreprise, nom et fonction du signataire, date :</p>
        <div className={signature} />
        <p>Signature :</p>
        <div className={signature} />
        <p>Pour le sous-traitant : {config.editeur}, le ………………… Signature :</p>
        <div className={signature} />
      </div>
      <Imprimer />
    </PageTexte>
  );
}
