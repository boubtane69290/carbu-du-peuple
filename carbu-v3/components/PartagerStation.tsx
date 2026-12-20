"use client";

import { nomCarburant } from "@/components/ChoixCarburant";
import config from "@/data/config.json";
import { joliNom, prixLitre, quandPrix, symbole } from "@/lib/format";
import { t } from "@/lib/langue";
import { deviseDe, paysDeId } from "@/lib/pays";
import { partager } from "@/lib/partage";
import type { Carburant, Station } from "@/lib/types";

type Lieu = Pick<Station, "id" | "enseigne" | "adresse" | "ville" | "lat" | "lng">;

export const nomEtVille = (s: Lieu) => [s.enseigne || joliNom(s.adresse), joliNom(s.ville)].filter(Boolean).join(", ");

/** Prix, nom, itinéraire et lien de l'application, prêts à envoyer. */
export function messageStation(s: Lieu, carburant: Carburant, prix: number, maj?: string | null): string {
  const pays = paysDeId(s.id);
  return (
    t("{carburant} à {prix} le litre : {station}.", { carburant: nomCarburant(carburant, pays), prix: `${prixLitre(prix)} ${symbole(deviseDe(pays))}`, station: nomEtVille(s) }) +
    (maj ? ` ${t("Prix mis à jour {quand}", { quand: quandPrix(maj) })}.` : "") +
    ` https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}\n` +
    t("Trouvé avec {app} : {adresse}", { app: config.nom, adresse: location.origin })
  );
}

/** Envoie la moins chère à la pompe parmi les stations affichées. */
export function PartagerMoinsChere({ stations, carburant }: { stations: (Lieu & { prix: number; maj: string | null })[]; carburant: Carburant }) {
  if (stations.length === 0) return null;
  // Près d'une frontière, deux monnaies ne se comparent pas.
  const devise = deviseDe(paysDeId(stations[0].id));
  const s = stations.filter((x) => deviseDe(paysDeId(x.id)) === devise).reduce((a, b) => (b.prix < a.prix ? b : a));
  return (
    <button type="button" onClick={() => partager(`${t("La station la moins chère")}\n${messageStation(s, carburant, s.prix, s.maj)}`)} className="min-h-12 w-full rounded-lg border-2 border-route bg-white px-3 py-2 font-semibold text-route">
      {t("Partager la moins chère")}
      <span className="block text-sm font-normal text-gris">{nomEtVille(s)}, {prixLitre(s.prix)} {symbole(devise)}</span>
    </button>
  );
}
