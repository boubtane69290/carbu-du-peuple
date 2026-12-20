import Partager from "@/components/Partager";
import { type ReactNode, useEffect, useState } from "react";
import { BoutonPlus } from "@/components/Tiroir";
import { nomCarburant } from "@/components/ChoixCarburant";
import { messageStation, nomEtVille } from "@/components/PartagerStation";
import { PanneauSignaler } from "@/components/Signaler";
import config from "@/data/config.json";
import { prixLitre, symbole } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { lireReponse } from "@/lib/lieux";
import { departement, deviseDe, paysDeId } from "@/lib/pays";
import { partager } from "@/lib/partage";
import { signalementsActifs } from "@/lib/signalements";
import type { Carburant, MeilleurJour, PointPrix, Station } from "@/lib/types";

const jour = (date: string) => new Date(`${date}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });

interface Mois {
  stations: Record<string, MeilleurJour>;
  dates: string[];
  prix: Record<string, (number | null)[]>;
}

/** Prix de chaque jour depuis un mois, puis le jour où cette station est la moins chère, quand il y en a vraiment un. */
function ChaqueJour({ id, cp, carburant, prix, devise, nom }: { nom: string; id: string; cp: string; carburant: Carburant; prix: number; devise: string }) {
  const [lu, setLu] = useState<Mois | "panne" | null>(null);
  const [tout, setTout] = useState(false);
  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  useEffect(() => {
    const arret = new AbortController();
    setLu(null);
    fetch(`/api/semaine?${new URLSearchParams({ dep: departement(cp), carburant, jour: aujourdhui })}`, { signal: arret.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((m: Mois) => setLu(m))
      .catch(() => !arret.signal.aborted && setLu("panne"));
    return () => arret.abort();
  }, [id, cp, carburant, aujourdhui]);
  if (lu === null) return <p role="status" className="text-gris">{t("Recherche des prix de chaque jour…")}</p>;
  if (lu === "panne") return <p role="alert" className="text-perte">{t("L'historique ne répond pas. Réessayez dans une minute.")}</p>;
  const cle = id.replace(/^0+/, "");
  const passes = lu.prix?.[cle] ?? [];
  const lignes = [{ date: aujourdhui, prix: prix as number | null }, ...passes.map((p, i) => ({ date: lu.dates[i], prix: p })).filter((l) => l.date < aujourdhui).reverse()];
  const hier = new Date(Date.parse(`${aujourdhui}T12:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const nomJour = (d: string) =>
    d === aujourdhui ? t("Aujourd'hui") : d === hier ? t("Hier") : new Date(`${d}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "short" });
  const meilleur = lu.stations[cle] ?? null;
  return (
    <>
      {lignes.length > 1 && (
        <div className="rounded-lg bg-brume p-3">
          <h4 className="font-semibold">{t("Prix de chaque jour")}</h4>
          <ul>
            {(tout ? lignes : lignes.slice(0, 7)).map((l, i) => {
              // Comparé au dernier prix connu avant ce jour.
              const avant = lignes.slice(i + 1).find((x) => x.prix !== null)?.prix;
              const ecart = l.prix !== null && avant ? Math.round((l.prix - avant) * 1000) / 10 : 0;
              return (
                <li key={l.date} className="flex items-baseline justify-between gap-3 border-t border-trait py-1.5">
                  <span>{nomJour(l.date)}</span>
                  <span className="flex items-baseline gap-3 tabular-nums">
                    {ecart !== 0 && (
                      <span className={`text-sm ${ecart > 0 ? "text-perte" : "text-gain"}`}>
                        {t("{n} centimes", { n: new Intl.NumberFormat(locale(), { maximumFractionDigits: 1, signDisplay: "always" }).format(ecart) })}
                      </span>
                    )}
                    {l.prix === null ? <span className="text-gris">{t("pas de prix")}</span> : <span className="font-semibold">{prixLitre(l.prix)} {symbole(devise)}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-x-5">
          {lignes.length > 7 && (
            <button type="button" className="min-h-11 font-semibold text-route underline underline-offset-4" aria-expanded={tout} onClick={() => setTout(!tout)}>
              {tout ? t("Voir 7 jours") : t("Voir tout le mois")}
            </button>
          )}
            <Partager texte={() => [`${t("Prix de chaque jour")} : ${nom}`, ...(tout ? lignes : lignes.slice(0, 7)).map((l) => `${nomJour(l.date)} : ${l.prix === null ? t("pas de prix") : `${prixLitre(l.prix)} ${symbole(devise)}`}`)]} />
          </div>
        </div>
      )}
      {meilleur === null || meilleur.jour === null ? (
        <p>{t("Aucun jour n'est nettement moins cher dans cette station.")}</p>
      ) : (
        <p className="font-semibold text-gain">
          {t("Depuis 4 semaines, le meilleur jour est : {jour} (environ {n} centimes de moins par litre).", {
            jour: new Date(Date.UTC(2024, 0, 1 + meilleur.jour, 12)).toLocaleDateString(locale(), { weekday: "long", timeZone: "UTC" }),
            n: new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(meilleur.ecart),
          })}
        </p>
      )}
    </>
  );
}

/** Courbe des prix : un point par semaine, puis aujourd'hui. */
function Courbe({ points, devise }: { points: PointPrix[]; devise: string }) {
  const prix = points.map((p) => p.prix);
  const min = Math.min(...prix);
  const max = Math.max(...prix);
  const t0 = Date.parse(points[0].date);
  const t1 = Date.parse(points[points.length - 1].date);
  const xy = points.map((p) => [12 + (276 * (Date.parse(p.date) - t0)) / (t1 - t0 || 1), max === min ? 35 : 58 - (46 * (p.prix - min)) / (max - min)] as const);
  const ecart = Math.round((prix[prix.length - 1] - prix[0]) * 1000) / 10;
  const centimes = new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(Math.abs(ecart));
  return (
    <div className="rounded-lg bg-brume p-3">
      <p className={`font-semibold ${ecart > 0.05 ? "text-perte" : ecart < -0.05 ? "text-gain" : ""}`}>
        {ecart > 0.05
          ? t("+{n} centimes par litre depuis le {date}", { n: centimes, date: jour(points[0].date) })
          : ecart < -0.05
            ? t("-{n} centimes par litre depuis le {date}", { n: centimes, date: jour(points[0].date) })
            : t("Même prix que le {date}", { date: jour(points[0].date) })}
      </p>
      <svg viewBox="0 0 300 70" aria-hidden="true" className="mt-2 w-full text-route" dir="ltr">
        <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {xy.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4.5" fill="currentColor" />
        ))}
      </svg>
      <ol dir="ltr" className="courbe-dates flex justify-between gap-1 text-center text-sm tabular-nums">
        {points.map((p) => (
          <li key={p.date}>
            <span className="block font-semibold">{prixLitre(p.prix)}</span>
            <span className="block text-gris">{jour(p.date)}</span>
          </li>
        ))}
      </ol>
      <p className="mt-1 text-sm text-gris">{t("Prix en {devise} par litre, relevés chaque semaine.", { devise: symbole(devise) })}</p>
    </div>
  );
}

/** Prix de chaque jour, et le reste derrière « Plus d'options » : noter un plein, partager, signaler, services (`children`). */
export default function ActionsStation({ station, carburant, prix, maj, plus: demande, basculerPlus, noterPlein, children }: { maj: string | null; plus?: boolean; basculerPlus?: () => void; noterPlein?: () => void; children?: ReactNode; station: Pick<Station, "id" | "enseigne" | "adresse" | "cp" | "ville" | "lat" | "lng">; carburant: Carburant; prix: number }) {
  const [histo, setHisto] = useState<"ferme" | "attente" | "panne" | { cle: string; points: PointPrix[] }>("ferme");
  const [signaler, setSignaler] = useState(false);
  const [seul, setSeul] = useState(false); // dans les favoris, rien d'autre ne dépend du bouton
  const plus = demande ?? seul;
  const pays = paysDeId(station.id);
  const devise = deviseDe(pays);
  const nom = nomEtVille(station);
  const energie = nomCarburant(carburant, pays);
  const cle = `${station.id}|${carburant}`;
  const style = "min-h-11 font-semibold text-route underline underline-offset-4";

  async function voirHistorique() {
    if (histo !== "ferme" && (typeof histo !== "object" || histo.cle === cle)) return setHisto("ferme");
    setHisto("attente");
    try {
      const { points } = await lireReponse<{ points: PointPrix[] }>(`/api/historique?${new URLSearchParams({ id: station.id, carburant })}`);
      setHisto({ cle, points: [...points, { date: new Date().toLocaleDateString("sv-SE"), prix }] });
    } catch {
      setHisto("panne");
    }
  }

  const courriel = `mailto:${config.email}?subject=${encodeURIComponent(`${config.nom} : ${station.id}`)}&body=${encodeURIComponent(
    `${t("Ce qui ne va pas (prix faux, station fermée, pompe en panne…) :")}\n\n\n${nom}, ${station.cp}\n${energie} : ${prixLitre(prix)} ${symbole(devise)}\n${station.id}, ${new Date().toLocaleString(locale())}`,
  )}`;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-5">
        {pays === "FR" && (
          <button type="button" className={style} aria-expanded={histo !== "ferme"} onClick={voirHistorique}>
            {t("Prix sur 30 jours")}
          </button>
        )}
        <BoutonPlus nom={t("Plus d'options")} ouvert={plus} basculer={basculerPlus ?? (() => setSeul(!seul))} style="text-route" />
      </div>
      <div hidden={!plus} className="space-y-2 border-t border-trait pt-2">
        {children && <div>{children}</div>}
        <div className="flex flex-wrap items-center gap-x-5">
          {noterPlein && (
            <button type="button" onClick={noterPlein} className={style}>
              {t("Noter un plein ici")}
            </button>
          )}
          <button
            type="button"
            className={style}
            onClick={() => partager(messageStation(station, carburant, prix, maj))}
          >
            {t("Partager")}
          </button>
          {signalementsActifs ? (
            <button type="button" className={style} aria-expanded={signaler} onClick={() => setSignaler(!signaler)}>
              {t("Signaler")}
            </button>
          ) : (
            <a className={`flex items-center ${style}`} href={courriel}>
              {t("Signaler")}
            </a>
          )}
        </div>
        {signaler && <PanneauSignaler affiche={prix} id={station.id} carburant={carburant} pays={pays} devise={devise} courriel={courriel} />}
      </div>
      {histo === "attente" && <p role="status">{t("Recherche des prix…")}</p>}
      {histo === "panne" && <p role="alert" className="text-perte">{t("L'historique ne répond pas. Réessayez dans une minute.")}</p>}
      {typeof histo === "object" && histo.cle === cle && (histo.points.length > 1 ? <Courbe points={histo.points} devise={devise} /> : <p>{t("Pas d'historique pour cette station.")}</p>)}
      {typeof histo === "object" && histo.cle === cle && <ChaqueJour nom={`${energie}, ${nom}`} id={station.id} cp={station.cp} carburant={carburant} prix={prix} devise={devise} />}
    </div>
  );
}
