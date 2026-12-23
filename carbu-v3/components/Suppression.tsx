"use client";
// Page demandée par Google Play : comment supprimer son compte et ses données, avec ou sans l'application.
import config from "@/data/config.json";
import { t as T } from "@/lib/langue";

export default function Suppression() {
  const sujet = encodeURIComponent(T("{a} : supprimer mon compte", { a: config.nom }));
  return (
    <>
      <p>{T("Vous pouvez supprimer votre compte et vos données à tout moment, gratuitement. C'est immédiat et définitif.")}</p>
      <h2>{T("Sans compte")}</h2>
      <p>{T("Vos favoris, votre carnet, vos dépenses, vos rappels et vos papiers restent seulement sur votre téléphone. Pour les effacer : onglet Infos, puis « Vos données », puis « Effacer mes données ». Désinstaller l'application les efface aussi.")}</p>
      <h2>{T("Avec un compte")}</h2>
      <p>{T("Onglet Infos, puis « Mon compte », puis « Supprimer mon compte ». Le compte et la copie de vos données sont effacés tout de suite.")}</p>
      <h2>{T("Espace Pro")}</h2>
      <p>{T("Onglet Gestion (ou Compte), puis « Supprimer mon compte ». Le responsable peut aussi supprimer tout l'espace de l'entreprise : toutes ses données sont alors effacées tout de suite.")}</p>
      <p>{T("Gardez d'abord une copie de vos factures : la loi demande de les conserver 10 ans.")}</p>
      <h2>{T("Sans l'application")}</h2>
      <p>
        {T("Écrivez-nous depuis l'adresse email de votre compte :")}{" "}
        <a href={`mailto:${config.email}?subject=${sujet}`}>{config.email}</a>.{" "}
        {T("Nous supprimons le compte et toutes ses données sous 30 jours au plus, et nous vous le confirmons par email.")}
      </p>
      <h2>{T("Ce qui reste")}</h2>
      <p>{T("Rien n'est gardé après la suppression, sauf des journaux techniques des hébergeurs (adresse IP, page demandée), effacés automatiquement en quelques semaines.")}</p>
    </>
  );
}
