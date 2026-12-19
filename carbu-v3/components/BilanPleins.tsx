import type { Plein } from "@/components/Carnet";
import { co2, telechargerTexte } from "@/lib/calculs";
import { enDecimal, enEuros, prixLitre, symbole } from "@/lib/format";
import { t } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";
import { auGallon, dePrixLitre } from "@/lib/unites";
import type { Carburant } from "@/lib/types";

const champ = (x: string | number) => (typeof x === "number" ? String(Math.round(x * 1000) / 1000).replace(".", ",") : `"${(/^[=+\-@]/.test(x) ? `'${x}` : x).replaceAll('"', '""')}"`);

/** Sous la liste des pleins : stations comparées, part du travail, CO₂ du mois et fichier pour Excel. */
export default function BilanPleins({ pleins }: { pleins: Plein[] }) {
  const [carburant] = useStocke<Carburant>("carburant", "Gazole");
  const mois = new Date().toLocaleDateString("sv-SE").slice(0, 7);
  const kg = co2(pleins.filter((p) => p.date.startsWith(mois)).reduce((s, p) => s + p.litres, 0), carburant);
  const devise = pleins[0]?.devise ?? "EUR";
  const meme = pleins.filter((p) => (p.devise ?? "EUR") === devise);
  const travail = meme.filter((p) => p.pro).reduce((s, p) => s + p.litres * p.prix, 0);
  // Prix moyen payé dans chaque station, pondéré par les litres.
  const lieux = new Map<string, [number, number]>();
  for (const p of meme) if (p.lieu) lieux.set(p.lieu, [(lieux.get(p.lieu)?.[0] ?? 0) + p.litres * p.prix, (lieux.get(p.lieu)?.[1] ?? 0) + p.litres]);
  const tri = [...lieux].map(([nom, [m, l]]) => ({ nom, prix: m / l })).sort((a, b) => a.prix - b.prix);
  const ligne = (s: { nom: string; prix: number }) => (
    <li key={s.nom} className="flex justify-between gap-3">
      <span>{s.nom}</span>
      <span className="whitespace-nowrap tabular-nums">{prixLitre(dePrixLitre(s.prix))} {symbole(devise)}/{auGallon() ? "gal" : "L"}</span>
    </li>
  );

  function exporter() {
    const lignes = [["Date", t("Litres"), t("Prix au litre"), t("Montant"), t("Monnaie"), "km", t("Station"), t("travail")], ...pleins.map((p) => [p.date, p.litres, p.prix, p.litres * p.prix, p.devise ?? "EUR", p.km ?? "", p.lieu, p.pro ? "x" : ""])];
    telechargerTexte("fullx-pleins.csv", "\ufeff" + lignes.map((l) => l.map(champ).join(";")).join("\r\n"), "text/csv");
  }

  return (
    <div className="mt-3 space-y-3">
      {travail > 0 && <p>{t("Pour le travail : {montant}.", { montant: enEuros(travail, devise) })}</p>}
      {kg !== null && kg > 0 && <p>{t("CO₂ ce mois-ci : environ {n} kg à l'échappement.", { n: enDecimal(kg) })}</p>}
      {tri.length > 1 && (
        <details className="rounded-lg bg-white p-4">
          <summary className="min-h-6 cursor-pointer font-semibold">{t("Vos stations, de la moins chère à la plus chère")}</summary>
          <ol className="mt-2 space-y-1">{(tri.length > 10 ? [...tri.slice(0, 5), ...tri.slice(-5)] : tri).map(ligne)}</ol>
          <p className="mt-2 text-sm text-gris">{t("Prix moyen payé, à des dates différentes.")}</p>
        </details>
      )}
      <button type="button" onClick={exporter} className="h-12 w-full rounded-lg border-2 border-route bg-white font-semibold text-route">{t("Exporter mes pleins pour Excel")}</button>
    </div>
  );
}
