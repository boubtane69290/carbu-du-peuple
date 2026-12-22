"use client";

import config from "@/data/config.json";
import { langueCourante, nomIntl, t as T } from "@/lib/langue";

type Source = [texte: string, adresse?: string];
// Les noms d'organismes et de licences ne se traduisent pas.
const PRIX: Record<string, Source> = {
  FR: ["prix-carburants.gouv.fr, Licence Ouverte 2.0", "https://www.prix-carburants.gouv.fr/rubrique/opendata/"],
  ES: ["Geoportal de Gasolineras, MITECO, CC BY 4.0"],
  IT: ["MIMIT, Osservaprezzi Carburanti, IODL 2.0"],
  AT: ["E-Control, Spritpreisrechner"],
  DE: ["MTS-K, Tankerkönig, CC BY 4.0"],
  CA: ["Régie de l'énergie du Québec"],
  MX: ["CNE"],
  GB: ["Fuel Finder, GOV.UK, Open Government Licence v3.0 ; Fuel Finder Archive"],
  PT: ["DGEG"],
  RO: ["Monitorul Prețurilor Carburanților, Consiliul Concurenței"],
  HR: ["Ministarstvo gospodarstva, mzoe-gor.hr"],
  SI: ["goriva.si"],
  IS: ["gasvaktin, MIT"],
  AU: ["FuelWatch © State of Western Australia"],
};

const Ligne = ({ nom, sources }: { nom: string; sources: Source[] }) => (
  <li>
    {nom}{langueCourante() === "fr" ? "\u00a0: " : ": "}
    <bdi>
      {sources.map(([texte, adresse], i) => (
        <span key={texte}>{i > 0 && ", "}{adresse ? <a href={adresse}>{texte}</a> : texte}</span>
      ))}
    </bdi>
  </li>
);

export default function Mentions() {
  return (
    <>
      <h2>{T("Éditeur")}</h2>
      <p>{config.editeur}, {T(config.statut)}</p>
      {config.siret && <p>{T("SIRET : {a}", { a: config.siret })}</p>}
      {config.adresse && <p>{T("Adresse : {a}", { a: config.adresse })}</p>}
      <h2>{T("Contact")}</h2>
      <p><a href={`mailto:${config.email}`}>{config.email}</a></p>
      <h2>{T("Hébergeur")}</h2>
      <p>{config.hebergeur}</p>
      <h2>{T("Prix des carburants")}</h2>
      <ul className="space-y-1">
        {Object.entries(PRIX).map(([pays, source]) => <Ligne key={pays} nom={nomIntl("region", pays)} sources={[source]} />)}
        <Ligne nom={T("Prix moyens par pays")} sources={[["Weekly Oil Bulletin, European Commission"], ["fuel-prices.eu, CC BY 4.0", "https://www.fuel-prices.eu/research/"], ["U.S. Energy Information Administration"]]} />
        <Ligne nom={`${T("Prix maximum")}, ${nomIntl("region", "BE")}`} sources={[["SPF Économie, be.STAT (Statbel)"]]} />
      </ul>
      <h2>{T("Données")}</h2>
      <ul className="space-y-1">
        <Ligne nom={T("Enseignes des stations")} sources={[["Chiffrex", "https://www.data.gouv.fr/datasets/referentiel-des-noms-et-enseignes-de-stations-service-enrichi-par-openstreetmap"], ["OpenStreetMap"], ["ODbL 1.0", "https://opendatacommons.org/licenses/odbl/1-0/"]]} />
        <Ligne nom={T("AdBlue et cartes acceptées")} sources={[["OpenStreetMap, Osmose", "https://www.data.gouv.fr/datasets/stations-service-1"], ["ODbL 1.0"]]} />
        <Ligne nom={T("Communes françaises")} sources={[["API Géo, geo.api.gouv.fr"]]} />
        <Ligne nom={T("Lieux sans prix")} sources={[["TomTom"], ["OpenStreetMap, ODbL", "https://www.openstreetmap.org/copyright"]]} />
        <Ligne nom={`${T("Bornes et stations E85")}, ${nomIntl("region", "US")}`} sources={[["Alternative Fuels Data Center, U.S. Department of Energy", "https://afdc.energy.gov/stations/"]]} />
        <Ligne nom={T("Itinéraires")} sources={[["TomTom"], ["IGN, Géoplateforme"]]} />
        <Ligne nom={T("Bornes de recharge")} sources={[["IRVE, transport.data.gouv.fr, Licence Ouverte 2.0", "https://transport.data.gouv.fr/"]]} />
        <Ligne nom={T("Rappels de véhicules")} sources={[["RappelConso, DGCCRF, Licence Ouverte 2.0", "https://rappel.conso.gouv.fr/"]]} />
        <Ligne nom={T("Position des villes")} sources={[["GeoNames, CC BY 4.0", "https://www.geonames.org/"]]} />
      </ul>
      <p>{T("Les marques citées appartiennent à leurs propriétaires. {app} est une application indépendante, sans lien avec l'administration.", { app: config.nom })}</p>
      <p>{T("Les prix sont déclarés par les stations et peuvent contenir des erreurs. Le prix affiché à la pompe fait foi. Les économies indiquées sont des estimations.")}</p>
      <p>{T("Les signalements viennent des utilisateurs et ne sont pas vérifiés. Pour demander le retrait d'un signalement faux, écrivez à l'adresse ci-dessus en indiquant la station.")}</p>
      <h2>{T("Logiciels libres")}</h2>
      <p>{T("Lecture des tickets")}{langueCourante() === "fr" ? "\u00a0: " : ": "}<bdi>Tesseract, Tesseract.js, Apache 2.0</bdi></p>
      <h2>{T("Police de caractères")}</h2>
      <p>Fira Sans, SIL Open Font 1.1</p>
    </>
  );
}
