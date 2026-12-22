import type { Metadata } from "next";
import EssentielConditions from "@/components/EssentielConditions";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Conditions d'utilisation | ${config.nom}` };

export default function Page() {
  return (
    <PageTexte titre="Conditions d'utilisation" essentiel={<EssentielConditions />}>
      <p>Version du 22 décembre 2026. En utilisant {config.nom}, vous acceptez ces conditions.</p>
      <h2>1. Qui édite {config.nom}</h2>
      <p>
        {config.nom} est édité par {config.editeur}, {config.statut.toLowerCase()}
        {config.siret ? `, SIRET ${config.siret}` : ""}{config.adresse ? `, ${config.adresse}` : ""}. Contact : <a href={`mailto:${config.email}`}>{config.email}</a>.
      </p>
      <h2>2. Ce que fait le service</h2>
      <p>
        {config.nom} montre les prix des carburants et les bornes de recharge, calcule des trajets et aide à suivre les dépenses
        d'une voiture. L'Espace Pro aide une entreprise, une famille ou un garage à gérer ses véhicules : prises et retours,
        tickets, frais, entretien, messages, bilans.
      </p>
      <h2>3. Prix et gratuité</h2>
      <p>
        La partie pour les conducteurs est gratuite. L'Espace Pro est gratuit pendant la période de lancement. Si un abonnement
        payant est créé, chaque responsable d'espace sera prévenu par email au moins 30 jours avant. Il pourra refuser,
        télécharger ses données et supprimer son espace sans frais. Rien ne sera jamais facturé sans son accord écrit.
      </p>
      <h2>4. Les prix des carburants</h2>
      <p>
        Ils viennent de sources publiques, citées dans les mentions légales. Ils peuvent être en retard ou faux : le prix
        affiché à la pompe fait toujours foi. Une station peut aussi être fermée ou en rupture.
      </p>
      <h2>5. Les calculs</h2>
      <p>
        La TVA récupérable, les indemnités kilométriques, les bilans, les consommations et les économies estimées sont des
        calculs indicatifs. Ils ne remplacent ni un comptable ni un conseil juridique. L'entreprise les fait valider par son
        comptable avant de les utiliser. La lecture automatique des tickets et des factures peut se tromper : chaque chiffre
        doit être vérifié avant l'enregistrement.
      </p>
      <h2>6. Ce que vous vous engagez à faire</h2>
      <ul className="list-disc space-y-1 ps-5">
        <li>Donner des informations exactes et garder votre mot de passe secret.</li>
        <li>N'utiliser l'Espace Pro que pour la gestion des véhicules, et pas pour surveiller une personne.</li>
        <li>Pour une entreprise : informer ses salariés (et le CSE s'il y en a un) avant d'utiliser l'Espace Pro.</li>
        <li>Garder les justificatifs originaux (tickets, factures) aussi longtemps que la loi le demande : {config.nom} n'est pas un archivage légal.</li>
        <li>Ne pas essayer de contourner la sécurité, ni d'envoyer des fichiers dangereux.</li>
      </ul>
      <h2>7. Vos données</h2>
      <p>
        Les données d'un Espace Pro appartiennent à l'entreprise qui l'a créé. Elle peut les télécharger (fichiers pour Excel, PDF)
        et tout supprimer à tout moment. {config.nom} ne les vend pas, ne les publie pas, et ne les envoie à aucune administration
        de lui-même : seule la loi, par exemple la demande d'un juge, peut l'y obliger. Le détail est dans la{" "}
        <a href="/confidentialite">politique de confidentialité</a> et le <a href="/sous-traitance">contrat de sous-traitance</a>.
      </p>
      <h2>8. Disponibilité</h2>
      <p>
        Nous faisons de notre mieux pour que le service marche tout le temps, sans pouvoir le garantir : une panne, une
        maintenance ou un problème chez un hébergeur peut l'arrêter. Pensez à télécharger régulièrement vos données
        importantes. Le service peut évoluer : une fonction peut être ajoutée, changée ou retirée.
      </p>
      <h2>9. Responsabilité</h2>
      <p>
        {config.nom} n'est pas responsable d'une décision prise à partir d'un prix, d'un calcul ou d'une information du service,
        ni d'une perte due à une mauvaise utilisation, à un mot de passe partagé ou à une panne. Cette limite ne s'applique pas
        quand la loi l'interdit, par exemple en cas de faute grave.
      </p>
      <h2>10. Suspension et fin</h2>
      <p>
        Vous pouvez supprimer votre compte ou votre espace à tout moment, dans l'application. Un compte peut être suspendu en cas
        d'abus grave, par exemple une tentative d'intrusion, après un avertissement sauf urgence.
      </p>
      <h2>11. Changements</h2>
      <p>
        Ces conditions peuvent changer. Un changement important est annoncé dans l'application, et par email aux responsables
        d'espace, au moins 30 jours avant.
      </p>
      <h2>12. Loi applicable</h2>
      <p>
        Ces conditions sont soumises au droit français. En cas de désaccord, écrivez-nous d'abord : nous chercherons une solution
        à l'amiable. Un consommateur peut aussi faire appel gratuitement à un médiateur de la consommation.
      </p>
    </PageTexte>
  );
}
