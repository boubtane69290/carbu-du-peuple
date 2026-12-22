import { useState } from "react";
import ActionsStation from "@/components/ActionsStation";
import OuvertureStation from "@/components/Ouverture";
import { AvisStation, PrixSignale } from "@/components/Signaler";
import { t } from "@/lib/langue";
import { deKm, tk } from "@/lib/unites";
import { economieNette, minutesDetour, vautLeDetour, type Vehicule } from "@/lib/economie";
import { enDuree, enEuros, enKm, joliNom, prixTotem, quandPrix, symbole } from "@/lib/format";
import { nomPays } from "@/components/ChoixPays";
import { deviseDe, paysDeId } from "@/lib/pays";
import { CARTES, SERVICES } from "@/lib/services";
import type { Carburant, StationResultat } from "@/lib/types";

/** L'Autriche et l'Allemagne ne permettent pas de relire une station précise plus tard. */
const FAVORISABLES = ["FR", "ES", "IT", "CA", "MX", "GB", "PT", "HR", "SI", "IS", "AU"];

/** Quand la station a donné ce prix, avec le jour et l'heure. */
export const DatePrix = ({ maj }: { maj: string | null }) => <p className="mt-1.5 leading-snug">{maj ? t("Prix mis à jour {quand}", { quand: quandPrix(maj) }) : t("Prix officiel en vigueur")}</p>;

export function Totem({ prix, grand = false, devise = "EUR" }: { prix: number; grand?: boolean; devise?: string }) {
  const [debut, millieme] = prixTotem(prix);
  return (
    <p dir="ltr" className={`w-fit leading-none font-extrabold tabular-nums ${grand ? "text-5xl" : "text-[2.6rem]"}`}>
      <span className="sr-only">{t("{prix} le litre", { prix: `${debut}${millieme} ${symbole(devise)}` })}</span>
      <span aria-hidden="true">
        {debut}
        <sup className="relative -top-[0.1em] ms-px align-top text-[0.5em] leading-none">{millieme}</sup>
        <span className="ms-1 text-base font-semibold">{symbole(devise)}/L</span>
      </span>
    </p>
  );
}

export function Etoile({ active, basculer }: { active: boolean; basculer: () => void }) {
  return (
    <button
      type="button"
      onClick={basculer}
      aria-pressed={active}
      aria-label={active ? t("Retirer des favoris") : t("Ajouter aux favoris")}
      className="-mt-2 -me-2 grid size-11 shrink-0 place-items-center"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-7 stroke-asphalte ${active ? "fill-signal" : "fill-white"}`} strokeWidth="1.6" strokeLinejoin="round">
        <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />
      </svg>
    </button>
  );
}

/** L'enseigne en titre quand on la connaît, sinon l'adresse. */
export function NomStation({ station }: { station: Pick<StationResultat, "enseigne" | "adresse" | "cp" | "ville"> }) {
  const adresse = joliNom(station.adresse);
  return (
    <>
      <h3 className="text-xl leading-snug font-semibold">{station.enseigne || adresse || t("Station-service")}</h3>
      {station.enseigne && adresse && <p><bdi>{adresse}</bdi></p>}
      <p>
        <bdi>{station.cp} {joliNom(station.ville)}</bdi>
      </p>
    </>
  );
}

/** `vers` : destination finale, pour que Google Maps passe par la station puis continue. */
export function Itineraire({ lat, lng, vers }: { lat: number; lng: number; vers?: { lat: number; lng: number } }) {
  const google = vers
    ? `destination=${vers.lat},${vers.lng}&waypoints=${lat},${lng}`
    : `destination=${lat},${lng}`;
  const style =
    "flex h-12 flex-1 items-center justify-center rounded-lg bg-route font-semibold text-white active:bg-route-fonce";
  return (
    <div className="flex gap-2">
      <a className={style} target="_blank" rel="noopener noreferrer" href={`https://www.waze.com/ul?ll=${lat},${lng}&navigate=yes`}>
        Waze
      </a>
      <a className={style} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&${google}`}>
        Google Maps
      </a>
    </div>
  );
}

function Gain({ net, detourKm, coutDetour, prix, devise, vehicule, face, complet }: { complet: boolean; net: number | null; detourKm: number; coutDetour: number; prix: number; devise: string; vehicule: Vehicule; face?: string }) {
  const temps = minutesDetour(detourKm);
  const detail =
    detourKm >= 0.1
      ? `${t("Détour de {km} déduit ({cout})", { km: enKm(detourKm), cout: enEuros(coutDetour, devise) })}${temps >= 5 ? `, ${t("environ {duree} de route en plus", { duree: enDuree(temps) })}` : ""}`
      : t("Aucun détour");
  return (
    <p>
      {net !== null &&
        (Math.abs(net) < 0.005 ? (
          <strong className="font-semibold">{t("Ni gain ni perte sur un plein")}</strong>
        ) : (
          <strong className={`text-lg font-extrabold ${net > 0 ? "text-gain" : "text-perte"}`}>
            {t(net > 0 ? "Vous gagnez {montant}" : "Vous perdez {montant}", { montant: enEuros(Math.abs(net), devise) })}
          </strong>
        ))}
      {net !== null && face && <span className="block">{face}</span>}
      {net !== null && detourKm >= 1 && !vautLeDetour(net, detourKm, prix, vehicule) && <span className="block font-semibold">{t("Ça ne vaut pas le détour")}</span>}
      {(complet || net === null) && <span className="block text-[0.95rem] text-gris">{detail}</span>}
    </p>
  );
}

function Economie({ station, reference, vehicule, complet }: { complet: boolean; station: StationResultat; reference: StationResultat; vehicule: Vehicule }) {
  if (station.id === reference.id) {
    return complet && <p className="text-gris">{t("La plus proche de vous. Les économies sont calculées par rapport à elle.")}</p>;
  }
  return <Gain complet={complet} {...economieNette(station, reference, vehicule)} prix={station.prix} devise={deviseDe(paysDeId(station.id))} vehicule={vehicule} />;
}

/** Sur un trajet, on quitte la route puis on y revient. Le gain est calculé face au prix moyen des stations de la route. */
function EconomieTrajet({ station, moyenne, vehicule, complet }: { complet: boolean; station: StationResultat; moyenne: number | null; vehicule: Vehicule }) {
  const surLaRoute = { ...station, prix: moyenne ?? station.prix, distanceKm: 0 };
  // Moins de 100 m : la station est au bord de la route.
  const { net, detourKm, coutDetour } = economieNette(station.distanceKm < 0.1 ? { ...station, distanceKm: 0 } : station, surLaRoute, vehicule);
  return (
    <Gain complet={complet} net={moyenne === null ? null : net} detourKm={detourKm} coutDetour={coutDetour} prix={station.prix} devise={deviseDe(paysDeId(station.id))} vehicule={vehicule} face={t("par rapport au prix moyen sur la route")} />
  );
}

export default function CarteStation({
  station,
  carburant,
  reference = null,
  vehicule,
  meilleure = false,
  plusProche = false,
  moinsChere = false,
  trajet,
  favori,
  basculerFavori,
  noterPlein,
  poidsLourd = false,
}: {
  station: StationResultat;
  carburant: Carburant;
  /** Station la plus proche : le gain est calculé par rapport à elle. */
  reference?: StationResultat | null;
  vehicule?: Vehicule;
  meilleure?: boolean; // la plus avantageuse, trajet compris
  plusProche?: boolean;
  moinsChere?: boolean; // à la pompe, sans compter le trajet
  /** En mode trajet : km parcourus avant la station, et destination finale. */
  trajet?: { km: number; vers: { lat: number; lng: number }; moyenne: number | null };
  favori: boolean;
  basculerFavori: () => void;
  noterPlein: () => void;
  poidsLourd?: boolean;
}) {
  const [plus, setPlus] = useState(false);
  const pays = paysDeId(station.id);
  const details = [
    station.poidsLourds && t("Piste poids lourds"),
  ].filter(Boolean).join(", ");
  // Ce qu'il faut savoir avant d'y aller reste visible.
  const alerte = [
    pays !== "FR" && nomPays(pays),
    station.autoroute && (trajet ? t("Sur autoroute, vérifiez le sens") : t("Sur autoroute")),
    poidsLourd && pays !== "FR" && t("Accès poids lourd à vérifier"),
  ].filter(Boolean).join(", ");
  return (
    <article className={`overflow-hidden bg-white ${meilleure ? "rounded-xl border-2 border-route" : "rounded-lg border border-trait"}`}>
      {meilleure && (
        <p className="bg-signal px-4 py-1.5 font-semibold">{t("La plus avantageuse, trajet compris")}</p>
      )}
      <div className="space-y-3 p-4">
        {(plusProche || moinsChere) && (
          <p className="flex flex-wrap gap-2 text-[0.95rem] leading-tight font-semibold text-white">
            {plusProche && <span className="rounded-full bg-route px-3 py-1">{t("La plus proche")}</span>}
            {moinsChere && <span className="rounded-full bg-gain px-3 py-1">{t("La moins chère à la pompe")}</span>}
          </p>
        )}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Totem prix={station.prix} grand={meilleure} devise={deviseDe(pays)} />
          <div className="ms-auto flex items-start gap-1">
            {trajet ? (
              <p className="pt-0.5 text-end leading-tight">
                <span className="block text-xl font-semibold whitespace-nowrap">{tk("au km {n}", { n: Math.round(deKm(trajet.km)) })}</span>
                <span className="text-sm text-gris">
                  {station.distanceKm < 0.1 ? t("au bord de la route") : t("à {km} de la route", { km: enKm(station.distanceKm) })}
                </span>
              </p>
            ) : (
              <p className="pt-0.5 text-xl font-semibold whitespace-nowrap">{enKm(station.distanceKm)}</p>
            )}
            {FAVORISABLES.includes(pays) && <Etoile active={favori} basculer={basculerFavori} />}
          </div>
        </div>
        <DatePrix maj={station.maj} />
        <PrixSignale id={station.id} carburant={carburant} pays={pays} devise={deviseDe(pays)} affiche={station.prix} maj={station.maj} />

        <div>
          <NomStation station={station} />
          <OuvertureStation station={station} />
          {alerte && <p className="text-sm text-gris">{alerte}</p>}
        </div>
        <AvisStation id={station.id} carburant={carburant} pays={pays} sansPrix />

        {trajet && vehicule && <EconomieTrajet complet={plus} station={station} moyenne={trajet.moyenne} vehicule={vehicule} />}
        {reference && vehicule && <Economie complet={plus} station={station} reference={reference} vehicule={vehicule} />}
        <Itineraire lat={station.lat} lng={station.lng} vers={trajet?.vers} />
        <ActionsStation station={station} carburant={carburant} prix={station.prix} maj={station.maj} plus={plus} basculerPlus={() => setPlus(!plus)} noterPlein={noterPlein}>
          {details && <p className="text-sm text-gris">{details}</p>}
          {!!station.services?.length && <p className="text-sm text-gris">{t("Services :")} {station.services.map((s) => t(SERVICES[s][0])).join(", ")}</p>}
          {!!station.cartes?.length && <p className="text-sm text-gris">{t("Accepte :")} {station.cartes.map((c) => t(CARTES[c][0])).join(", ")}</p>}
        </ActionsStation>
      </div>
    </article>
  );
}
