import { useEffect, useState } from "react";
import { nomPays } from "@/components/ChoixPays";
import { COEF_ROUTE, type Vehicule } from "@/lib/economie";
import { enEuros, prixLitre } from "@/lib/format";
import { t } from "@/lib/langue";
import type { Carburant, StationResultat, Voisin } from "@/lib/types";

const GAIN_MIN = 2; // euros : en dessous, le voyage n'en vaut pas la peine

/** Gain sur un plein, une fois payé l'aller-retour en plus, par rapport à la station la moins chère d'ici. */
export function gainVoisin(v: Pick<Voisin, "prix" | "distanceKm">, ici: Pick<StationResultat, "prix" | "distanceKm">, { reservoir, conso }: Vehicule): number {
  const detour = Math.max(0, v.distanceKm - ici.distanceKm) * 2 * COEF_ROUTE;
  return (ici.prix - v.prix) * reservoir - (detour * conso * v.prix) / 100;
}

/** Bandeau affiché près d'une frontière quand le plein est vraiment moins cher de l'autre côté. */
export default function Frontiere({ centre, pays, carburant, ici, vehicule, voir }: { centre: { lat: number; lng: number }; pays: string; carburant: Carburant; ici: StationResultat; vehicule: Vehicule; voir: (v: Voisin) => void }) {
  const [lu, setLu] = useState<{ cle: string; voisins: Voisin[] } | null>(null);
  const cle = new URLSearchParams({ lat: String(centre.lat), lng: String(centre.lng), pays, carburant }).toString();
  useEffect(() => {
    const arret = new AbortController();
    fetch(`/api/frontiere?${cle}`, { signal: arret.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: { voisins: Voisin[] }) => setLu({ cle, voisins: d.voisins }))
      .catch(() => {}); // un bandeau absent ne gêne personne
    return () => arret.abort();
  }, [cle]);
  const mieux = (lu?.cle === cle ? lu.voisins : [])
    .map((v) => ({ v, gain: gainVoisin(v, ici, vehicule) }))
    .filter((x) => x.gain >= GAIN_MIN)
    .sort((a, b) => b.gain - a.gain)[0];
  if (!mieux) return null;
  const { v, gain } = mieux;
  return (
    <section aria-label={t("De l'autre côté de la frontière")} className="rounded-lg bg-asphalte p-4 text-white">
      <p className="text-xl leading-snug font-extrabold">
        {t("{pays}, à {n} km : environ {montant} de moins sur un plein", { pays: nomPays(v.pays), n: v.distanceKm, montant: enEuros(gain) })}
      </p>
      <p className="mt-1">
        {v.type === "station"
          ? t("{prix} le litre à {ville}. L'aller-retour est déjà déduit.", { prix: `${prixLitre(v.prix)} €`, ville: v.nom })
          : v.type === "maximum"
            ? t("{prix} le litre au maximum, prix fixé par l'État. L'aller-retour est déjà déduit.", { prix: `${prixLitre(v.prix)} €` })
            : t("{prix} le litre en moyenne dans le pays. L'aller-retour est déjà déduit.", { prix: `${prixLitre(v.prix)} €` })}
      </p>
      <button type="button" onClick={() => voir(v)} className="mt-3 h-12 w-full rounded-lg bg-signal font-semibold text-asphalte">
        {t("Voir les stations à {ville}", { ville: v.nom })}
      </button>
    </section>
  );
}
