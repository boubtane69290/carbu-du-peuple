"use client";

import { useState } from "react";
import { toutEffacer } from "@/lib/stockage";

export default function Reglages() {
  const [efface, setEfface] = useState(false);
  const lien = "flex min-h-12 items-center font-semibold text-route underline underline-offset-4";
  return (
    <section className="space-y-6 px-4 py-5">
      <div>
        <h2 className="text-xl font-extrabold">D'où viennent les prix</h2>
        <p className="mt-1">
          Les stations déclarent leurs prix à l'État, qui les publie sur prix-carburants.gouv.fr (Licence Ouverte 2.0).
          L'application les actualise toutes les 10 minutes. Elle n'est ni éditée ni approuvée par l'administration.
        </p>
        <a className={lien} href="https://www.prix-carburants.gouv.fr/" target="_blank" rel="noopener noreferrer">
          Voir le site officiel
        </a>
      </div>
      <div>
        <h2 className="text-xl font-extrabold">D'où viennent les enseignes</h2>
        <p className="mt-1">
          Du{" "}
          <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://www.data.gouv.fr/datasets/referentiel-des-noms-et-enseignes-de-stations-service-enrichi-par-openstreetmap">référentiel des enseignes</a>{" "}
          de Chiffrex, établi avec les contributeurs d'OpenStreetMap, sous{" "}
          <a className="text-route underline" target="_blank" rel="noopener noreferrer" href="https://opendatacommons.org/licenses/odbl/1-0/">licence ODbL 1.0</a>.
          Une station qui vient de changer d'enseigne peut encore porter l'ancien nom.
        </p>
      </div>
      <div>
        <h2 className="text-xl font-extrabold">D'où viennent les bornes</h2>
        <p className="mt-1">
          De la base nationale des bornes de recharge, publiée sur transport.data.gouv.fr (Licence Ouverte 2.0). Tous les
          opérateurs ne donnent pas leurs tarifs ni la disponibilité en direct.
        </p>
      </div>
      <div>
        <h2 className="text-xl font-extrabold">Comment l'économie est calculée</h2>
        <p className="mt-1">
          On compare un plein complet dans la station à un plein dans la station la plus proche de vous. On retire ensuite
          le carburant brûlé pour aller plus loin et revenir. La distance est estimée : ligne droite plus 30 %.
        </p>
      </div>
      <div>
        <h2 className="text-xl font-extrabold">Vos données</h2>
        <p className="mt-1">
          Vos favoris, votre carnet et les réglages de votre voiture restent sur ce téléphone. Il n'y a pas de compte.
        </p>
        <button
          type="button"
          onClick={() => {
            if (confirm("Effacer vos favoris, votre carnet et vos réglages ? C'est définitif.")) {
              toutEffacer();
              setEfface(true);
            }
          }}
          className="mt-3 h-12 w-full rounded-lg border-2 border-perte bg-white font-semibold text-perte"
        >
          Effacer mes données
        </button>
        <p role="status" className="mt-2 font-semibold text-gain">{efface && "Vos données sont effacées."}</p>
      </div>
      <div>
        <a className={lien} href="/confidentialite">Politique de confidentialité</a>
        <a className={lien} href="/mentions-legales">Mentions légales et contact</a>
      </div>
    </section>
  );
}
