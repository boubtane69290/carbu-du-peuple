import { Itineraire, NomStation } from "@/components/CarteStation";
import { nomCarburant } from "@/components/ChoixCarburant";
import { niveauPenurie } from "@/components/Penurie";
import { enDecimal, enKm, ilYA } from "@/lib/format";
import { t } from "@/lib/langue";
import type { Carburant, Penurie, StationRupture } from "@/lib/types";

/** Ruptures déclarées à l'État par les stations proches, et situation du département. */
export default function Ruptures({ stations, penurie, carburant }: { stations: StationRupture[]; penurie: Penurie | null; carburant: Carburant }) {
  const n = penurie && penurie.enRupture >= 2 ? niveauPenurie(penurie.part) : 0;
  if (stations.length === 0 && n === 0) return null;
  const nom = nomCarburant(carburant);
  return (
    <details className={`rounded-lg border-s-8 bg-white px-4 py-1 ${n === 2 || stations.length > 0 ? "border-s-perte" : "border-s-signal"}`}>
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-1 font-semibold">
        <span>
          {stations.length === 1 ? t("1 station proche n'a plus de {carburant}", { carburant: nom }) : stations.length > 1 ? t("{n} stations proches n'ont plus de {carburant}", { n: stations.length, carburant: nom }) : n === 2 ? t("{carburant} : pénurie dans le département", { carburant: nom }) : t("{carburant} : quelques stations en manquent", { carburant: nom })}
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      {penurie && penurie.enRupture > 0 && (
        <p className="pb-2">{t("Département {n} : {part} % des stations en manquent ({rupture} sur {total}).", { n: penurie.departement, part: enDecimal(penurie.part), rupture: penurie.enRupture, total: penurie.total })}</p>
      )}
      <p className="pb-2 text-sm text-gris">{t("Déclaré par les stations, à vérifier sur place.")}</p>
      <ul>
        {stations.map((s) => (
          <li key={s.id} className="space-y-2 border-t border-trait py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <NomStation station={s} />
                {s.depuis && <p className="text-sm text-perte">{t("En rupture, déclaré {quand}", { quand: ilYA(s.depuis) })}</p>}
              </div>
              <p className="text-lg font-semibold whitespace-nowrap">{enKm(s.distanceKm)}</p>
            </div>
            <Itineraire lat={s.lat} lng={s.lng} />
          </li>
        ))}
      </ul>
    </details>
  );
}
