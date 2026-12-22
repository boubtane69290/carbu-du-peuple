"use client";

import config from "@/data/config.json";
import { t as T } from "@/lib/langue";

/** L'essentiel du contrat de sous-traitance. À revoir avec le texte complet (app/sous-traitance/page.tsx). */
export default function EssentielSousTraitance() {
  return (
    <>
      <p>{T("Ce contrat applique l'article 28 du RGPD. L'entreprise qui crée un Espace Pro est responsable de ses données ; {a} les héberge pour elle.", { a: config.editeur })}</p>
      <h2>{T("Nos engagements")}</h2>
      <p>{T("Traiter les données seulement pour faire marcher le service, ne jamais les vendre ni les publier, les protéger (connexions chiffrées, mots de passe illisibles, accès limités), aider l'entreprise à répondre aux demandes des salariés, et la prévenir sous 48 heures en cas de fuite.")}</p>
      <h2>{T("Les prestataires")}</h2>
      <p>{T("Supabase (base de données en Irlande, dans l'Union européenne), Vercel (hébergement du site, données techniques parfois hors de l'Union européenne), et, si on les accepte, les services de notifications du téléphone. Un nouveau prestataire est annoncé 30 jours avant.")}</p>
      <h2>{T("Les engagements de l'entreprise")}</h2>
      <p>{T("Informer ses salariés avant d'utiliser l'Espace Pro, donner à chacun seulement les droits utiles, et garder les justificatifs originaux.")}</p>
      <h2>{T("À la fin")}</h2>
      <p>{T("L'entreprise peut tout télécharger. Quand elle supprime son espace, toutes ses données sont effacées tout de suite.")}</p>
    </>
  );
}
