"use client";

import Partager from "@/components/Partager";
import Tiroir from "@/components/Tiroir";
import { type FormEvent, useEffect, useState } from "react";
import { locale, t } from "@/lib/langue";
import { lireReponse } from "@/lib/lieux";
import { estMarque, MARQUES } from "@/lib/marques";
import type { ReponseRappels } from "@/lib/rappels";
import { useStocke } from "@/lib/stockage";

const TAKATA = "https://www.ecologie.gouv.fr/rappel-airbag-takata";

/** Rappels officiels pour une marque et un modèle. Une fiche trouvée ne prouve rien : le constructeur confirme avec le numéro VIN. */
export default function RappelsConstructeurs() {
  const [marque, setMarque] = useStocke<string>("marque", "");
  const [modele, setModele] = useStocke<string>("modele", "");
  const [saisie, setSaisie] = useState<string | null>(null);
  const [demande, setDemande] = useState<{ marque: string; modele: string } | null>(null);
  const [lu, setLu] = useState<ReponseRappels | "attente" | { erreur: string } | null>(null);
  const [tous, setTous] = useState(false);
  const choisie = estMarque(marque) ? marque : "";

  // La voiture déjà enregistrée est vérifiée à chaque ouverture : un nouveau rappel apparaît donc tout seul.
  useEffect(() => {
    if (choisie && modele) setDemande({ marque: choisie, modele });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!demande) return;
    let actif = true;
    setLu("attente");
    setTous(false);
    lireReponse<ReponseRappels>(`/api/rappels?${new URLSearchParams(demande)}`)
      .then((r) => actif && setLu(r))
      .catch((e) => actif && setLu({ erreur: e instanceof Error ? e.message : "" }));
    return () => {
      actif = false;
    };
  }, [demande]);

  function chercher(e: FormEvent) {
    e.preventDefault();
    if (!choisie) return setLu({ erreur: t("Choisissez la marque.") });
    const m = (saisie ?? modele).trim().slice(0, 40);
    setModele(m);
    setDemande({ marque: choisie, modele: m });
  }

  const r = lu && typeof lu === "object" && "rappels" in lu ? lu : null;
  const airbag = r?.rappels.some((x) => x.airbag);
  const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";
  return (
    <Tiroir titre={t("Votre voiture est-elle rappelée ?")}>
      <p className="mt-1">{t("Airbags Takata, freins, risque d'incendie : la réparation d'un rappel de sécurité est gratuite chez le constructeur.")}</p>
      <form onSubmit={chercher} className="mt-3 grid grid-cols-2 gap-3">
        <label>
          {t("Marque")}
          <select className={champ} value={choisie} onChange={(e) => setMarque(e.currentTarget.value)}>
            <option value="">{t("Choisir")}</option>
            {MARQUES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label>
          {t("Modèle")}
          <input className={champ} autoComplete="off" maxLength={40} placeholder="208, Clio, C3…" value={saisie ?? modele} onChange={(e) => setSaisie(e.currentTarget.value)} />
        </label>
        <button type="submit" className="col-span-2 h-12 rounded-lg bg-route font-semibold text-white">{t("Vérifier les rappels")}</button>
      </form>

      <div role="status" className="mt-3 space-y-3">
        {lu === "attente" && <p>{t("Un instant…")}</p>}
        {lu && typeof lu === "object" && "erreur" in lu && <p className="text-perte">{lu.erreur}</p>}
        {r && demande && (
          <>
            <p className={`rounded-lg border-s-8 bg-white p-3 font-semibold ${r.rappels.length ? "border-s-perte" : "border-s-gris"}`}>
              {r.rappels.length === 0
                ? t("Aucune fiche trouvée pour « {modele} ». Cela ne prouve pas que votre voiture n'est pas rappelée.", { modele: `${demande.marque} ${demande.modele}`.trim() })
                : r.rappels.length === 1
                  ? t("1 fiche de rappel pour {modele}", { modele: `${demande.marque} ${demande.modele}`.trim() })
                  : t("{n} fiches de rappel pour {modele}", { n: r.rappels.length, modele: `${demande.marque} ${demande.modele}`.trim() })}
            </p>
            {airbag && (
              <p className="rounded-lg bg-perte p-3 text-white">
                <strong className="font-extrabold">{t("Airbag dangereux : vérifiez tout de suite.")}</strong>{" "}
                {t("Si le constructeur dit « stop drive », ne roulez plus avec cette voiture.")}{" "}
                <a className="font-semibold underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={TAKATA}>{t("Page officielle Takata")}</a>
              </p>
            )}
            <p>
              {t("Seul le constructeur peut confirmer, avec le numéro VIN : 17 caractères, case E de la carte grise.")}
            </p>
          </>
        )}
      </div>
      {r && r.rappels.length > 0 && (
        <>
          <ul className="mt-3 space-y-3">
            {(tous ? r.rappels : r.rappels.slice(0, 3)).map((x) => (
              <li key={x.lien} className="space-y-1 rounded-lg border border-trait bg-white p-4" lang="fr" dir="ltr">
                <p className="text-sm text-gris">
                  {new Date(`${x.date}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })}
                  {x.airbag && <strong className="ms-2 rounded bg-perte px-1.5 py-0.5 text-white">Airbag</strong>}
                </p>
                <h3 className="font-semibold wrap-anywhere">{x.modeles}</h3>
                {x.risque && <p className="font-semibold text-perte">{x.risque}</p>}
                <p className="text-[0.95rem]">{x.motif}</p>
                {x.numeros && <p className="text-sm wrap-anywhere text-gris">{x.numeros}</p>}
                <a className="flex min-h-11 items-center font-semibold text-route underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={x.lien}>{t("Lire la fiche officielle")}</a>
                <Partager texte={() => [t("Votre voiture est-elle rappelée ?"), x.modeles, x.risque, x.lien]} />
              </li>
            ))}
          </ul>
          {!tous && r.rappels.length > 3 && (
            <button type="button" onClick={() => setTous(true)} className="mt-3 h-12 w-full rounded-lg border border-gris/60 bg-white font-semibold">
              {t("Voir les {n} fiches", { n: r.rappels.length })}
            </button>
          )}
        </>
      )}
      <p className="mt-2 text-sm text-gris">
        {t("Source : RappelConso, base officielle française, textes en français.")}{" "}
        <a className="underline" target="_blank" rel="noopener noreferrer" href="https://rappel.conso.gouv.fr/">rappel.conso.gouv.fr</a>
      </p>
    </Tiroir>
  );
}
