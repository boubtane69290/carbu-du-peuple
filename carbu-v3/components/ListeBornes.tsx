import Partager from "@/components/Partager";
import { carteMaps } from "@/lib/partage";
import Annonce, { annonceApres } from "@/components/Annonce";
import { Fragment } from "react";
import { Itineraire } from "@/components/CarteStation";
import { enKm, ilYA, joliNom } from "@/lib/format";
import { t } from "@/lib/langue";
import { deKm, tk } from "@/lib/unites";
import type { Borne, ReponseBornes } from "@/lib/types";

const vitesse = (kw: number) => t(kw >= 150 ? "Très rapide" : kw >= 50 ? "Rapide" : kw >= 11 ? "Moyenne" : "Lente");

export function ChoixPuissance({ valeur, changer, minimum = 0 }: { valeur: number; changer: (n: number) => void; minimum?: number }) {
  const options: [number, string][] = [
    [0, t("toutes")],
    [22, t("{n} kW et plus", { n: 22 })],
    [50, t("{n} kW et plus", { n: 50 })],
    [150, t("{n} kW et plus", { n: 150 })],
  ];
  return (
    <label className="flex items-center gap-2">
      {t("Puissance")}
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
  if (!b.direct) return <p className="text-gris">{t("Disponibilité non communiquée")}</p>;
  const { libres, connus, enPanne, maj } = b.direct;
  return (
    <p>
      <strong className={`font-semibold ${libres > 0 ? "text-gain" : "text-perte"}`}>
        {libres === 0 ? t("Aucune place libre") : t("{libres} sur {total} libres", { libres, total: connus })}
      </strong>
      {enPanne > 0 && t(", {n} en panne", { n: enPanne })}
      <span className="block text-sm text-gris">{t("Information {quand}", { quand: ilYA(maj) })}</span>
    </p>
  );
}

function CarteBorne({ b, vers }: { b: Borne; vers?: { lat: number; lng: number } }) {
  const tarif = b.gratuit ? t("Gratuit") : (b.tarif ?? t("Tarif à vérifier sur la borne"));
  return (
    <article className="space-y-3 rounded-lg border border-trait bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="leading-none font-extrabold">
          <span className="text-[2.6rem] tabular-nums">{b.puissance || "?"}</span> <span className="text-base font-semibold">kW</span>
          <span className="mt-1.5 block text-base font-semibold">{vitesse(b.puissance)}</span>
        </p>
        <p className="text-end leading-tight">
          <span className="block text-xl font-semibold whitespace-nowrap">
            {b.kmTrajet === undefined ? enKm(b.distanceKm) : tk("au km {n}", { n: Math.round(deKm(b.kmTrajet)) })}
          </span>
          {b.kmTrajet !== undefined && <span className="text-sm text-gris">{t("à {km} de la route", { km: enKm(b.distanceKm) })}</span>}
        </p>
      </div>
      <Direct b={b} />
      <div>
        <h3 className="text-xl leading-snug font-semibold">{joliNom(b.nom) || t("Borne de recharge")}</h3>
        {b.adresse && <p><bdi>{joliNom(b.adresse)}</bdi></p>}
        <p className="text-gris">
          {b.nombre > 1 ? t("{n} points de charge", { n: b.nombre }) : t("1 point de charge")}
          {b.prises.length > 0 && `, ${b.prises.map((p) => t(p)).join(", ")}`}
        </p>
        <p className="break-words">{tarif}</p>
        {(b.carteBancaire || /réservé/i.test(b.acces)) && (
          <p className="text-sm text-gris">
            {[b.carteBancaire && t("Carte bancaire acceptée"), /réservé/i.test(b.acces) && t("Accès réservé")].filter(Boolean).join(", ")}
          </p>
        )}
      </div>
      <Itineraire lat={b.lat} lng={b.lng} vers={vers} />
      <Partager texte={() => [joliNom(b.nom) || t("Borne de recharge"), joliNom(b.adresse), b.prises.map((p) => t(p)).join(", "), carteMaps(b.lat, b.lng)]} />
    </article>
  );
}

export default function ListeBornes({ r, vers }: { r: ReponseBornes; vers?: { lat: number; lng: number } }) {
  return (
    <>
      {r.total > r.bornes.length && (
        <p className="px-1 text-gris">
          {t(r.trajet ? "{total} stations de recharge trouvées. Voici les {n} plus puissantes." : "{total} stations de recharge trouvées. Voici les {n} plus proches.", { total: r.total, n: r.bornes.length })}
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
          {t("Base nationale des bornes (IRVE), transport.data.gouv.fr. Les opérateurs déclarent eux-mêmes ces informations : elles peuvent être incomplètes. Le prix dépend souvent de votre carte ou de votre abonnement.")}
        </p>
      )}
    </>
  );
}
