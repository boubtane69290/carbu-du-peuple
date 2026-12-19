import { useState } from "react";
import { co2 } from "@/lib/calculs";
import { coutReel, type Vehicule } from "@/lib/economie";
import { enDecimal, enDuree, enEuros } from "@/lib/format";
import { t } from "@/lib/langue";
import { lireReponse } from "@/lib/lieux";
import { deviseDe, paysDeId } from "@/lib/pays";
import { deKm, tk } from "@/lib/unites";
import type { StationTrajet } from "@/lib/types";

interface Point { lat: number; lng: number }

/** Le même trajet sans autoroute, à la demande : temps, distance, carburant. Les péages s'ajoutent à la main. */
export function SansAutoroute({ de, vers, km, min, poidsLourd, conso, carburant, prix, devise }: { de: Point; vers: Point; km: number; min: number; poidsLourd: boolean; conso: number; carburant: string; prix?: number; devise: string }) {
  const [r, setR] = useState<{ distanceKm: number; dureeMin: number } | "attente" | string | null>(null);
  async function comparer() {
    setR("attente");
    try {
      setR(await lireReponse(`/api/sans-autoroute?de=${de.lat},${de.lng}&vers=${vers.lat},${vers.lng}${poidsLourd ? "&pl=1" : ""}`));
    } catch (e) {
      setR(e instanceof Error ? e.message : "");
    }
  }
  const litres = (n: number) => (n * conso) / 100;
  const ligne = (nom: string, d: number, m: number) => {
    const kg = co2(litres(d), carburant);
    return (
      <p>
        <strong className="block font-semibold">{nom}</strong>
        {tk("{n} km", { n: Math.round(deKm(d)) })}, {enDuree(Math.round(m))}
        {prix ? `, ${t("{prix} de carburant", { prix: enEuros(litres(d) * prix, devise) })}` : ""}
        {kg ? `, ${t("{n} kg de CO₂", { n: enDecimal(kg) })}` : ""}
      </p>
    );
  };
  return (
    <div className="rounded-lg bg-white p-4">
      {r !== null && typeof r === "object" ? (
        <div className="space-y-3" role="status">
          {ligne(t("Le plus rapide"), km, min)}
          {ligne(t("Sans autoroute"), r.distanceKm, r.dureeMin)}
          <p className="text-sm text-gris">{t("Les péages ne sont pas comptés : ajoutez-les au plus rapide.")}</p>
        </div>
      ) : (
        <>
          <button type="button" disabled={r === "attente"} onClick={comparer} className="h-12 w-full rounded-lg border-2 border-route bg-white font-semibold text-route disabled:opacity-50">{r === "attente" ? t("Un instant…") : t("Comparer sans autoroute")}</button>
          {r && r !== "attente" && <p role="alert" className="mt-2 text-perte">{r}</p>}
        </>
      )}
    </div>
  );
}

/** Sur l'autoroute ou en sortant : la différence sur un plein, détour compris. */
export function Sortie({ stations, vehicule }: { stations: StationTrajet[]; vehicule: Vehicule }) {
  const mieux = (dessus: boolean) => stations.filter((s) => s.autoroute === dessus).sort((a, b) => coutReel(a, vehicule) - coutReel(b, vehicule))[0];
  const [dessus, dehors] = [mieux(true), mieux(false)];
  if (!dessus || !dehors || deviseDe(paysDeId(dessus.id)) !== deviseDe(paysDeId(dehors.id))) return null;
  const gain = coutReel(dessus, vehicule) - coutReel(dehors, vehicule);
  if (gain < 1) return null;
  return <p className="rounded-lg bg-white p-4 font-semibold text-gain">{t("Sortir de l'autoroute pour le plein vous fait gagner {montant}, détour compris.", { montant: enEuros(gain, deviseDe(paysDeId(dehors.id))) })}</p>;
}
