import type { Plein } from "@/components/Carnet";
import config from "@/data/config.json";
import { bilan } from "@/lib/economies";
import { enDecimal, enEuros, prixLitre, symbole } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { deKm, tk } from "@/lib/unites";
import { partager } from "@/lib/partage";

const jour = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "short" });

/** Ce que la personne a vraiment gagné cette année, avec le calcul de chaque plein. */
export default function Economies({ pleins, devise }: { pleins: Plein[]; devise: string }) {
  const { total, calculs } = bilan(pleins, String(new Date().getFullYear()), devise);
  const s = symbole(devise);
  if (calculs.length === 0) {
    return (
      <section className="rounded-lg bg-white p-4">
        <h2 className="text-lg font-extrabold">{t("Combien avez-vous économisé ?")}</h2>
        <p className="mt-1">{t("Dans la liste des stations, touchez « Noter un plein ici ». L'application compare alors votre prix au prix moyen autour de vous.")}</p>
      </section>
    );
  }
  return (
    <section className="rounded-lg bg-white p-4">
      <p className="text-lg font-semibold">{total >= 0 ? t("Vous avez économisé cette année") : t("Cette année, vous avez payé en plus")}</p>
      <p className={`text-5xl leading-tight font-extrabold tabular-nums ${total >= 0 ? "text-gain" : "text-perte"}`}>{enEuros(Math.abs(total), devise)}</p>
      <p className="text-gris">{calculs.length === 1 ? t("Estimation sur 1 plein, détour déduit.") : t("Estimation sur {n} pleins, détours déduits.", { n: calculs.length })}</p>
      <details className="mt-1">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-route underline underline-offset-4">{t("Voir le calcul")}</summary>
        <p>{t("Pour chaque plein : (prix moyen des stations proches - votre prix) x litres - carburant brûlé pour le détour.")}</p>
        <ul className="mt-2 divide-y divide-trait">
          {calculs.slice(0, 20).map(({ plein: p, gain, detour, net }) => (
            <li key={p.id} className="py-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold">{jour(p.date)}{p.lieu && `, ${p.lieu}`}</span>
                <span className={`font-extrabold whitespace-nowrap tabular-nums ${net >= 0 ? "text-gain" : "text-perte"}`}>{enEuros(net, devise)}</span>
              </div>
              <p dir="ltr" className="w-fit text-[0.95rem] text-gris tabular-nums">
                ({prixLitre(p.ref!.moyenne)} - {prixLitre(p.prix)}) x {enDecimal(p.litres)} L = {enEuros(gain, devise)}
              </p>
              {detour >= 0.005 && <p className="text-[0.95rem] text-gris">{tk("Détour de {n} km : -{montant}", { n: enDecimal(deKm(p.ref!.detourKm)), montant: enEuros(detour, devise) })}</p>}
              <p className="text-sm text-gris">{t("Moyenne de {n} stations, en {devise} par litre.", { n: p.ref!.stations, devise: s })}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-gris">{t("Seuls les pleins notés depuis une station sont comptés. C'est une estimation : la distance est calculée à vol d'oiseau, plus 30 %.")}</p>
      </details>
      {total >= 1 && (
        <button
          type="button"
          onClick={() => partager(`${t("J'ai économisé {montant} de carburant cette année avec {app}.", { montant: enEuros(total, devise), app: config.nom })} ${location.origin}`)}
          className="mt-2 h-12 w-full rounded-lg bg-route font-semibold text-white"
        >
          {t("Partager")}
        </button>
      )}
    </section>
  );
}
