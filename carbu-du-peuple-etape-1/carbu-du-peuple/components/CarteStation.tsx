import { economieNette, type Vehicule } from "@/lib/economie";
import { enEuros, enKm, ilYA, joliNom, prixTotem } from "@/lib/format";
import type { StationResultat } from "@/lib/types";

export function Totem({ prix, grand = false }: { prix: number; grand?: boolean }) {
  const [debut, millieme] = prixTotem(prix);
  return (
    <p className={`leading-none font-extrabold tabular-nums ${grand ? "text-5xl" : "text-[2.6rem]"}`}>
      <span className="sr-only">{debut + millieme} euro le litre</span>
      <span aria-hidden="true">
        {debut}
        <sup className="relative -top-[0.1em] ml-px align-top text-[0.5em] leading-none">{millieme}</sup>
        <span className="ml-1 text-base font-semibold">€/L</span>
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
      aria-label={active ? "Retirer des favoris" : "Ajouter aux favoris"}
      className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center"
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
      <h3 className="text-xl leading-snug font-semibold">{station.enseigne || adresse || "Station-service"}</h3>
      {station.enseigne && adresse && <p>{adresse}</p>}
      <p>
        {station.cp} {joliNom(station.ville)}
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

function Economie({ station, reference, vehicule }: { station: StationResultat; reference: StationResultat; vehicule: Vehicule }) {
  if (station.id === reference.id) {
    return <p className="text-gris">La plus proche de vous. Les économies sont calculées par rapport à elle.</p>;
  }
  const { net, detourKm, coutDetour } = economieNette(station, reference, vehicule);
  const detail =
    detourKm >= 0.1 ? `Détour de ${enKm(detourKm)} déduit (${enEuros(coutDetour)})` : "Aucun détour";
  return (
    <p>
      {Math.abs(net) < 0.005 ? (
        <strong className="font-semibold">Ni gain ni perte sur un plein</strong>
      ) : (
        <strong className={`text-lg font-extrabold ${net > 0 ? "text-gain" : "text-perte"}`}>
          {net > 0 ? "Vous gagnez " : "Vous perdez "}
          {enEuros(Math.abs(net))}
        </strong>
      )}
      <span className="block text-[0.95rem] text-gris">{detail}</span>
    </p>
  );
}

export default function CarteStation({
  station,
  reference = null,
  vehicule,
  meilleure = false,
  trajet,
  favori,
  basculerFavori,
  noterPlein,
}: {
  station: StationResultat;
  /** Station la plus proche, ou null quand le calculateur d'économie est replié. */
  reference?: StationResultat | null;
  vehicule?: Vehicule;
  meilleure?: boolean;
  /** En mode trajet : km parcourus avant la station, et destination finale. */
  trajet?: { km: number; vers: { lat: number; lng: number } };
  favori: boolean;
  basculerFavori: () => void;
  noterPlein: () => void;
}) {
  return (
    <article className={`overflow-hidden bg-white ${meilleure ? "rounded-xl border-4 border-signal" : "rounded-lg border border-trait"}`}>
      {meilleure && (
        <p className="bg-signal px-4 pt-0.5 pb-1.5 font-semibold">Le meilleur choix, détour compris</p>
      )}
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Totem prix={station.prix} grand={meilleure} />
            <p className="mt-1.5 text-sm text-gris">Prix mis à jour {ilYA(station.maj)}</p>
          </div>
          <div className="flex items-start gap-1">
            {trajet ? (
              <p className="pt-0.5 text-right leading-tight">
                <span className="block text-xl font-semibold whitespace-nowrap">au km {trajet.km}</span>
                <span className="text-sm text-gris">
                  {station.distanceKm < 0.1 ? "au bord de la route" : `à ${enKm(station.distanceKm)} de la route`}
                </span>
              </p>
            ) : (
              <p className="pt-0.5 text-xl font-semibold whitespace-nowrap">{enKm(station.distanceKm)}</p>
            )}
            <Etoile active={favori} basculer={basculerFavori} />
          </div>
        </div>

        <div>
          <NomStation station={station} />
          {(station.autoroute || station.automate24h) && (
            <p className="text-sm text-gris">
              {[station.autoroute && (trajet ? "Sur autoroute, vérifiez le sens" : "Sur autoroute"), station.automate24h && "Automate 24h/24"].filter(Boolean).join(", ")}
            </p>
          )}
        </div>

        {reference && vehicule && <Economie station={station} reference={reference} vehicule={vehicule} />}
        <Itineraire lat={station.lat} lng={station.lng} vers={trajet?.vers} />
        <button type="button" onClick={noterPlein} className="-my-1 h-11 w-full font-semibold text-route underline underline-offset-4">
          Noter un plein ici
        </button>
      </div>
    </article>
  );
}
