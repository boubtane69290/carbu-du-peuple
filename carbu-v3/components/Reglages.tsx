"use client";

import Partager from "@/components/Partager";
import config from "@/data/config.json";
import Tiroir from "@/components/Tiroir";
import Link from "next/link";
import { lazy, Suspense, useState } from "react";
import ChoixLangue from "@/components/ChoixLangue";
import { nomPays } from "@/components/ChoixPays";
import Installer from "@/components/Installer";
import Sauvegarde from "@/components/Sauvegarde";
import { oublierCompte } from "@/lib/compte";
import { deconnecter, proConfigure } from "@/lib/pro";
import { type Theme, useApparence } from "@/lib/apparence";
import { type Langue, t } from "@/lib/langue";
import { viderCoffre } from "@/lib/coffre";
import { toutEffacer } from "@/lib/stockage";

const Compte = lazy(() => import("@/components/Compte"));

const SOURCES: [string, string, string][] = [
  ["FR", "prix-carburants.gouv.fr (Licence Ouverte 2.0)", "https://www.prix-carburants.gouv.fr/"],
  ["ES", "Geoportal de Gasolineras, MITECO (CC BY 4.0)", "https://geoportalgasolineras.es/"],
  ["IT", "MIMIT, Osservaprezzi Carburanti (IODL 2.0)", "https://www.mimit.gov.it/it/open-data/elenco-dataset/carburanti-prezzi-praticati-e-anagrafica-degli-impianti"],
  ["AT", "E-Control, Spritpreisrechner", "https://www.spritpreisrechner.at/"],
  ["DE", "MTS-K, Tankerkönig (CC BY 4.0)", "https://creativecommons.tankerkoenig.de/"],
  ["CA", "Régie de l'énergie du Québec", "https://regieessencequebec.ca/"],
  ["MX", "CNE, precios reportados por los permisionarios", "https://www.gob.mx/cne"],
  ["GB", "Fuel Finder, GOV.UK (Open Government Licence v3.0)", "https://www.gov.uk/government/collections/fuel-finder"],
  ["PT", "DGEG, Preços dos combustíveis", "https://precoscombustiveis.dgeg.gov.pt/"],
  ["RO", "Monitorul Prețurilor Carburanților, Consiliul Concurenței", "https://monitorulpreturilor.info/"],
  ["HR", "Ministarstvo gospodarstva, mzoe-gor.hr", "https://mzoe-gor.hr/"],
  ["SI", "goriva.si", "https://goriva.si/"],
  ["IS", "gasvaktin (MIT)", "https://github.com/gasvaktin/gasvaktin"],
  ["AU", "FuelWatch © State of Western Australia", "https://www.fuelwatch.wa.gov.au/"],
];

export default function Reglages({ langue, setLangue }: { langue: Langue; setLangue: (l: Langue) => void }) {
  const { theme, setTheme, grand, setGrand } = useApparence();
  const [efface, setEfface] = useState(false);
  const lien = "flex min-h-12 items-center font-semibold text-route underline underline-offset-4";
  return (
    <section className="space-y-2.5 px-3 py-4">
      <div className="rounded-lg bg-white p-4">
        <h2 className="text-lg font-extrabold">{t("Langue")}</h2>
        <ChoixLangue valeur={langue} changer={setLangue} style="mt-2 w-full border border-gris/60 bg-white" />
      </div>
      <div className="rounded-lg bg-white p-4">
        <h2 className="text-lg font-extrabold">{t("Affichage")}</h2>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {([["clair", "Clair"], ["sombre", "Sombre"], ["auto", "Auto"]] as [Theme, string][]).map(([v, nom]) => (
            <button key={v} type="button" aria-pressed={theme === v} onClick={() => setTheme(v)} className={`min-h-12 rounded-lg border-2 px-1 font-semibold wrap-anywhere ${theme === v ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`}>{t(nom)}</button>
          ))}
        </div>
        <label className="mt-2 flex min-h-12 items-center gap-3">
          <input type="checkbox" className="size-6 shrink-0 accent-route" checked={grand} onChange={(e) => setGrand(e.currentTarget.checked)} />
          {t("Grand texte")}
        </label>
        <Link className={lien} href="/rapide">{t("Écran simple : seulement la station la moins chère")}</Link>
      </div>
      <Partager large nom={t("Partager {app} à un proche", { app: config.nom })} texte={() => [t("Le carburant le moins cher et la gestion d'entreprise"), `${config.nom} : ${location.origin}`]} />
      <Installer />
      {proConfigure && <Suspense fallback={<p role="status">{t("Un instant…")}</p>}><Compte /></Suspense>}
      <Sauvegarde />
      <Tiroir titre={t("Vos données")}>
        <p className="mt-1">
          {t("Vos favoris, vos alertes, votre carnet, vos dépenses, vos rappels et les réglages de votre voiture restent sur ce téléphone. Si vous créez un compte, une copie y est enregistrée.")}
        </p>
        <button
          type="button"
          onClick={() => {
            if (confirm(t("Effacer vos favoris, vos alertes, votre carnet, vos dépenses, vos rappels et vos réglages ? C'est définitif.") + "\n\n" + t("Les papiers de votre coffre-fort seront effacés aussi."))) {
              // Déconnecté d'abord : sinon le compte recevrait des données vides.
              oublierCompte();
              deconnecter();
              toutEffacer();
              viderCoffre().catch(() => {});
              setEfface(true);
            }
          }}
          className="mt-3 h-12 w-full rounded-lg border-2 border-perte bg-white font-semibold text-perte"
        >
          {t("Effacer mes données")}
        </button>
        <p role="status" className="mt-2 font-semibold text-gain">{efface && t("Vos données sont effacées.")}</p>
      </Tiroir>
      <Tiroir titre={t("D'où viennent les informations")}>
        <div className="space-y-5">
        <div>
          <h3 className="text-lg font-extrabold">{t("D'où viennent les prix")}</h3>
          <p className="mt-1">
            {t("Les stations déclarent leurs prix à l'administration de leur pays, qui les publie. L'application n'est ni éditée ni approuvée par ces administrations. Le prix affiché à la pompe fait foi.")}
          </p>
          <ul className="mt-2 space-y-1">
            {SOURCES.map(([pays, source, url]) => (
              <li key={pays}>
                {nomPays(pays)} :{" "}
                <a className="text-route underline" href={url} target="_blank" rel="noopener noreferrer" dir="ltr">{source}</a>
              </li>
            ))}
          </ul>
          <p className="mt-2">
            {t("En Autriche, l'État ne publie que les 5 prix les plus bas autour d'un point. En Italie, les prix ont environ un jour de retard.")}
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("Prix moyens et tendance")}</h3>
          <p className="mt-1">
            {t("Les moyennes de la semaine viennent du bulletin pétrolier de la Commission européenne, compilé par fuel-prices.eu (CC BY 4.0), et de l'EIA pour les États-Unis. La tendance compare les prix de gros des 5 derniers jours aux 5 jours d'avant. C'est un indice, pas une promesse.")}{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://www.fuel-prices.eu/research/">fuel-prices.eu</a>,{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://www.eia.gov/dnav/pet/pet_pri_spt_s1_d.htm">EIA</a>
          </p>
          <p className="mt-2">
            {t("En Belgique, l'État fixe chaque jour un prix maximum. Les stations peuvent vendre moins cher.")}{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://economie.fgov.be/en/themes/energy/energy-prices/maximum-prices-petroleum/official-rate-petroleum">SPF Économie</a>
          </p>
          <p className="mt-2">
            {t("Pour aller plus loin :")}{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://www.eia.gov/petroleum/gasdiesel/" dir="ltr">EIA (États-Unis)</a>,{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://datacatalog.worldbank.org/search/dataset/0066829/global-fuel-prices-database" dir="ltr">Banque mondiale, 2015 à 2025 (ODbL)</a>
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("Stations et bornes du monde")}</h3>
          <p className="mt-1">
            {t("Là où les prix ne sont pas publics, les lieux viennent de TomTom ou d'OpenStreetMap. Certains peuvent être fermés ou manquer.")}{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap (ODbL)</a>,{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://afdc.energy.gov/stations/" dir="ltr">AFDC, U.S. Department of Energy</a>
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("Poids lourds")}</h3>
          <p className="mt-1">
            {t("En France, les stations déclarent si elles ont une piste poids lourds. Les autres pays ne le disent pas : vérifiez l'accès avant de vous y rendre.")}
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("D'où viennent les enseignes")}</h3>
          <p className="mt-1">
            {t("Du référentiel de Chiffrex, établi avec les contributeurs d'OpenStreetMap, sous licence ODbL 1.0. Une station qui vient de changer d'enseigne peut encore porter l'ancien nom.")}{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://www.data.gouv.fr/datasets/referentiel-des-noms-et-enseignes-de-stations-service-enrichi-par-openstreetmap">data.gouv.fr</a>,{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("Ruptures, horaires, AdBlue et cartes")}</h3>
          <p className="mt-1">
            {t("En France, les stations déclarent leurs ruptures et leurs horaires à l'État. L'AdBlue à la pompe et les cartes acceptées viennent d'OpenStreetMap, sous licence ODbL, et ne sont connus que pour une partie des stations.")}{" "}
            <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://www.data.gouv.fr/datasets/stations-service-1">data.gouv.fr</a>
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("Signalements des conducteurs")}</h3>
          <p className="mt-1">
            {t("Chacun peut dire qu'un carburant manque, qu'une station est fermée ou quel prix il voit. Un avis seul est « à confirmer » ; à partir de deux, il compte. Une rupture s'efface après 12 heures, un prix après 7 jours.")}
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("D'où viennent les bornes")}</h3>
          <p className="mt-1">
            {t("En France, de la base nationale publiée sur transport.data.gouv.fr (Licence Ouverte 2.0). Tous les opérateurs ne donnent pas leurs tarifs ni la disponibilité en direct.")}
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("Carte, services et historique")}</h3>
          <p className="mt-1">
            {t("La carte vient de l'IGN en France et d'OpenStreetMap ailleurs. En France, les stations déclarent leurs services elles-mêmes, et l'État garde les prix des 30 derniers jours.")}
          </p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold">{t("Comment l'économie est calculée")}</h3>
          <p className="mt-1">
            {t("On compare un plein complet dans la station à un plein dans la station la plus proche de vous. On retire ensuite le carburant brûlé pour aller plus loin et revenir. La distance est estimée : ligne droite plus 30 %.")}
          </p>
        </div>
        </div>
      </Tiroir>
      <div className="px-4">
        <a className={lien} href="/confidentialite">{t("Politique de confidentialité")}</a>
        <a className={lien} href="/mentions-legales">{t("Mentions légales et contact")}</a>
        <a className={lien} href="/conditions">{t("Conditions d'utilisation")}</a>
      </div>
    </section>
  );
}
