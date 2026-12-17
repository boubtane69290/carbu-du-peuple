import { useEffect, useState } from "react";
import { nomCarburant } from "@/components/ChoixCarburant";
import { enDecimal } from "@/lib/format";
import { t } from "@/lib/langue";
import type { Carburant, Penurie as Part } from "@/lib/types";

interface Etat extends Omit<Part, "departement"> {
  departements: Part[];
}

/** Ruptures déclarées à l'État : part des stations en France et départements les plus touchés. */
export default function Penurie({ carburant }: { carburant: Carburant }) {
  const [lu, setLu] = useState<{ carburant: Carburant; e: Etat } | null>(null);
  useEffect(() => {
    const arret = new AbortController();
    fetch(`/api/penurie?carburant=${carburant}`, { signal: arret.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((e: Etat) => setLu({ carburant, e }))
      .catch(() => {});
    return () => arret.abort();
  }, [carburant]);
  if (lu?.carburant !== carburant) return null;
  const { e } = lu;
  const nom = nomCarburant(carburant);
  const tendu = e.part >= 5;
  return (
    <section aria-label={t("Pénurie de carburant")} className={`mt-3 rounded-xl border-s-8 bg-white p-4 ${tendu ? "border-s-perte" : "border-s-gain"}`}>
      <h2 className="text-lg font-extrabold">{tendu ? t("Pénurie de {carburant} en cours", { carburant: nom }) : t("Pas de pénurie de {carburant} en ce moment", { carburant: nom })}</h2>
      <p>{t("{part} % des stations françaises en manquent.", { part: enDecimal(e.part) })}</p>
      {e.departements.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-route underline underline-offset-4">{t("Départements les plus touchés")}</summary>
          <ul>
            {e.departements.map((d) => (
              <li key={d.departement} className="flex justify-between gap-3 border-t border-trait py-1.5">
                <span>{t("Département {n}", { n: d.departement })}</span>
                <span className="tabular-nums">{t("{part} %, {n} stations sur {total}", { part: enDecimal(d.part), n: d.enRupture, total: d.total })}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
