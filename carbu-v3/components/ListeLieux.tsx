import Partager from "@/components/Partager";
import { carteMaps } from "@/lib/partage";
import { useState } from "react";
import { Itineraire } from "@/components/CarteStation";
import { AvisStation, PanneauSignaler } from "@/components/Signaler";
import { enKm } from "@/lib/format";
import { t } from "@/lib/langue";
import { deKm, tk } from "@/lib/unites";
import { deviseDe } from "@/lib/pays";
import { signalementsActifs } from "@/lib/signalements";
import type { Carburant, Lieu } from "@/lib/types";

/** Recherche prête à l'emploi dans Google Maps, quand notre carte ne répond pas. */
export function LienGoogle({ type, lat, lng }: { type: Lieu["type"]; lat: number; lng: number }) {
  const q = encodeURIComponent(type === "borne" ? "EV charging station" : "gas station");
  return (
    <a
      className="mt-3 flex h-12 items-center justify-center rounded-lg bg-route px-4 text-center font-semibold text-white"
      target="_blank"
      rel="noopener noreferrer"
      href={`https://www.google.com/maps/search/${q}/@${lat},${lng},13z`}
    >
      {type === "borne" ? t("Voir les bornes dans Google Maps") : t("Voir les stations dans Google Maps")}
    </a>
  );
}

/** Là où l'État ne publie pas les prix, les conducteurs peuvent donner celui qu'ils voient. */
function Participer({ lieu, carburant, pays }: { lieu: Lieu; carburant: Carburant; pays: string }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <AvisStation id={lieu.id} carburant={carburant} pays={pays} />
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="h-11 w-full font-semibold text-route underline underline-offset-4">
        {t("Donner le prix ou signaler")}
      </button>
      {ouvert && <PanneauSignaler id={lieu.id} carburant={carburant} pays={pays} devise={deviseDe(pays)} prixSeul />}
    </>
  );
}

/** `carburant` et `pays` : à donner pour que les conducteurs puissent participer. */
export default function ListeLieux({ lieux, source, vers, poidsLourd = false, carburant, pays }: { carburant?: Carburant; pays?: string; lieux: Lieu[]; source: string; vers?: { lat: number; lng: number }; poidsLourd?: boolean }) {
  const liste = poidsLourd ? [...lieux].sort((a, b) => Number(b.poidsLourds ?? false) - Number(a.poidsLourds ?? false)) : lieux;
  return (
    <>
      <ul className="space-y-3">
        {liste.map((l) => (
          <li key={l.id} className="space-y-3 rounded-lg border border-trait bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl leading-snug font-semibold">{l.nom || (l.type === "borne" ? t("Borne de recharge") : t("Station-service"))}</h3>
                {(l.adresse || l.ville) && <p><bdi>{[l.adresse, l.ville].filter(Boolean).join(", ")}</bdi></p>}
                <p className="text-gris">
                  {[
                    l.puissance && `${l.puissance} kW`,
                    ...(l.prises ?? []).map((p) => t(p)),
                    l.ouvert24h && t("Ouvert 24h/24"),
                    l.poidsLourds && t("Accessible aux poids lourds"),
                    poidsLourd && !l.poidsLourds && t("Accès poids lourd à vérifier"),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {l.tarif && <p className="break-words" dir="ltr">{/^free$/i.test(l.tarif) ? t("Gratuit") : l.tarif}</p>}
              </div>
              <p className="text-end leading-tight">
                <span className="block text-xl font-semibold whitespace-nowrap">{l.kmTrajet === undefined ? enKm(l.distanceKm) : tk("au km {n}", { n: Math.round(deKm(l.kmTrajet)) })}</span>
                {l.kmTrajet !== undefined && <span className="text-sm text-gris">{t("à {km} de la route", { km: enKm(l.distanceKm) })}</span>}
              </p>
            </div>
            <Itineraire lat={l.lat} lng={l.lng} vers={vers} />
            <Partager texte={() => [l.nom || (l.type === "borne" ? t("Borne de recharge") : t("Station-service")), [l.adresse, l.ville].filter(Boolean).join(", "), carteMaps(l.lat, l.lng)]} />
            {signalementsActifs && carburant && pays && l.type === "carburant" && <Participer lieu={l} carburant={carburant} pays={pays} />}
          </li>
        ))}
      </ul>
      <p className="px-1 text-sm text-gris">
        {source === "TomTom" ? (
          "© TomTom"
        ) : source === "NREL" ? (
          <a className="underline" href="https://afdc.energy.gov/stations/" target="_blank" rel="noopener noreferrer" dir="ltr">Alternative Fuels Data Center, U.S. Department of Energy</a>
        ) : (
          <>
            © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> (ODbL),{" "}
            <a className="underline" href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">{t("signaler une erreur")}</a>
          </>
        )}
        .{!(source === "NREL" && lieux[0]?.type === "borne") && <> {t("Le prix et les horaires ne sont pas connus : vérifiez avant de faire un grand détour.")}</>}
      </p>
    </>
  );
}
