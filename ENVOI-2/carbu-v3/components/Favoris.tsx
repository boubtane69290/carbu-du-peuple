"use client";

import { useEffect, useState } from "react";
import OuvertureStation from "@/components/Ouverture";
import { AvisStation } from "@/components/Signaler";
import ActionsStation from "@/components/ActionsStation";
import Alerte from "@/components/Alerte";
import type { Brouillon } from "@/components/Carnet";
import { Etoile, Itineraire, NomStation, Totem } from "@/components/CarteStation";
import { nomCarburant } from "@/components/ChoixCarburant";
import { ilYA, joliNom } from "@/lib/format";
import { t } from "@/lib/langue";
import { deviseDe, paysDeId } from "@/lib/pays";
import { useChargerAvis } from "@/lib/signalements";
import { useStocke } from "@/lib/stockage";
import type { Carburant, ReponseFavoris } from "@/lib/types";

const AUCUN: string[] = [];

export default function Favoris({ noterPlein, chercher }: { noterPlein: (b: Brouillon) => void; chercher: () => void }) {
  const [favoris, setFavoris] = useStocke<string[]>("favoris", AUCUN);
  const [carburant] = useStocke<Carburant>("carburant", "Gazole");
  const [donnees, setDonnees] = useState<ReponseFavoris | null>(null);
  const [erreur, setErreur] = useState(false);
  const [essai, setEssai] = useState(0);
  const cle = favoris.join(",");
  useChargerAvis(favoris);

  useEffect(() => {
    if (!cle) return;
    const arret = new AbortController();
    fetch(`/api/stations?ids=${cle}`, { signal: arret.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: ReponseFavoris) => {
        setDonnees(d);
        setErreur(false);
      })
      .catch(() => {
        if (!arret.signal.aborted) setErreur(true);
      });
    return () => arret.abort();
  }, [cle, essai]);

  const retirer = (id: string) => setFavoris(favoris.filter((f) => f !== id));

  if (favoris.length === 0) {
    return (
      <section className="px-4 py-6">
        <h2 className="text-xl font-extrabold">{t("Vos stations favorites")}</h2>
        <p className="mt-1">{t("Touchez l'étoile d'une station pour retrouver son prix ici, sans refaire de recherche.")}</p>
        <button type="button" onClick={chercher} className="mt-4 h-12 w-full rounded-lg bg-route font-semibold text-white">
          {t("Chercher une station")}
        </button>
      </section>
    );
  }

  const stations = (donnees?.stations ?? [])
    .filter((s) => favoris.includes(s.id))
    .sort((a, b) => (a.prix[carburant]?.valeur ?? 99) - (b.prix[carburant]?.valeur ?? 99));
  const absentes = donnees ? favoris.filter((id) => !donnees.stations.some((s) => s.id === id)) : [];

  return (
    <section className="space-y-3 px-3 py-4">
      <h2 className="px-1 text-xl font-extrabold">{t("{carburant} dans vos favoris", { carburant: nomCarburant(carburant) })}</h2>
      {!donnees && !erreur && <p role="status" className="py-6 text-center text-lg">{t("Recherche des prix…")}</p>}
      {erreur && (
        <div role="alert" className="rounded-lg border-s-8 border-perte bg-white p-4">
          <p>{t("Les prix n'ont pas pu être chargés. Vérifiez votre réseau.")}</p>
          <button type="button" onClick={() => setEssai(essai + 1)} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
            {t("Réessayer")}
          </button>
        </div>
      )}
      <Alerte favoris={favoris} carburant={carburant} />
      <ul className="space-y-3">
        {stations.map((s) => {
          const p = s.prix[carburant];
          return (
            <li key={s.id} className="space-y-3 rounded-lg border border-trait bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                {p ? (
                  <div>
                    <Totem prix={p.valeur} devise={deviseDe(paysDeId(s.id))} />
                    <p className="mt-1.5 text-sm text-gris">{p.maj ? t("Prix mis à jour {quand}", { quand: ilYA(p.maj) }) : t("Prix officiel en vigueur")}</p>
                  </div>
                ) : (
                  <div>
                    <p className="font-semibold text-perte">{t("Pas de {carburant} en ce moment", { carburant: nomCarburant(carburant, paysDeId(s.id)) })}</p>
                    {s.ruptures?.[carburant] && <p className="text-sm text-gris">{t("En rupture, déclaré {quand}", { quand: ilYA(s.ruptures[carburant]!) })}</p>}
                  </div>
                )}
                <Etoile active basculer={() => retirer(s.id)} />
              </div>
              <div>
                <NomStation station={s} />
                <OuvertureStation station={s} />
              </div>
              <AvisStation id={s.id} carburant={carburant} pays={paysDeId(s.id)} />
              <Itineraire lat={s.lat} lng={s.lng} />
              {p && (
                <button
                  type="button"
                  onClick={() => noterPlein({ prix: p.valeur, devise: deviseDe(paysDeId(s.id)), lieu: [s.enseigne, joliNom(s.ville)].filter(Boolean).join(", ") })}
                  className="-my-1 h-11 w-full font-semibold text-route underline underline-offset-4"
                >
                  {t("Noter un plein ici")}
                </button>
              )}
              {p && <ActionsStation station={s} carburant={carburant} prix={p.valeur} />}
            </li>
          );
        })}
      </ul>
      {absentes.length > 0 && (
        <div className="rounded-lg bg-white p-4">
          <p>
            {absentes.length === 1
              ? t("Une station favorite ne publie plus de prix. Elle est peut-être fermée.")
              : t("{n} stations favorites ne publient plus de prix. Elles sont peut-être fermées.", { n: absentes.length })}
          </p>
          <button type="button" onClick={() => setFavoris(favoris.filter((f) => !absentes.includes(f)))} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
            {t("Retirer des favoris")}
          </button>
        </div>
      )}
    </section>
  );
}
