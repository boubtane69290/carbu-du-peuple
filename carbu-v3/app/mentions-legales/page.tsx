import type { Metadata } from "next";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Mentions légales | ${config.nom}` };

export default function Page() {
  return (
    <PageTexte titre="Mentions légales et contact">
      <h2>Éditeur</h2>
      <p>{config.editeur || "À compléter dans le fichier data/config.json"}</p>
      <h2>Contact et publicité</h2>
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
        d'après OpenStreetMap, <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>. Les marques citées
        appartiennent à leurs propriétaires. Communes : API Géo, geo.api.gouv.fr. Itinéraires : IGN, Géoplateforme. Bornes de
        recharge : base nationale IRVE, <a href="https://transport.data.gouv.fr/">transport.data.gouv.fr</a>, Licence Ouverte 2.0. {config.nom} est une application indépendante, sans lien avec l'administration.
      </p>
      <p>
        Les prix sont déclarés par les stations et peuvent contenir des erreurs. Le prix affiché à la pompe fait foi. Les
        économies indiquées sont des estimations.
      </p>
      <h2>Police de caractères</h2>
      <p>Fira Sans, licence SIL Open Font 1.1.</p>
    </PageTexte>
  );
}
