"use client";

import Tiroir from "@/components/Tiroir";
import { useEffect, useState } from "react";
import Connexion from "@/components/pro/Connexion";
import { compteActif, effacerCopie, oublierCompte, synchroniser, useCompte } from "@/lib/compte";
import { locale, serveur as S, t, useLangue } from "@/lib/langue";
import { TEXTES_PRO } from "@/lib/langue-pro";
import { base, deconnecter, emailConnecte, estConnecte } from "@/lib/pro";

const bouton = "min-h-12 w-full rounded-lg border-2 border-route bg-white px-3 py-2 font-semibold text-route disabled:opacity-50";
const lien = "block min-h-11 font-semibold underline underline-offset-4";

/** Adresse email et mot de passe, pour retrouver ses données sur un autre téléphone. Facultatif. */
export default function Compte() {
  useLangue(TEXTES_PRO); // les écrans de connexion sont ceux de l'Espace Pro
  const etat = useCompte();
  const [ouvert, setOuvert] = useState(false);
  const [connecte, setConnecte] = useState(false);
  const [erreur, setErreur] = useState("");
  const [demande] = useState(() => location.hash === "#compte"); // lien « Mon compte » de l'accueil
  useEffect(() => setConnecte(estConnecte()), [etat]);
  const actif = connecte && compteActif();

  const essayer = async (f: () => Promise<unknown>) => {
    setErreur("");
    try {
      await f();
    } catch (e) {
      setErreur(S((e as Error).message));
    }
    setConnecte(estConnecte());
  };
  function sortir() {
    oublierCompte();
    deconnecter();
    setConnecte(false);
    setOuvert(false);
  }

  return (
    <Tiroir id="compte" titre={t("Mon compte")} sous={connecte && etat.phase !== "erreur" && emailConnecte()} ouvert={demande || etat.phase === "conflit" || etat.phase === "erreur"}>
      {!connecte ? (
        <>
          <p className="mt-1">{t("Facultatif et gratuit. Avec votre adresse email et un mot de passe, vous retrouvez vos favoris, votre carnet et votre voiture sur un autre téléphone.")}</p>
          {ouvert ? (
            <div className="mt-3 rounded-lg bg-white p-4">
              <Connexion creer invitation={null} perso suite={() => { setOuvert(false); setConnecte(true); synchroniser(); }} />
            </div>
          ) : (
            <button type="button" onClick={() => setOuvert(true)} className="mt-3 min-h-12 w-full rounded-lg bg-route px-3 font-semibold text-white">{t("Créer un compte ou me connecter")}</button>
          )}
        </>
      ) : (
        <div className="mt-2 rounded-lg bg-white p-4">
          <p className="wrap-anywhere">{t("Connecté avec {email}", { email: emailConnecte() })}</p>
          {etat.phase === "conflit" ? (
            <div role="alert" className="mt-3 space-y-2">
              <p className="font-semibold">{t("Ce téléphone et votre compte ont des données différentes. Lesquelles voulez-vous garder ? Les autres seront remplacées.")}</p>
              <button type="button" className={bouton} onClick={() => synchroniser("compte")}>{t("Celles de mon compte")}</button>
              <button type="button" className={bouton} onClick={() => synchroniser("telephone")}>{t("Celles de ce téléphone")}</button>
            </div>
          ) : (
            <>
              <p role="status" className={etat.phase === "erreur" ? "font-semibold text-perte" : "font-semibold text-gain"}>
                {etat.phase === "attente" ? t("Un instant…") : etat.phase === "erreur" ? S(etat.erreur) : actif && etat.quand ? t("Vos données sont enregistrées dans votre compte. Dernière fois : {date}.", { date: new Date(etat.quand).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }) : ""}
              </p>
              <button type="button" className={`mt-3 ${bouton}`} disabled={etat.phase === "attente"} onClick={() => synchroniser()}>{actif ? t("Enregistrer maintenant") : t("Enregistrer mes données dans ce compte")}</button>
            </>
          )}
          <p className="mt-3 text-sm text-gris">{t("Les papiers du coffre-fort et votre place de parking restent seulement sur ce téléphone.")}</p>
          {erreur && <p role="alert" className="mt-2 font-semibold text-perte">{erreur}</p>}
          <div className="mt-2">
            <button type="button" className={lien} onClick={sortir}>{t("Me déconnecter")}</button>
            {actif && <button type="button" className={lien} onClick={() => confirm(t("Effacer la copie gardée dans votre compte ? Vos données restent sur ce téléphone.")) && essayer(effacerCopie)}>{t("Effacer la copie du compte")}</button>}
            <button type="button" className={`${lien} text-perte`} onClick={() => confirm(t("Supprimer votre compte et la copie de vos données ? Si vous utilisez l'Espace Pro, vous n'y aurez plus accès. C'est définitif.")) && essayer(async () => { await base("supprimer_compte"); sortir(); })}>{t("Supprimer mon compte")}</button>
          </div>
        </div>
      )}
    </Tiroir>
  );
}
