import type { Metadata } from "next";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Mentions légales | ${config.nom}` };

export default function Page() {
  return (
    <PageTexte titre="Mentions légales et contact">
      <h2>Éditeur</h2>
      <p>{config.editeur || "À compléter dans le fichier data/config.json"}</p>
      <h2>Contact</h2>
      <p>
        {config.email ? <a href={`mailto:${config.email}`}>{config.email}</a> : "À compléter dans le fichier data/config.json"}
      </p>
      <h2>Hébergeur</h2>
      <p>{config.hebergeur}</p>
      <h2>Données</h2>
      <p>
        Prix des carburants : ministère chargé de l'Économie,{" "}
        <a href="https://www.prix-carburants.gouv.fr/rubrique/opendata/">prix-carburants.gouv.fr</a>, Licence Ouverte 2.0.
        Enseignes :{" "}
        <a href="https://www.data.gouv.fr/datasets/referentiel-des-noms-et-enseignes-de-stations-service-enrichi-par-openstreetmap">référentiel Chiffrex</a>,
        d'après OpenStreetMap, <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>. AdBlue et cartes acceptées :{" "}
        <a href="https://www.data.gouv.fr/datasets/stations-service-1">contributeurs d'OpenStreetMap, par Osmose</a>, ODbL 1.0. Les marques citées
        appartiennent à leurs propriétaires. Communes : API Géo, geo.api.gouv.fr. Prix à
        l'étranger : Geoportal de Gasolineras, MITECO (Espagne, CC BY 4.0) ; MIMIT, Osservaprezzi Carburanti (Italie, IODL 2.0) ;
        E-Control, Spritpreisrechner (Autriche) ; MTS-K par Tankerkönig (Allemagne, CC BY 4.0). Régie de l'énergie du Québec ; CNE (Mexique) ; Fuel Finder, GOV.UK (Royaume-Uni, Open Government Licence v3.0 ; si le service est indisponible, copie horaire du dépôt public Fuel Finder Archive) ; DGEG (Portugal) ; Monitorul Prețurilor Carburanților, Consiliul Concurenței (Roumanie) ; Ministarstvo gospodarstva, mzoe-gor.hr (Croatie) ; goriva.si (Slovénie) ; gasvaktin, licence MIT (Islande) ; FuelWatch © State of Western Australia (Australie-Occidentale). Prix moyens : Weekly Oil Bulletin, Commission européenne, par{" "}
        <a href="https://www.fuel-prices.eu/research/">fuel-prices.eu</a> (CC BY 4.0) ; U.S. Energy Information Administration ; prix maximum belges : SPF Économie, par be.STAT (Statbel). Lieux
        sans prix : TomTom, <a href="https://www.openstreetmap.org/copyright">contributeurs d'OpenStreetMap</a> (ODbL). Bornes et stations E85 aux États-Unis : <a href="https://afdc.energy.gov/stations/">Alternative Fuels Data Center</a>, U.S. Department of Energy. Itinéraires : TomTom et IGN, Géoplateforme. Bornes de
        recharge : base nationale IRVE, <a href="https://transport.data.gouv.fr/">transport.data.gouv.fr</a>, Licence Ouverte 2.0. Rappels de véhicules :{" "}
        <a href="https://rappel.conso.gouv.fr/">RappelConso</a>, DGCCRF, Licence Ouverte 2.0. Position des villes :{" "}
        <a href="https://www.geonames.org/">GeoNames</a>, CC BY 4.0. {config.nom} est une application indépendante, sans lien avec l'administration.
      </p>
      <p>
        Les prix sont déclarés par les stations et peuvent contenir des erreurs. Le prix affiché à la pompe fait foi. Les
        économies indiquées sont des estimations.
      </p>
      <p>
        Les signalements viennent des utilisateurs et ne sont pas vérifiés. Pour demander le retrait d'un signalement faux, écrivez à
        l'adresse ci-dessus en indiquant la station.
      </p>
      <h2>Logiciels libres</h2>
      <p>Lecture des tickets : Tesseract et Tesseract.js, licence Apache 2.0.</p>
      <h2>Police de caractères</h2>
      <p>Fira Sans, licence SIL Open Font 1.1.</p>
    </PageTexte>
  );
}
