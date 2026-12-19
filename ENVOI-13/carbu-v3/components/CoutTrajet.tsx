import { useState } from "react";
import config from "@/data/config.json";
import { CONSO_KWH } from "@/lib/auto";
import { type Vehicule, vehiculeDe, VOITURE } from "@/lib/economie";
import { enDecimal, enEuros, lireNombre, symbole } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { partager } from "@/lib/partage";
import { useStocke } from "@/lib/stockage";
import { auGallon, convertirConso, deKwh, deLitres, tk, uniteConso, versKwh } from "@/lib/unites";

/** Coût du trajet : au prix de la station la moins chère de la route, ou à un prix du kWh choisi quand `prix` est absent (électrique). */
export default function CoutTrajet({ km, prix, devise, de, vers, poidsLourd = false }: { poidsLourd?: boolean; km: number; prix?: number; devise: string; de: string; vers: string }) {
  const [reglage, setVehicule] = useStocke<Vehicule>("vehicule", VOITURE);
  const vehicule = vehiculeDe(reglage, poidsLourd);
  const [conso, setConso] = useState<string | null>(null);
  const electrique = prix === undefined;
  const [kwh, setKwh] = useStocke<number>("conso-kwh", CONSO_KWH);
  const [prixKwh, setPrixKwh] = useStocke<number>(`prix-kwh-${devise}`, devise === "EUR" ? 0.4 : 0);
  const [saisiePrix, setSaisiePrix] = useState<string | null>(null);
  const [peages, setPeages] = useState("");
  const [retour, setRetour] = useState(false);
  const [personnes, setPersonnes] = useState(1);

  const fois = retour ? 2 : 1;
  const consommation = electrique ? kwh : vehicule.conso;
  const litres = (km * consommation * fois) / 100;
  const p = lireNombre(peages);
  const total = litres * (prix ?? prixKwh) + (p > 0 && p < 1_000_000 ? p * fois : 0);
  const montant = enEuros(total, devise);
  const part = enEuros(total / personnes, devise);
  const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg font-semibold";

  // Dans son coin, fermé : la liste des stations reste la première chose à voir.
  const [ouvert, setOuvert] = useState(() => location.hash === "#cout");
  return (
    <section className="rounded-lg bg-white" aria-label={t("Coût du trajet")}>
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-start text-lg font-extrabold">
        <span>
          {t("Le coût de votre trajet")}
          <span className="block text-base font-normal text-gris">{t("Le carburant et les péages, aller-retour, partagés entre passagers.")}</span>
        </span>
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 text-route ${ouvert ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m5 9 7 7 7-7" />
        </svg>
      </button>
      <div hidden={!ouvert} className="px-4 pb-4">
      <p className="mt-1 text-3xl leading-tight font-extrabold tabular-nums">{montant}</p>
      <p className="text-gris">
        {electrique ? t("{n} kWh de recharge", { n: enDecimal(litres) }) : t(auGallon() ? "{litres} gal de carburant" : "{litres} L de carburant", { litres: enDecimal(deLitres(litres)) })}
        {p > 0 ? t(", péages compris") : t(", sans les péages")}
      </p>
      {personnes > 1 && <p className="mt-1 text-lg font-semibold text-gain">{t("{montant} par personne", { montant: part })}</p>}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label>
          {electrique ? tk("kWh/100 km") : uniteConso()}
          <input
            className={champ}
            inputMode="decimal"
            autoComplete="off"
            value={conso ?? enDecimal(electrique ? deKwh(consommation) : convertirConso(consommation))}
            onChange={(e) => {
              setConso(e.currentTarget.value);
              const n = lireNombre(e.currentTarget.value);
              const v = electrique ? versKwh(n) : convertirConso(n);
              if (v >= 1 && v <= (electrique ? 150 : 60)) electrique ? setKwh(v) : setVehicule({ ...vehicule, conso: v });
            }}
            onBlur={() => setConso(null)}
          />
        </label>
        {electrique && (
          <label>
            {t("Prix du kWh ({devise})", { devise: symbole(devise) })}
            <input
              className={champ}
              inputMode="decimal"
              autoComplete="off"
              value={saisiePrix ?? (prixKwh ? new Intl.NumberFormat(locale(), { maximumFractionDigits: 3 }).format(prixKwh) : "")}
              onChange={(e) => {
                setSaisiePrix(e.currentTarget.value);
                const v = lireNombre(e.currentTarget.value);
                if (v >= 0 && v < 100_000) setPrixKwh(v);
              }}
              onBlur={() => setSaisiePrix(null)}
            />
          </label>
        )}
        <label>
          {t("Péages, un aller")}
          <input className={champ} inputMode="decimal" autoComplete="off" placeholder="0" value={peages} onChange={(e) => setPeages(e.currentTarget.value)} />
        </label>
        <label>
          {t("Personnes")}
          <select className={champ} value={personnes} onChange={(e) => setPersonnes(Number(e.currentTarget.value))}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2.5 self-end pb-2.5">
          <input type="checkbox" checked={retour} onChange={(e) => setRetour(e.currentTarget.checked)} className="size-6 shrink-0 accent-route" />
          {t("Aller-retour")}
        </label>
      </div>
      <a className="flex min-h-11 items-center font-semibold text-route underline underline-offset-4" target="_blank" rel="noopener noreferrer" href="https://www.autoroutes.fr/">
        {t("Chercher le prix des péages en France")}
      </a>
      <button
        type="button"
        onClick={() =>
          partager(
            `${t("{de} → {vers} : {montant}", { de, vers, montant })}${retour ? ` (${t("Aller-retour")})` : ""}${personnes > 1 ? `, ${t("{montant} par personne", { montant: part })}` : ""}.\n${t("Calculé avec {app} : {adresse}", { app: config.nom, adresse: location.origin })}`,
          )
        }
        className="mt-3 h-12 w-full rounded-lg bg-route font-semibold text-white"
      >
        {t("Partager ce coût")}
      </button>
      </div>
    </section>
  );
}
