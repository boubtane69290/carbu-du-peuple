import Annonce, { annonceApres } from "@/components/Annonce";
import { Fragment } from "react";
import { Itineraire } from "@/components/CarteStation";
import { enKm, ilYA, joliNom } from "@/lib/format";
import type { Borne, ReponseBornes } from "@/lib/types";

const vitesse = (kw: number) => (kw >= 150 ? "Très rapide" : kw >= 50 ? "Rapide" : kw >= 11 ? "Moyenne" : "Lente");

export function ChoixPuissance({ valeur, changer, minimum = 0 }: { valeur: number; changer: (n: number) => void; minimum?: number }) {
  const options: [number, string][] = [
    [0, "toutes"],
    [22, "22 kW et plus"],
    [50, "50 kW et plus"],
    [150, "150 kW et plus"],
  ];
  return (
    <label className="flex items-center gap-2">
      Puissance
      <select
        value={Math.max(valeur, minimum)}
        onChange={(e) => changer(Number(e.currentTarget.value))}
        className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold"
      >
        {options.filter(([n]) => n >= minimum).map(([n, nom]) => (
          <option key={n} value={n}>
            {nom}
          </option>
        ))}
      </select>
    </label>
  );
}

function Direct({ b }: { b: Borne }) {
  if (!b.direct) return <p className="text-gris">Disponibilité non communiquée</p>;
  const { libres, connus, enPanne, maj } = b.direct;
  return (
    <p>
      <strong className={`font-semibold ${libres > 0 ? "text-gain" : "text-perte"}`}>
        {libres === 0 ? "Aucune place libre" : `${libres} ${libres > 1 ? "libres" : "libre"} sur ${connus}`}
      </strong>
      {enPanne > 0 && `, ${enPanne} en panne`}
      <span className="block text-sm text-gris">Information {ilYA(maj)}</span>
    </p>
  );
}

function CarteBorne({ b, vers }: { b: Borne; vers?: { lat: number; lng: number } }) {
  const tarif = b.gratuit ? "Gratuit" : (b.tarif ?? "Tarif à vérifier sur la borne");
  return (
    <article className="space-y-3 rounded-lg border border-trait bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="leading-none font-extrabold">
          <span className="text-[2.6rem] tabular-nums">{b.puissance || "?"}</span> <span className="text-base font-semibold">kW</span>
          <span className="mt-1.5 block text-base font-semibold">{vitesse(b.puissance)}</span>
        </p>
        <p className="text-right leading-tight">
          <span className="block text-xl font-semibold whitespace-nowrap">
            {b.kmTrajet === undefined ? enKm(b.distanceKm) : `au km ${b.kmTrajet}`}
          </span>
          {b.kmTrajet !== undefined && <span className="text-sm text-gris">à {enKm(b.distanceKm)} de la route</span>}
        </p>
      </div>
      <Direct b={b} />
      <div>
        <h3 className="text-xl leading-snug font-semibold">{joliNom(b.nom) || "Borne de recharge"}</h3>
        {b.adresse && <p>{joliNom(b.adresse)}</p>}
        <p className="text-gris">
          {b.nombre} {b.nombre > 1 ? "points de charge" : "point de charge"}
          {b.prises.length > 0 && `, ${b.prises.join(", ")}`}
        </p>
        <p className="break-words">{tarif}</p>
        {(b.carteBancaire || /réservé/i.test(b.acces)) && (
          <p className="text-sm text-gris">
            {[b.carteBancaire && "Carte bancaire acceptée", /réservé/i.test(b.acces) && "Accès réservé"].filter(Boolean).join(", ")}
          </p>
        )}
      </div>
      <Itineraire lat={b.lat} lng={b.lng} vers={vers} />
    </article>
  );
}

export default function ListeBornes({ r, vers }: { r: ReponseBornes; vers?: { lat: number; lng: number } }) {
  return (
    <>
      {r.total > r.bornes.length && (
        <p className="px-1 text-gris">
          {r.total} stations de recharge trouvées. Voici les {r.bornes.length} {r.trajet ? "plus puissantes" : "plus proches"}.
        </p>
      )}
      <ul className="space-y-3">
        {r.bornes.map((b, i) => (
          <Fragment key={b.id}>
            <li>
              <CarteBorne b={b} vers={vers} />
            </li>
            {annonceApres(i) && (
              <li>
                <Annonce index={i} />
              </li>
            )}
          </Fragment>
        ))}
      </ul>
      {r.bornes.length > 0 && (
        <p className="px-1 text-sm text-gris">
          Base nationale des bornes (IRVE), transport.data.gouv.fr. Les opérateurs déclarent eux-mêmes ces informations : elles
          peuvent être incomplètes. Le prix dépend souvent de votre carte ou de votre abonnement.
        </p>
      )}
    </>
  );
}
