"use client";
// Ce que l'entreprise rembourse au salarié : sa propre voiture (barème kilométrique) et la recharge faite chez lui.
import { useEffect, useState } from "react";
import { Bloc, carte, Choix, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { ANNEE_BAREME, parPersonne } from "@/lib/ik";
import { locale, serveur as S, t as T } from "@/lib/langue";
import { argent, lireArgent } from "@/lib/monnaie-pro";
import { base, type PropsPro } from "@/lib/pro";
import { lireNombre } from "@/lib/format";

export interface Perso {
  ik: { id: string; nom: string; membre: string; jour: string; km: number; cv: number; electrique: boolean; motif: string }[];
  recharges: { id: string; nom: string; membre: string; jour: string; kwh: number; prix: number; plaque: string }[];
  perso: { nom: string; plaque: string; km: number }[];
  usage: { plaque: string; nom: string; type: string; carburant: string; carburant2: string | null; critair: string | null; jours: number; km: number | null }[] | null;
}

const lire = (cle: string) => {
  try {
    return localStorage.getItem(cle) ?? "";
  } catch {
    return "";
  }
};
const garder = (cle: string, v: string) => {
  try {
    localStorage.setItem(cle, v);
  } catch {}
};
const jourTexte = (j: string) => new Date(`${j}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });
const aujourdhui = () => new Date().toLocaleDateString("sv-SE");
export const CV: [string, string][] = [["3", "3 CV et moins"], ["4", "4 CV"], ["5", "5 CV"], ["6", "6 CV"], ["7", "7 CV et plus"]];

export default function FraisPerso({ t, faire, droit }: PropsPro) {
  const compta = droit("comptabilite");
  const annee = new Date().getFullYear();
  const [d, setD] = useState<Perso | null>(null);
  const [erreur, setErreur] = useState("");
  const charger = () =>
    base<Perso>("perso", { p_structure: t.structure.id, p_annee: annee })
      .then((x) => (setD(x), setErreur("")))
      .catch((e) => setErreur(S((e as Error).message)));
  useEffect(() => {
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.structure.id]);

  const [jour, setJour] = useState(aujourdhui);
  const [km, setKm] = useState("");
  const [cv, setCv] = useState(() => lire("fullx-cv") || "5");
  const [elec, setElec] = useState(() => lire("fullx-cv-elec") === "1");
  const [motif, setMotif] = useState("");
  const electriques = t.vehicules.filter((v) => v.carburant === "Électrique" || v.carburant2 === "Électrique");
  const mien = electriques.find((v) => v.trajet?.membre === t.moi.id);
  const [vehicule, setVehicule] = useState(mien?.id ?? (electriques.length === 1 ? electriques[0].id : ""));
  const [jourR, setJourR] = useState(aujourdhui);
  const [kwh, setKwh] = useState("");
  const [prix, setPrix] = useState(() => lire("fullx-prix-kwh"));

  const miens = d?.ik.filter((x) => x.membre === t.moi.id) ?? [];
  const resume = d ? parPersonne(compta ? d.ik : miens) : [];
  const recharges = d ? (compta ? d.recharges : d.recharges.filter((x) => x.membre === t.moi.id)) : [];
  const parNom = new Map<string, number>();
  for (const r of recharges) parNom.set(r.nom, (parNom.get(r.nom) ?? 0) + Math.round(r.kwh * r.prix * 100) / 100);
  const annuler = async (id: string) => confirm(T("Annuler cette ligne ?")) && (await faire("annuler_perso", { p_id: id }, T("C'est annulé."))) && charger();

  return (
    <>
      <Bloc titre={T("Ma voiture personnelle (indemnités kilométriques)")} range>
        <p className="text-gris">{T("Pour les trajets de travail faits avec votre propre voiture. Le trajet maison-travail ne compte pas.")}</p>
        <Formulaire
          bouton={T("Enregistrer le trajet")}
          envoyer={async () => {
            const n = lireNombre(km);
            if (!(n > 0 && n <= 5000)) return T("Indiquez les kilomètres parcourus.");
            if (!jour) return T("Indiquez la date.");
            garder("fullx-cv", cv);
            garder("fullx-cv-elec", elec ? "1" : "");
            if (await faire("ik", { p_structure: t.structure.id, p_jour: jour, p_km: n, p_cv: Number(cv), p_electrique: elec, p_motif: motif }, T("Trajet enregistré."))) {
              setKm("");
              setMotif("");
              charger();
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={T("Kilomètres")} inputMode="decimal" valeur={km} changer={setKm} />
            <Texte nom={T("Date")} type="date" max={aujourdhui()} valeur={jour} changer={setJour} />
          </div>
          <Choix nom={T("Puissance fiscale")} aide={T("Écrite sur la carte grise, case P.6.")} valeur={cv} changer={setCv} options={CV.map(([k, n]) => [k, T(n)])} />
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" className="size-6" checked={elec} onChange={(e) => setElec(e.currentTarget.checked)} />
            {T("Voiture électrique")}
          </label>
          <Texte nom={T("Pour quoi ?")} placeholder={T("Client, chantier, rendez-vous…")} maxLength={120} valeur={motif} changer={setMotif} />
        </Formulaire>
        {erreur && <p role="alert" className="text-perte">{erreur}</p>}
        {resume.length > 0 && (
          <div className={carte}>
            <h3 className="font-semibold">{T("Indemnités {a}", { a: annee })}</h3>
            {resume.map((x, i) => (
              <p key={i}>
                {compta && `${x.nom}, `}
                {T("{a} km, {b}", { a: x.km.toLocaleString(locale()), b: T(CV.find(([k]) => Number(k) === Math.max(3, Math.min(7, x.cv)))![1]) })}
                {x.electrique && `, ${T("électrique")}`} : <strong className="font-extrabold">{argent(x.montant)}</strong>
              </p>
            ))}
            <p className="text-sm text-gris">{T("Calcul au barème kilométrique {a} sur les kilomètres de toute l'année. À faire valider par votre comptable.", { a: ANNEE_BAREME })}</p>
          </div>
        )}
        {miens.length > 0 && (
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {miens.slice(0, 30).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0 wrap-anywhere">{[jourTexte(x.jour), `${Number(x.km).toLocaleString(locale())} km`, x.motif].filter(Boolean).join(", ")}</span>
                <button type="button" onClick={() => annuler(x.id)} className="min-h-11 shrink-0 font-semibold underline underline-offset-4">{T("Annuler")}</button>
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      {electriques.length > 0 && (
        <Bloc titre={T("Recharge à la maison")} range>
          <p className="text-gris">{T("Vous avez rechargé un véhicule de l'entreprise chez vous ? Notez les kWh : l'entreprise vous rembourse l'électricité.")}</p>
          <Formulaire
            bouton={T("Enregistrer la recharge")}
            envoyer={async () => {
              const k = lireNombre(kwh);
              const p = lireArgent(prix);
              if (!vehicule) return T("Choisissez le véhicule.");
              if (!(k > 0 && k <= 500)) return T("Indiquez le nombre de kWh.");
              if (!(p > 0 && p <= 10)) return T("Indiquez le prix du kWh.");
              garder("fullx-prix-kwh", prix);
              if (await faire("recharge", { p_vehicule: vehicule, p_jour: jourR, p_kwh: k, p_prix: p }, T("Recharge enregistrée."))) {
                setKwh("");
                charger();
              }
            }}
          >
            <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={electriques.map((v) => [v.id, nomVehicule(v)])} />
            <div className="grid grid-cols-2 gap-3">
              <Texte nom={T("kWh")} aide={T("Sur la borne ou dans l'application du véhicule")} inputMode="decimal" valeur={kwh} changer={setKwh} />
              <Texte nom={T("Prix du kWh")} aide={T("Sur votre facture d'électricité")} inputMode="decimal" placeholder="0,25" valeur={prix} changer={setPrix} />
            </div>
            <Texte nom={T("Date")} type="date" max={aujourdhui()} valeur={jourR} changer={setJourR} />
            {lireNombre(kwh) > 0 && lireArgent(prix) > 0 && <p className="font-semibold">{T("À rembourser : {a}", { a: argent(Math.round(lireNombre(kwh) * lireArgent(prix) * 100) / 100) })}</p>}
          </Formulaire>
          {parNom.size > 0 && (
            <div className={carte}>
              <h3 className="font-semibold">{T("À rembourser en {a}", { a: annee })}</h3>
              {[...parNom].map(([nom, m]) => <p key={nom}>{compta ? `${nom} : ` : ""}<strong className="font-extrabold">{argent(m)}</strong></p>)}
            </div>
          )}
          {recharges.length > 0 && (
            <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
              {recharges.slice(0, 30).map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-2">
                  <span className="min-w-0 wrap-anywhere">{[jourTexte(x.jour), compta && x.nom, x.plaque, `${Number(x.kwh).toLocaleString(locale())} kWh`, argent(Math.round(x.kwh * x.prix * 100) / 100)].filter(Boolean).join(", ")}</span>
                  {(compta || x.membre === t.moi.id) && <button type="button" onClick={() => annuler(x.id)} className="min-h-11 shrink-0 font-semibold underline underline-offset-4">{T("Annuler")}</button>}
                </li>
              ))}
            </ul>
          )}
        </Bloc>
      )}
    </>
  );
}


