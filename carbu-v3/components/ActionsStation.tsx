import { useEffect, useState } from "react";
import { nomCarburant } from "@/components/ChoixCarburant";
import { PanneauSignaler } from "@/components/Signaler";
import config from "@/data/config.json";
import { joliNom, prixLitre, symbole } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { lireReponse } from "@/lib/lieux";
import { departement, deviseDe, paysDeId } from "@/lib/pays";
import { partager } from "@/lib/partage";
import { signalementsActifs } from "@/lib/signalements";
import type { Carburant, MeilleurJour, PointPrix, Station } from "@/lib/types";

const jour = (date: string) => new Date(`${date}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });

/** Jour de la semaine où cette station est la moins chère, quand il y en a vraiment un. */
function JourMoinsCher({ id, cp, carburant }: { id: string; cp: string; carburant: Carburant }) {
  const [lu, setLu] = useState<MeilleurJour | "aucun" | "panne" | null>(null);
  useEffect(() => {
    const arret = new AbortController();
    setLu(null);
    fetch(`/api/semaine?${new URLSearchParams({ dep: departement(cp), carburant })}`, { signal: arret.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then(({ stations }: { stations: Record<string, MeilleurJour> }) => setLu(stations[id.replace(/^0+/, "")] ?? "aucun"))
      .catch(() => !arret.signal.aborted && setLu("panne"));
    return () => arret.abort();
  }, [id, cp, carburant]);
  if (lu === "panne") return null;
  if (lu === null) return <p className="text-gris">{t("Recherche du meilleur jour…")}</p>;
  if (lu === "aucun" || lu.jour === null) return <p>{t("Aucun jour n'est nettement moins cher dans cette station.")}</p>;
  const nom = new Date(Date.UTC(2024, 0, 1 + lu.jour, 12)).toLocaleDateString(locale(), { weekday: "long", timeZone: "UTC" });
  return (
    <p className="font-semibold text-gain">
      {t("Depuis 4 semaines, le meilleur jour est : {jour} (environ {n} centimes de moins par litre).", { jour: nom, n: new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(lu.ecart) })}
    </p>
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
      <ol dir="ltr" className="flex justify-between gap-1 text-center text-sm tabular-nums">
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

/** Partager, voir l'évolution du prix, signaler. */
export default function ActionsStation({ station, carburant, prix }: { station: Pick<Station, "id" | "enseigne" | "adresse" | "cp" | "ville" | "lat" | "lng">; carburant: Carburant; prix: number }) {
  const [histo, setHisto] = useState<"ferme" | "attente" | "panne" | { cle: string; points: PointPrix[] }>("ferme");
  const [signaler, setSignaler] = useState(false);
  const pays = paysDeId(station.id);
  const devise = deviseDe(pays);
  const nom = [station.enseigne || joliNom(station.adresse), joliNom(station.ville)].filter(Boolean).join(", ");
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
      <div className="flex flex-wrap items-center gap-x-5 border-t border-trait pt-1">
        <button
          type="button"
          className={style}
          onClick={() =>
            partager(
              t("{carburant} à {prix} le litre : {station}.", { carburant: energie, prix: `${prixLitre(prix)} ${symbole(devise)}`, station: nom }) +
                ` https://www.google.com/maps/search/?api=1&query=${station.lat},${station.lng}\n` +
                t("Trouvé avec {app} : {adresse}", { app: config.nom, adresse: location.origin }),
            )
          }
        >
          {t("Partager")}
        </button>
        {pays === "FR" && (
          <button type="button" className={style} aria-expanded={histo !== "ferme"} onClick={voirHistorique}>
            {t("Prix sur 30 jours")}
          </button>
        )}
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
      {signaler && <PanneauSignaler id={station.id} carburant={carburant} pays={pays} devise={devise} courriel={courriel} />}
      {histo === "attente" && <p role="status">{t("Recherche des prix…")}</p>}
      {histo === "panne" && <p role="alert" className="text-perte">{t("L'historique ne répond pas. Réessayez dans une minute.")}</p>}
      {typeof histo === "object" && histo.cle === cle && (histo.points.length > 1 ? <Courbe points={histo.points} devise={devise} /> : <p>{t("Pas d'historique pour cette station.")}</p>)}
      {typeof histo === "object" && histo.cle === cle && histo.points.length > 1 && <JourMoinsCher id={station.id} cp={station.cp} carburant={carburant} />}
    </div>
  );
}
