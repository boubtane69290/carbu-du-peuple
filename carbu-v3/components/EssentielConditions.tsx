"use client";

import config from "@/data/config.json";
import { t as T } from "@/lib/langue";

/** L'essentiel des conditions d'utilisation. À revoir avec le texte complet (app/conditions/page.tsx). */
export default function EssentielConditions() {
  return (
    <>
      <h2>{T("Le service")}</h2>
      <p>{T("{a} montre les prix des carburants et aide à gérer des véhicules. Il est édité par {b}.", { a: config.nom, b: config.editeur })}</p>
      <h2>{T("Prix")}</h2>
      <p>{T("La partie pour les conducteurs est gratuite. L'Espace Pro est gratuit pendant le lancement. S'il devient payant, chaque responsable est prévenu par email 30 jours avant, et peut refuser, télécharger ses données et partir sans frais.")}</p>
      <h2>{T("Les chiffres")}</h2>
      <p>{T("Les prix viennent de sources publiques et peuvent être faux : le prix à la pompe fait foi. La TVA, les indemnités et les bilans sont indicatifs : faites-les valider par votre comptable. La lecture des tickets peut se tromper : vérifiez avant d'enregistrer.")}</p>
      <h2>{T("Vos engagements")}</h2>
      <p>{T("Donnez des informations exactes, gardez votre mot de passe secret, informez vos salariés, ne surveillez personne, et gardez les justificatifs originaux.")}</p>
      <h2>{T("Vos données")}</h2>
      <p>{T("Elles appartiennent à l'entreprise. Elle peut les télécharger et tout supprimer à tout moment. Elles ne sont ni vendues ni publiées.")}</p>
      <h2>{T("Responsabilité et changements")}</h2>
      <p>{T("Le service peut tomber en panne : téléchargez régulièrement vos données. Un changement important des conditions est annoncé 30 jours avant. Le droit français s'applique.")}</p>
    </>
  );
}
