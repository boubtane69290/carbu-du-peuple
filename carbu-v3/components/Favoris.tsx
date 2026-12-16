"use client";

import { useEffect, useState } from "react";
import type { Brouillon } from "@/components/Carnet";
import { Etoile, Itineraire, NomStation, Totem } from "@/components/CarteStation";
import { nomCarburant } from "@/components/ChoixCarburant";
import { ilYA, joliNom } from "@/lib/format";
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
        <h2 className="text-xl font-extrabold">Vos stations favorites</h2>
        <p className="mt-1">Touchez l'étoile d'une station pour retrouver son prix ici, sans refaire de recherche.</p>
        <button type="button" onClick={chercher} className="mt-4 h-12 w-full rounded-lg bg-route font-semibold text-white">
          Chercher une station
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
      <h2 className="px-1 text-xl font-extrabold">{nomCarburant(carburant)} dans vos favoris</h2>
      {!donnees && !erreur && <p role="status" className="py-6 text-center text-lg">Recherche des prix…</p>}
      {erreur && (
        <div role="alert" className="rounded-lg border-l-8 border-perte bg-white p-4">
          <p>Les prix n'ont pas pu être chargés. Vérifiez votre réseau.</p>
          <button type="button" onClick={() => setEssai(essai + 1)} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
            Réessayer
          </button>
        </div>
      )}
      <ul className="space-y-3">
        {stations.map((s) => {
          const p = s.prix[carburant];
          return (
            <li key={s.id} className="space-y-3 rounded-lg border border-trait bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                {p ? (
                  <div>
                    <Totem prix={p.valeur} />
                    <p className="mt-1.5 text-sm text-gris">Prix mis à jour {ilYA(p.maj)}</p>
                  </div>
                ) : (
                  <p className="font-semibold">Pas de {nomCarburant(carburant)} en ce moment</p>
                )}
                <Etoile active basculer={() => retirer(s.id)} />
              </div>
              <div>
                <NomStation station={s} />
              </div>
              <Itineraire lat={s.lat} lng={s.lng} />
              {p && (
                <button
                  type="button"
                  onClick={() => noterPlein({ prix: p.valeur, lieu: [s.enseigne, joliNom(s.ville)].filter(Boolean).join(", ") })}
                  className="-my-1 h-11 w-full font-semibold text-route underline underline-offset-4"
                >
                  Noter un plein ici
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {absentes.length > 0 && (
        <div className="rounded-lg bg-white p-4">
          <p>
            {absentes.length === 1
              ? "Une station favorite ne publie plus de prix. Elle est peut-être fermée."
              : `${absentes.length} stations favorites ne publient plus de prix. Elles sont peut-être fermées.`}
          </p>
          <button type="button" onClick={() => setFavoris(favoris.filter((f) => !absentes.includes(f)))} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
            Retirer des favoris
          </button>
        </div>
      )}
    </section>
  );
}
