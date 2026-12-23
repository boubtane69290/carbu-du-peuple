"use client";

import Partager from "@/components/Partager";
import Tiroir from "@/components/Tiroir";
import { lazy, Suspense, useState } from "react";
import type { Plein } from "@/components/Carnet";
import ChampNombre from "@/components/ChampNombre";
import CartesFidelite from "@/components/CartesFidelite";
import FicheAuto from "@/components/FicheAuto";
import Garee from "@/components/Garee";
import Coffre from "@/components/Coffre";
import { AUCUNE_ENERGIE, type Energie, energiesDuPays, nomsEnergies } from "@/components/ChoixCarburant";
import Prets from "@/components/Prets";
import HorsService from "@/components/HorsService";
import RappelsConstructeurs from "@/components/RappelsConstructeurs";
import {
  type Age, AGES, CARNET_VIDE, type CarnetAuto, type Carrosserie, CARROSSERIES, DETAIL_AGES, CONSO_KWH, estimer, etatPoste, type Etat, intervalles, type Lieu, lienMaps, type Moteur,
  MOTEURS, type Poste, POSTES, type Profil, type Recherche, type Suivi,
} from "@/lib/auto";
import type { Vehicule } from "@/lib/economie";
import { enDecimal, lireNombre } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { arrondi, demanderPosition } from "@/lib/lieux";
import { MARQUES } from "@/lib/marques";
import { usePays } from "@/lib/ou";
import { useStocke } from "@/lib/stockage";
import { convertirConso, deKm, deKwh, enMiles, tk, uniteConso, versKm, versKwh } from "@/lib/unites";
import type { Carburant } from "@/lib/types";

const VEHICULE: Vehicule = { reservoir: 50, conso: 6 };
const Calculs = lazy(() => import("@/components/Calculs"));
const AUCUN_PLEIN: Plein[] = [];
const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

function aujourdhui() {
  return new Date().toLocaleDateString("sv-SE");
}
const enKilometres = (n: number) => tk("{n} km", { n: Math.round(deKm(n)).toLocaleString(locale()) });
/** Un intervalle moyen converti en miles est arrondi à 500 : « 9 500 mi », pas « 9 321 mi ». */
const rondIntervalle = (km: number) => (enMiles() ? Math.round(deKm(km) / 500) * 500 : km);
/** Kilométrage gardé -> texte du champ, et nombre saisi -> kilomètres. */
const champKm = (km: number | null | undefined) => (km == null ? "" : String(Math.round(deKm(km))));
const enConso = (n: number, unite: "L" | "kWh") => (unite === "kWh" ? [enDecimal(deKwh(n)), tk("kWh/100 km")] : [enDecimal(convertirConso(n)), uniteConso()]);
const enDate = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
/** Entier positif ; null si le champ est vide, NaN s'il est illisible. */
const entier = (s: string) => {
  if (!s.trim()) return null;
  const n = lireNombre(s);
  return Number.isInteger(n) && n >= 0 && n < 2_000_000 ? n : NaN;
};

/* ------------------------------- Consommation ------------------------------ */

function Groupe<C extends string>({ nom, options, valeur, choisir, detail }: { nom: string; options: Record<C, string>; valeur: C; choisir: (c: C) => void; detail?: Record<C, string> }) {
  return (
    <fieldset>
      <legend className="font-semibold">{t(nom)}</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        {(Object.keys(options) as C[]).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === valeur}
            onClick={() => choisir(c)}
            className={`min-h-12 flex-1 rounded-lg border-2 px-2.5 py-1 leading-tight font-semibold whitespace-nowrap ${c === valeur ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`}
          >
            {t(options[c])}
            {detail && <span className="block text-xs font-normal">{t(detail[c])}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Une ou deux énergies. La recherche prévient ensuite si on choisit le mauvais carburant. */
function BonCarburant({ pays }: { pays: string }) {
  const [energies, setEnergies] = useStocke<Energie[]>("energies", AUCUNE_ENERGIE);
  const [carburant, setCarburant] = useStocke<Carburant>("carburant", "Gazole");
  const [, setElectrique] = useStocke<boolean>("electrique", false);

  function basculer(e: Energie) {
    const n = energies.includes(e) ? energies.filter((x) => x !== e) : [...energies, e].slice(-2);
    setEnergies(n);
    // La recherche part tout de suite avec le bon carburant.
    const liquide = n.find((x): x is Carburant => x !== "Electrique");
    if (n.length) setElectrique(!liquide);
    if (liquide && !n.includes(carburant)) setCarburant(liquide);
  }

  return (
    <Tiroir titre={t("Que prend votre voiture ?")} sous={energies.length> 0 && t("À mettre : {a}", { a: nomsEnergies(energies, pays) })}>
      <p className="mt-1">{t("Choisissez une ou deux énergies, par exemple gazole et électrique. FULLX vous prévient si vous cherchez le mauvais carburant.")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {energiesDuPays(pays).map((e) => (
          <button key={e} type="button" aria-pressed={energies.includes(e)} onClick={() => basculer(e)} className={`min-h-12 rounded-lg border-2 px-3 font-semibold ${energies.includes(e) ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`}>
            {nomsEnergies([e], pays)}
          </button>
        ))}
      </div>
      {energies.length > 0 && <p className="mt-3 rounded-lg bg-signal px-4 py-3 text-xl font-extrabold text-asphalte">{t("À mettre : {a}", { a: nomsEnergies(energies, pays) })}</p>}
      <p className="mt-2 text-sm text-gris">{t("En cas de doute, regardez l'étiquette dans la trappe à carburant.")}</p>
    </Tiroir>
  );
}

const DEPART: Profil = { carrosserie: "citadine", moteur: "essence", age: "moyenne" };

function Consommation() {
  const [profil, setProfil] = useStocke<Profil | null>("auto", null);
  const [vehicule, setVehicule] = useStocke<Vehicule>("vehicule", VEHICULE);
  const [kwh, setKwh] = useStocke<number>("conso-kwh", CONSO_KWH);
  const [carburant, setCarburant] = useStocke<Carburant>("carburant", "Gazole");
  const [, setElectrique] = useStocke<boolean>("electrique", false);
  const p = profil ?? DEPART;
  const e = estimer(p);
  const utilisee = e.unite === "kWh" ? kwh : vehicule.conso;

  function changer(morceau: Partial<Profil>) {
    const nouveau = { ...p, ...morceau };
    const x = estimer(nouveau);
    setProfil(nouveau);
    if (x.unite === "kWh") setKwh(x.conso);
    else setVehicule({ conso: x.conso, reservoir: x.reservoir! });
    // Le carburant cherché suit le moteur, sans écraser un choix déjà compatible (E85 ou SP98 en essence).
    setElectrique(nouveau.moteur === "electrique");
    if (nouveau.moteur === "diesel") setCarburant("Gazole");
    else if (nouveau.moteur === "gpl") setCarburant("GPLc");
    else if (nouveau.moteur !== "electrique" && (carburant === "Gazole" || carburant === "GPLc")) setCarburant("E10");
  }

  return (
    <Tiroir titre={t("Combien consomme votre voiture ?")} sous={profil !== null && enConso(utilisee, e.unite).join(" ")}>
      <div className="space-y-4">
        <Groupe<Carrosserie> nom="Type de voiture" options={CARROSSERIES} valeur={p.carrosserie} choisir={(carrosserie) => changer({ carrosserie })} />
        <Groupe<Moteur> nom="Énergie" options={MOTEURS} valeur={p.moteur} choisir={(moteur) => changer({ moteur })} />
        <Groupe<Age> nom="Âge" options={AGES} detail={DETAIL_AGES} valeur={p.age} choisir={(age) => changer({ age })} />
        <div aria-live="polite" className="border-t border-trait pt-3">
          <p className="text-3xl leading-tight font-extrabold tabular-nums">
            {enConso(e.conso, e.unite)[0]} <span className="text-lg">{enConso(e.conso, e.unite)[1]}</span>
          </p>
          {profil === null ? (
            <button type="button" onClick={() => changer({})} className="mt-2 h-12 w-full rounded-lg bg-route font-semibold text-white">{t("Utiliser cette estimation")}</button>
          ) : utilisee === e.conso ? (
            <p className="font-semibold text-gain">{e.unite === "kWh" ? t("Utilisée pour le coût de vos trajets.") : t("Utilisée pour votre économie réelle et le coût de vos trajets.")}</p>
          ) : (
            <>
              <p>{t("Vous avez noté {n} vous-même : c'est ce chiffre qui est utilisé.", { n: enConso(utilisee, e.unite).join(" ") })}</p>
              <button type="button" onClick={() => changer({})} className="h-11 font-semibold text-route underline underline-offset-4">{t("Utiliser cette estimation")}</button>
            </>
          )}
          <p className="mt-4 font-semibold">{t("Vous connaissez votre vraie consommation ? Écrivez-la ici.")}</p>
          <div className="mt-1 flex gap-3">
            {e.unite === "kWh" ? (
              <ChampNombre id="ma-conso" nom={t("Consommation")} unite={tk("kWh/100 km")} valeur={deKwh(kwh)} min={5} max={150} changer={(n) => setKwh(versKwh(n))} />
            ) : (
              <>
                <ChampNombre id="ma-conso" nom={t("Consommation")} unite={uniteConso()} valeur={convertirConso(vehicule.conso)} min={enMiles() ? 5 : 1} max={enMiles() ? 200 : 60} changer={(n) => setVehicule({ ...vehicule, conso: convertirConso(n) })} />
                <ChampNombre id="mon-reservoir" nom={t("Votre réservoir")} unite={t("litres")} valeur={vehicule.reservoir} min={5} max={1500} changer={(reservoir) => setVehicule({ ...vehicule, reservoir })} />
              </>
            )}
          </div>
          <p className="mt-1 text-sm text-gris">{t("Moyenne en ville et sur route. Votre carnet de pleins donne votre vrai chiffre.")}</p>
        </div>
      </div>
    </Tiroir>
  );
}

/* -------------------------------- Entretien -------------------------------- */

const COULEURS = {
  ok: { barre: "bg-gain", texte: "text-gain", nom: "En ordre" },
  bientot: { barre: "bg-orange", texte: "text-orange", nom: "Bientôt" },
  urgent: { barre: "bg-perte", texte: "text-perte", nom: "À faire maintenant" },
} as const;

function reste(e: Etat): string {
  return [
    e.resteKm !== null && (e.resteKm > 0 ? t("Encore {km}", { km: enKilometres(e.resteKm) }) : e.resteKm === 0 ? t("C'est le moment") : t("Dépassé de {km}", { km: enKilometres(-e.resteKm) })),
    e.echeance && (e.echeance > aujourdhui() ? t("avant le {date}", { date: enDate(e.echeance) }) : t("date dépassée depuis le {date}", { date: enDate(e.echeance) })),
  ].filter(Boolean).join(", ");
}

function CartePoste({ poste, carnet, changer, pays }: { poste: Poste; carnet: CarnetAuto; changer: (s: Suivi) => void; pays: string }) {
  const p = POSTES[poste];
  const s = carnet.postes[poste];
  const e = etatPoste(poste, s, carnet.km, aujourdhui());
  const auKm = p.km !== null;
  const defaut = intervalles(poste, s);
  const [edition, setEdition] = useState(false);
  const [km, setKm] = useState("");
  const [date, setDate] = useState("");
  const [tousKm, setTousKm] = useState("");
  const [tousMois, setTousMois] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const c = e && COULEURS[e.niveau];
  const prefixeKm = s?.tousKm ? champKm(s.tousKm) : defaut.km ? String(rondIntervalle(defaut.km)) : "";

  function ouvrir() {
    setKm(champKm(s?.km));
    setDate(s?.date ?? "");
    setTousKm(prefixeKm);
    setTousMois(defaut.mois?.toString() ?? "");
    setErreur(null);
    setEdition(!edition);
  }

  function enregistrer() {
    const lu = auKm ? entier(km) : null;
    const k = lu === null ? null : versKm(lu);
    const ik = entier(tousKm);
    const im = entier(tousMois);
    const refus =
      Number.isNaN(k) || Number.isNaN(ik) || Number.isNaN(im) || ik === 0 || im === 0 || (im ?? 0) > 240
        ? t("Vérifiez les nombres.")
        : k !== null && carnet.km !== null && k > carnet.km
          ? t("Le dernier entretien ne peut pas dépasser votre compteur ({km}).", { km: enKilometres(carnet.km) })
          : date > aujourdhui()
            ? t("La date ne peut pas être dans le futur.")
            : k === null && !date
              ? auKm ? t("Indiquez le kilométrage ou la date.") : t("Indiquez la date.")
              : auKm && !defaut.mois && im === null && k === null
                ? t("Indiquez le kilométrage.")
                : null;
    setErreur(refus);
    if (refus) return;
    changer({
      km: k,
      date: date || null,
      ...(auKm && tousKm === prefixeKm ? (s?.tousKm ? { tousKm: s.tousKm } : {}) : ik && auKm && versKm(ik) !== p.km ? { tousKm: versKm(ik) } : {}),
      ...(im && im !== p.mois ? { tousMois: im } : {}),
    });
    setEdition(false);
  }

  return (
    <li className="rounded-lg border border-trait bg-white p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-semibold">{t(p.nom)}</h3>
        <span className={`font-extrabold ${c?.texte ?? "text-gris"}`}>{c ? t(c.nom) : t("À renseigner")}</span>
      </div>
      <div className="mt-2 h-3 overflow-hidden rounded-full bg-brume" role="img" aria-label={e ? t("{n} % de l'intervalle écoulé", { n: Math.round(e.part * 100) }) : t("À renseigner")}>
        {e && c && <div className={`h-full rounded-full ${c.barre}`} style={{ width: `${Math.max(4, Math.min(100, e.part * 100))}%` }} />}
      </div>
      {e ? (
        <p className="mt-1.5">{reste(e)}</p>
      ) : (
        <p className="mt-1.5 text-gris">
          {s && carnet.km === null && auKm ? t("Indiquez votre compteur en haut pour voir la suite.") : t("En moyenne tous les {quoi}.", { quoi: [defaut.km && enKilometres(s?.tousKm ?? versKm(rondIntervalle(defaut.km))), defaut.mois && (defaut.mois >= 24 && defaut.mois % 12 === 0 ? t("{n} ans", { n: defaut.mois / 12 }) : t("{n} mois", { n: defaut.mois }))].filter(Boolean).join(` ${t("ou")} `) })}
        </p>
      )}
      <div className="flex flex-wrap gap-x-5">
        <button type="button" aria-expanded={edition} onClick={ouvrir} className="min-h-11 font-semibold text-route underline underline-offset-4">
          {s ? t("Modifier") : t("Noter le dernier")}
        </button>
        {e && e.niveau !== "ok" && (
          <a className="flex min-h-11 items-center font-semibold text-route underline underline-offset-4" target="_blank" rel="noopener noreferrer" href={lienMaps(p.recherche, pays, null)}>
            {t("Trouver où le faire")}
          </a>
        )}
        {s && (
          <button
            type="button"
            onClick={() => confirm(t("Noter que c'est fait aujourd'hui ?")) && changer({ ...s, km: auKm ? carnet.km : null, date: aujourdhui() })}
            className="min-h-11 min-w-11 font-semibold text-route underline underline-offset-4"
          >
            {t("C'est fait")}
          </button>
        )}
      </div>
      {edition && (
        <div className="mt-1 grid grid-cols-2 gap-3 rounded-lg bg-brume p-3">
          {auKm && (
            <label>
              {tk("Fait à (km)")}
              <input className={champ} inputMode="numeric" autoComplete="off" value={km} onChange={(x) => setKm(x.currentTarget.value)} />
            </label>
          )}
          <label className={auKm ? "" : "col-span-2"}>
            {t("Fait le")}
            <input className={champ} type="date" max={aujourdhui()} value={date} onChange={(x) => setDate(x.currentTarget.value)} />
          </label>
          {auKm && (
            <label>
              {tk("Tous les (km)")}
              <input className={champ} inputMode="numeric" autoComplete="off" value={tousKm} onChange={(x) => setTousKm(x.currentTarget.value)} />
            </label>
          )}
          <label className={auKm ? "" : "col-span-2"}>
            {t("Tous les (mois)")}
            <input className={champ} inputMode="numeric" autoComplete="off" placeholder={t("Facultatif")} value={tousMois} onChange={(x) => setTousMois(x.currentTarget.value)} />
          </label>
          {erreur && <p role="alert" className="col-span-2 text-perte">{erreur}</p>}
          <button type="button" onClick={enregistrer} className="col-span-2 h-12 rounded-lg bg-route font-semibold text-white">{t("Enregistrer")}</button>
        </div>
      )}
      {poste === "controle" && pays === "FR" && <p className="text-sm text-gris">{t("En France : le premier avant les 4 ans de la voiture, puis tous les 2 ans.")}</p>}
    </li>
  );
}

function Entretien({ pays }: { pays: string }) {
  const [carnet, setCarnet] = useStocke<CarnetAuto>("entretien", CARNET_VIDE);
  const [pleins] = useStocke<Plein[]>("pleins", AUCUN_PLEIN);
  const [saisie, setSaisie] = useState<string | null>(null);
  // Le dernier plein peut donner un compteur plus récent que celui noté ici.
  const duCarnet = pleins.reduce<number | null>((m, p) => (p.km !== null && (m === null || p.km > m) ? p.km : m), null);
  const propose = duCarnet !== null && duCarnet > (carnet.km ?? 0) ? duCarnet : null;
  return (
    <Tiroir titre={t("Entretien de la voiture")}>
      <label className="mt-3 block rounded-lg bg-white p-4 font-semibold">
        {tk("Votre compteur aujourd'hui (km)")}
        <input
          className={champ}
          inputMode="numeric"
          autoComplete="off"
          aria-invalid={saisie !== null && Number.isNaN(entier(saisie))}
          value={saisie ?? champKm(carnet.km)}
          onChange={(e) => {
            setSaisie(e.currentTarget.value);
            const k = entier(e.currentTarget.value);
            if (!Number.isNaN(k)) setCarnet({ ...carnet, km: k === null ? null : versKm(k) });
          }}
          onBlur={() => setSaisie(null)}
        />
      </label>
      {propose !== null && (
        <button type="button" onClick={() => setCarnet({ ...carnet, km: propose })} className="min-h-11 font-semibold text-route underline underline-offset-4">
          {t("Reprendre {km}, noté à votre dernier plein", { km: enKilometres(propose) })}
        </button>
      )}
      <ul className="mt-3 space-y-3">
        {(Object.keys(POSTES) as Poste[]).map((p) => (
          <CartePoste key={p} poste={p} carnet={carnet} pays={pays} changer={(s) => setCarnet({ ...carnet, postes: { ...carnet.postes, [p]: s } })} />
        ))}
      </ul>
      {Object.keys(carnet.postes).length > 0 && (
        <div className="mt-3">
          <Partager
            large
            nom={t("Partager mon entretien")}
            texte={() => [
              t("Entretien de la voiture"),
              carnet.km !== null && `${t("Compteur")} : ${enKilometres(carnet.km)}`,
              ...(Object.keys(POSTES) as Poste[]).map((p) => {
                const s = carnet.postes[p];
                const e = etatPoste(p, s, carnet.km, aujourdhui());
                return s && `${t(POSTES[p].nom)} : ${[s.date && enDate(s.date), s.km != null && enKilometres(s.km), e && reste(e)].filter(Boolean).join(", ")}`;
              }),
            ]}
          />
        </div>
      )}
      <p className="mt-2 text-sm text-gris">{t("Intervalles moyens. Le carnet du constructeur passe toujours avant. Un bruit, une vibration ou un voyant : n'attendez pas, allez chez un garagiste.")}</p>
    </Tiroir>
  );
}

/* ------------------------------ Services proches ---------------------------- */

const SERVICES: [Recherche, string, string][] = [
  ["vidange", "Vidange pas chère", "M6 3h7l4 5v13H6zM9 3v5h8M9.5 14.5c0-1.5 2-3.5 2-3.5s2 2 2 3.5a2 2 0 0 1-4 0z"],
  ["pneus", "Pneus et montage", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v5M12 16v5M3 12h5M16 12h5"],
  ["freins", "Plaquettes de frein", "M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM3 7a11 11 0 0 0 0 10M21 7a11 11 0 0 1 0 10"],
  ["controle", "Contrôle technique", "M6 3h12v18H6zM9 8h6M9 12l1.5 1.5L14 10.5M9 17h6"],
  ["lavage", "Lavage et gonflage", "M4 17h16M5 17l1.5-5h11L19 17v3M5 17v3M8 4v3M12 3v4M16 4v3"],
];

function ServicesAuto({ pays }: { pays: string }) {
  const [ville, setVille] = useState("");
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [etat, setEtat] = useState<"" | "attente" | string>("");
  const [marque, setMarque] = useStocke<string>("marque", "");
  const lieu: Lieu = ville.trim() ? { ville } : gps;
  const bouton = "flex min-h-16 items-center gap-3 rounded-lg bg-white px-3 py-2 leading-tight font-semibold active:bg-brume";
  return (
    <Tiroir titre={t("Un garage ou un service près de vous")}>
      <p className="mt-1">{t("Chaque bouton ouvre Google Maps avec la bonne recherche. Comparez les avis et demandez toujours un devis.")}</p>
      <div className="mt-3 flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t("Ville")}</span>
          <input className="h-12 w-full rounded-lg border border-gris/60 bg-white px-3 text-lg" placeholder={t("Ville (facultatif)")} autoComplete="off" value={ville} onChange={(e) => setVille(e.currentTarget.value)} />
        </label>
        <button
          type="button"
          aria-pressed={gps !== null && !ville.trim()}
          disabled={etat === "attente"}
          onClick={async () => {
            setEtat("attente");
            try {
              const { coords } = await demanderPosition(t("Vous pouvez aussi écrire votre ville."));
              setGps({ lat: arrondi(coords.latitude), lng: arrondi(coords.longitude) });
              setVille("");
              setEtat("");
            } catch (e) {
              setEtat(e instanceof Error ? e.message : "");
            }
          }}
          className={`h-12 shrink-0 rounded-lg border-2 px-3 font-semibold ${gps && !ville.trim() ? "border-route bg-route text-white" : "border-route bg-white text-route"}`}
        >
          {etat === "attente" ? t("Un instant…") : t("Ma position")}
        </button>
      </div>
      {etat && etat !== "attente" && <p role="alert" className="mt-1 text-perte">{etat}</p>}
      <ul className="mt-3 grid grid-cols-2 gap-2">
        {SERVICES.map(([quoi, nom, trace]) => (
          <li key={quoi} className="min-w-0 last:col-span-2">
            <a className={`${bouton} h-full`} target="_blank" rel="noopener noreferrer" href={lienMaps(quoi, pays, lieu)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 shrink-0 text-route" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d={trace} />
              </svg>
              <span className="min-w-0 wrap-anywhere hyphens-auto">{t(nom)}</span>
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-2 rounded-lg bg-white p-3">
        <label>
          {t("Concession, marque au choix")}
          <div className="mt-1 flex gap-2">
            <select className="h-12 min-w-0 flex-1 rounded-lg border border-gris/60 bg-white px-2 font-semibold" value={marque} onChange={(e) => setMarque(e.currentTarget.value)}>
              <option value="">{t("Toutes les marques")}</option>
              {MARQUES.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <a className="flex h-12 items-center rounded-lg bg-route px-4 font-semibold text-white" target="_blank" rel="noopener noreferrer" href={lienMaps("concession", pays, lieu, marque)}>
              {t("Chercher")}
            </a>
          </div>
        </label>
      </div>
    </Tiroir>
  );
}

const VUES = ["Mon véhicule", "Fiche", "Calculs"] as const;

export default function MonAuto() {
  const [pays] = usePays();
  const [vue, setVue] = useState<(typeof VUES)[number]>(() => {
    try {
      const v = sessionStorage.getItem("fx-auto-vue");
      sessionStorage.removeItem("fx-auto-vue");
      if (v && (VUES as readonly string[]).includes(v)) return v as (typeof VUES)[number];
    } catch {}
    return "Mon véhicule";
  });
  const [carnet] = useStocke<CarnetAuto>("entretien", CARNET_VIDE);
  const [pleins] = useStocke<Plein[]>("pleins", AUCUN_PLEIN);
  const compteur = pleins.reduce<number | null>((m, p) => (p.km !== null && p.km > (m ?? -1) ? p.km : m), carnet.km);
  return (
    <div className="space-y-2.5 px-3 py-4">
      <div className="grid grid-cols-3 gap-2">
        {VUES.map((v) => (
          <button key={v} type="button" aria-pressed={vue === v} onClick={() => setVue(v)} className={`min-h-12 rounded-lg border-2 px-1 leading-tight font-semibold ${vue === v ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`}>{t(v)}</button>
        ))}
      </div>
      {vue === "Mon véhicule" && (
        <>
          <BonCarburant pays={pays} />
          <Consommation />
          <Entretien pays={pays} />
          <h2 className="px-1 pt-3 text-base font-extrabold text-gris">{t("En cas de souci")}</h2>
          <HorsService />
          <ServicesAuto pays={pays} />
          <RappelsConstructeurs />
          <h2 className="px-1 pt-3 text-base font-extrabold text-gris">{t("Au quotidien")}</h2>
          <Garee />
          <Prets />
          <CartesFidelite />
          <h2 className="px-1 pt-3 text-base font-extrabold text-gris">{t("Papiers")}</h2>
          <Coffre />
        </>
      )}
      {vue === "Fiche" && <FicheAuto compteur={compteur} />}
      {vue === "Calculs" && <Suspense fallback={<p role="status">{t("Un instant…")}</p>}><Calculs /></Suspense>}
    </div>
  );
}
