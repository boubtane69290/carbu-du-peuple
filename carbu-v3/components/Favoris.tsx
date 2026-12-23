"use client";

import Partager from "@/components/Partager";
import { nomEtVille } from "@/components/PartagerStation";
import { carteMaps } from "@/lib/partage";
import { useEffect, useState } from "react";
import OuvertureStation from "@/components/Ouverture";
import { AvisStation } from "@/components/Signaler";
import ActionsStation from "@/components/ActionsStation";
import Alerte from "@/components/Alerte";
import type { Brouillon } from "@/components/Carnet";
import { DatePrix, Etoile, Itineraire, NomStation, Totem } from "@/components/CarteStation";
import { nomCarburant } from "@/components/ChoixCarburant";
import { ilYA, joliNom, prixLitre, symbole } from "@/lib/format";
import { t } from "@/lib/langue";
import { deviseDe, paysDeId } from "@/lib/pays";
import { useChargerAvis } from "@/lib/signalements";
import { useStocke } from "@/lib/stockage";
import type { Carburant, ReponseFavoris } from "@/lib/types";

const AUCUN: string[] = [];
const JAMAIS: Record<string, { jour: string; prix: number; avant?: number }> = {};

export default function Favoris({ noterPlein, chercher }: { noterPlein: (b: Brouillon) => void; chercher: () => void }) {
  const [favoris, setFavoris] = useStocke<string[]>("favoris", AUCUN);
  const [carburant] = useStocke<Carburant>("carburant", "Gazole");
  const [donnees, setDonnees] = useState<ReponseFavoris | null>(null);
  const [erreur, setErreur] = useState(false);
  const [vus, setVus] = useStocke<Record<string, { jour: string; prix: number; avant?: number }>>("prix-vus", JAMAIS);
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
        // Comparé au dernier prix vu sur ce téléphone, un autre jour.
        const jour = new Date().toLocaleDateString("sv-SE");
        const suivi = { ...vus };
        for (const s of d.stations) for (const [c, p] of Object.entries(s.prix)) {
          const k = `${s.id}|${c}`;
          const v = suivi[k];
          if (p && v?.jour !== jour) suivi[k] = { jour, prix: p.valeur, avant: v?.prix };
        }
        setVus(Object.fromEntries(Object.entries(suivi).filter(([k]) => favoris.includes(k.split("|")[0]))));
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
      <Alerte favoris={favoris} carburant={carburant} actuel={stations[0]?.prix[carburant]?.valeur ?? null} />
      <ul className="space-y-3">
        {stations.map((s) => {
          const p = s.prix[carburant];
          const avant = vus[`${s.id}|${carburant}`]?.avant;
          const ecart = p && avant ? p.valeur - avant : 0;
          return (
            <li key={s.id} className="space-y-3 rounded-lg border border-trait bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                {p ? (
                  <div>
                    <Totem prix={p.valeur} devise={deviseDe(paysDeId(s.id))} />
                    <DatePrix maj={p.maj} />
                    {avant && Math.abs(ecart) / avant >= 0.025 && (
                      <p className={`font-semibold ${ecart > 0 ? "text-perte" : "text-gain"}`}>{t(ecart > 0 ? "En hausse de {montant} depuis votre dernière visite" : "En baisse de {montant} depuis votre dernière visite", { montant: `${prixLitre(Math.abs(ecart))} ${symbole(deviseDe(paysDeId(s.id)))}/L` })}</p>
                    )}
                  </div>
                ) : (
                  <div>
                    <p className="font-semibold text-perte">{s.anciens?.includes(carburant) ? t("Prix de plus de 5 jours : il n'est plus affiché.") : t("Pas de {carburant} en ce moment", { carburant: nomCarburant(carburant, paysDeId(s.id)) })}</p>
                    {s.ruptures?.[carburant] && <p className="text-sm text-gris">{t("En rupture, déclaré {quand}", { quand: ilYA(s.ruptures[carburant]!) })}</p>}
                  </div>
                )}
                <Etoile active basculer={() => retirer(s.id)} />
              </div>
              <div>
                <NomStation station={s} />
                <OuvertureStation station={s} />
              </div>
              <AvisStation id={s.id} carburant={carburant} pays={paysDeId(s.id)} maj={p?.maj} />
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
              {p && <ActionsStation station={s} carburant={carburant} prix={p.valeur} maj={p.maj} />}
            </li>
          );
        })}
      </ul>
      {!!donnees && (
        <Partager
          large
          nom={t("Partager mes stations")}
          texte={() => [t("Vos stations favorites"), ...stations.map((s) => { const p = s.prix[carburant]; return `${nomEtVille(s)}${p ? ` : ${nomCarburant(carburant, paysDeId(s.id))} ${prixLitre(p.valeur)} ${symbole(deviseDe(paysDeId(s.id)))}` : ""}\n${carteMaps(s.lat, s.lng)}`; })]}
        />
      )}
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
