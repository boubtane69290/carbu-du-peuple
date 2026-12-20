"use client";

import Partager from "@/components/Partager";
import { useState } from "react";
import { projeter } from "@/lib/calculs";
import { lireNombre } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";
import { deKm, tk, versKm } from "@/lib/unites";

const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";
const FICHE: [string, string][] = [["nom", "Nom de la voiture"], ["hauteur", "Hauteur en mètres"], ["note", "Note (bouchon fragile, code…)"], ["pneus", "Taille des pneus"], ["pression", "Pression des pneus"], ["huile", "Huile moteur"], ["ampoules", "Ampoules"], ["plaque", "Plaque"], ["assurance", "Numéro de contrat d'assurance"]];
const CONTACTS: [string, string][] = [["assistance", "Assistance de l'assurance"], ["garage", "Mon garage"], ["depanneur", "Dépanneur"]];
const EQUIPEMENTS = ["Extincteur", "Trousse de secours", "Triangle", "Gilets", "Roue de secours", "Disque de stationnement", "Chaînes à neige"];
const VIDE: Record<string, string> = {};
interface Forfait {
  debut: string;
  mois: number;
  depart: number;
  inclus: number; // km sur toute la période
}

/** Ce qu'on cherche toujours : pneus, huile, numéro d'assistance. Gardé sur le téléphone. */
export default function FicheAuto({ compteur }: { compteur: number | null }) {
  const [fiche, setFiche] = useStocke<Record<string, string>>("fiche", VIDE);
  const [forfait, setForfait] = useStocke<Forfait | null>("forfait", null);
  const [edite, setEdite] = useState(false);
  const [f, setF] = useState({ debut: "", mois: "12", depart: "", inclus: "" });
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState(false);
  const abord = (fiche.equipements ?? "").split("|").filter(Boolean);
  const remplis = [...FICHE, ...CONTACTS].filter(([k]) => fiche[k]);
  const km = (n: number) => tk("{n} km", { n: Math.round(deKm(n)).toLocaleString(locale()) });
  const prevu = forfait && compteur !== null ? projeter(forfait.debut, forfait.mois * 30.44, forfait.depart, compteur) : null;

  return (
    <>
      <section>
        <h2 className="text-xl font-extrabold">{t("Fiche de ma voiture")}</h2>
        {!edite && remplis.length > 0 && (
          <dl className="mt-3 divide-y divide-trait rounded-lg border border-trait bg-white">
            {remplis.map(([k, nom]) => (
              <div key={k} className="flex items-center justify-between gap-3 px-4 py-2">
                <dt className="text-gris">{t(nom)}</dt>
                <dd className="text-end font-semibold wrap-anywhere" dir="ltr">
                  {CONTACTS.some(([x]) => x === k) ? <a className="flex min-h-11 items-center text-route underline underline-offset-4" href={`tel:${fiche[k].replace(/[^\d+]/g, "")}`}>{fiche[k]}</a> : fiche[k]}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {edite && (
          <div className="mt-3 grid grid-cols-2 items-end gap-3">
            {[...FICHE, ...CONTACTS].map(([k, nom]) => (
              <label key={k}>
                {t(nom)}
                <input className={champ} dir="ltr" maxLength={60} autoComplete="off" type={CONTACTS.some(([x]) => x === k) ? "tel" : "text"} value={fiche[k] ?? ""} onChange={(e) => setFiche({ ...fiche, [k]: e.currentTarget.value })} />
              </label>
            ))}
          </div>
        )}
        <button type="button" onClick={() => setEdite(!edite)} className="mt-3 h-12 w-full rounded-lg border-2 border-route bg-white font-semibold text-route">{edite ? t("Enregistrer") : remplis.length ? t("Modifier") : t("Remplir ma fiche")}</button>
        {!edite && remplis.length > 0 && (
          <div className="mt-2">
            <Partager
              large
              nom={t("Partager ma fiche")}
              texte={() => [t("Fiche de ma voiture"), ...remplis.map(([k, nom]) => `${t(nom)} : ${fiche[k]}`), compteur !== null && `${t("Compteur")} : ${km(compteur)}`, abord.length > 0 && `${t("Équipements à bord")} : ${abord.map((x) => t(x)).join(", ")}`]}
            />
            <p className="mt-1 text-sm text-gris">{t("Tout ce qui est écrit dans la fiche part avec : plaque, note et numéro de contrat compris.")}</p>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-xl font-extrabold">{t("Équipements à bord")}</h2>
        <p className="mt-1">{t("Cochez ce que vous avez dans la voiture.")}</p>
        <div className="mt-2 grid grid-cols-2 gap-x-3">
          {EQUIPEMENTS.map((x) => (
            <label key={x} className="flex min-h-12 min-w-0 items-center gap-3">
              <input type="checkbox" className="size-6 shrink-0 accent-route" checked={abord.includes(x)} onChange={(e) => setFiche({ ...fiche, equipements: (e.currentTarget.checked ? [...abord, x] : abord.filter((y) => y !== x)).join("|") })} />
              <span className="min-w-0 wrap-break-word hyphens-auto">{t(x)}</span>
            </label>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-extrabold">{t("Forfait kilométrique")}</h2>
        <p className="mt-1">{t("Pour une location ou une assurance « petit rouleur » : FULLX prévoit si vous allez dépasser.")}</p>
        {forfait && !ouvert && (
          <div className="mt-3 rounded-lg bg-white p-4">
            {compteur === null ? (
              <p>{t("Notez d'abord votre compteur dans « Ma voiture », partie entretien.")}</p>
            ) : (
              <>
                <p>{t("{fait} sur {total}", { fait: km(Math.max(0, compteur - forfait.depart)), total: km(forfait.inclus) })}</p>
                {prevu === null ? (
                  <p className="text-gris">{t("La prévision s'affiche après 30 jours.")}</p>
                ) : prevu > forfait.inclus ? (
                  <p className="font-semibold text-perte">{t("À ce rythme, vous dépassez de {km}.", { km: km(prevu - forfait.inclus) })}</p>
                ) : (
                  <p className="font-semibold text-gain">{t("À ce rythme, vous ne dépassez pas.")}</p>
                )}
              </>
            )}
          </div>
        )}
        {ouvert && (
          <div className="mt-3 grid grid-cols-2 items-end gap-3">
            <label>{t("Début")}<input className={champ} type="date" value={f.debut} onChange={(e) => setF({ ...f, debut: e.currentTarget.value })} /></label>
            <label>{t("Durée (mois)")}<input className={champ} inputMode="numeric" value={f.mois} onChange={(e) => setF({ ...f, mois: e.currentTarget.value })} /></label>
            <label>{t("Compteur au début")}<input className={champ} inputMode="numeric" value={f.depart} onChange={(e) => setF({ ...f, depart: e.currentTarget.value })} /></label>
            <label>{tk("Km compris en tout")}<input className={champ} inputMode="numeric" value={f.inclus} onChange={(e) => setF({ ...f, inclus: e.currentTarget.value })} /></label>
            {erreur && <p role="alert" className="col-span-2 text-perte">{t("Vérifiez les nombres.")}</p>}
          </div>
        )}
        <div className="mt-3 flex gap-3">
          <button
            type="button"
            className="h-12 flex-1 rounded-lg border-2 border-route bg-white font-semibold text-route"
            onClick={() => {
              if (!ouvert) return setOuvert(true);
              const [m, d, i] = [f.mois, f.depart, f.inclus].map(lireNombre);
              if (!f.debut || !(m >= 1 && m <= 120) || !(d >= 0) || !(i > 0)) return setErreur(true);
              setErreur(false);
              setForfait({ debut: f.debut, mois: m, depart: versKm(d), inclus: versKm(i) });
              setOuvert(false);
            }}
          >
            {ouvert ? t("Enregistrer") : forfait ? t("Modifier") : t("Suivre mon forfait")}
          </button>
          {forfait && !ouvert && <button type="button" className="h-12 px-3 font-semibold text-perte underline underline-offset-4" onClick={() => setForfait(null)}>{t("Retirer")}</button>}
        </div>
      </section>
    </>
  );
}
