import { locale, t } from "@/lib/langue";
import type { StationResultat } from "@/lib/types";

const hm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const jour = (i: number) => new Date(Date.UTC(2024, 0, 1 + i, 12)).toLocaleDateString(locale(), { weekday: "long", timeZone: "UTC" }); // le 1er janvier 2024 est un lundi

/** Ouvert ou fermé en ce moment, puis les horaires de la semaine à la demande. */
export default function OuvertureStation({ station: s }: { station: Pick<StationResultat, "ouverture" | "automate24h" | "horaires"> }) {
  const o = s.ouverture;
  const texte = !o
    ? s.automate24h && t("Automate par carte 24h/24")
    : o.ouvert
      ? o.a
        ? t("Ouvert jusqu'à {heure}", { heure: o.a }) + (s.automate24h ? `, ${t("puis automate par carte")}` : "")
        : t("Ouvert 24h/24")
      : s.automate24h
        ? t("Caisse fermée, automate par carte ouvert")
        : o.a
          ? t("Fermé, ouvre à {heure}", { heure: o.a })
          : t("Fermé pour aujourd'hui");
  if (!texte) return null;
  const bon = s.automate24h || o?.ouvert;
  const toujours = s.horaires?.every((j) => j?.length === 1 && j[0][0] === 0 && j[0][1] >= 1439);
  const ligne = <span className={`font-semibold ${bon ? "text-gain" : "text-perte"}`}>{texte}</span>;
  if (!s.horaires || toujours) return <p>{ligne}</p>;
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2">
        {ligne}
        <span className="text-sm text-route underline underline-offset-4">{t("Horaires")}</span>
      </summary>
      <table className="w-full text-[0.95rem]">
        <tbody>
          {s.horaires.map((j, i) => (
            <tr key={i}>
              <th scope="row" className="py-0.5 text-start font-normal first-letter:uppercase">{jour(i)}</th>
              <td className="text-end tabular-nums" dir="ltr">{j === null ? t("inconnu") : j.length === 0 ? t("fermé") : j.map(([a, b]) => `${hm(a)}-${hm(b)}`).join(" / ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-gris">{t("Horaires déclarés par la station. Les jours fériés peuvent changer.")}</p>
    </details>
  );
}
