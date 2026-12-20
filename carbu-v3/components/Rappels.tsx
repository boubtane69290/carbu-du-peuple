import Partager from "@/components/Partager";
import Tiroir from "@/components/Tiroir";
import { type FormEvent, useState } from "react";
import config from "@/data/config.json";
import { lireNombre } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";
import { deKm, tk, versKm } from "@/lib/unites";

interface Rappel {
  id: number;
  nom: string;
  le: string | null; // AAAA-MM-JJ
  km: number | null;
}
const AUCUN: Rappel[] = [];
const IDEES = ["Vidange", "Contrôle technique", "Assurance", "Pneus", "Révision", "Pneus hiver", "Pneus été", "Batterie", "Essuie-glaces", "Fin de garantie", "Permis de conduire", "Fin de location"];

/** 0 : en retard, 1 : bientôt (30 jours ou 1 000 km), 2 : plus tard. */
export function urgence(r: Pick<Rappel, "le" | "km">, compteur: number | null): 0 | 1 | 2 {
  const jours = r.le ? (Date.parse(`${r.le}T23:59:59`) - Date.now()) / 86_400_000 : Infinity;
  const km = r.km !== null && compteur !== null ? r.km - compteur : Infinity;
  return jours < 0 || km <= 0 ? 0 : jours <= 30 || km <= 1000 ? 1 : 2;
}

/** Événement pour le calendrier du téléphone, avec une alarme 7 jours avant. */
export function versCalendrier(nom: string, le: string, id: number): string {
  const jour = le.replaceAll("-", "");
  const fin = new Date(Date.parse(`${le}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
  const texte = nom.replace(/[\\;,]/g, "\\$&").replace(/\s+/g, " ");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${config.nom}//FR`, "BEGIN:VEVENT", `UID:${id}@fullx`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${jour}`, `DTEND;VALUE=DATE:${fin}`, `SUMMARY:${texte}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${texte}`, "TRIGGER:-P7D", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

export default function Rappels({ compteur }: { compteur: number | null }) {
  const [rappels, setRappels] = useStocke<Rappel[]>("rappels", AUCUN);
  const [nom, setNom] = useState("");
  const [le, setLe] = useState("");
  const [km, setKm] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

  function ajouter(e: FormEvent) {
    e.preventDefault();
    const k = km.trim() ? versKm(lireNombre(km)) : null;
    const refus = !nom.trim()
      ? t("Écrivez ce qu'il faut faire.")
      : k !== null && !(k >= 0 && k < 2_000_000)
        ? t("Le kilométrage doit être un nombre.")
        : !le && k === null
          ? t("Indiquez une date ou un kilométrage.")
          : null;
    setErreur(refus);
    if (refus) return;
    setRappels([...rappels, { id: Date.now(), nom: nom.trim().slice(0, 80), le: le || null, km: k }]);
    setNom("");
    setLe("");
    setKm("");
  }

  function calendrier(r: Rappel) {
    const url = URL.createObjectURL(new Blob([versCalendrier(r.nom, r.le!, r.id)], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "rappel.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const tries = rappels.map((r) => ({ r, u: urgence(r, compteur) })).sort((a, b) => a.u - b.u || (a.r.le ?? "9").localeCompare(b.r.le ?? "9"));
  return (
    <Tiroir titre={t("Rappels de votre voiture")}>
      {tries.length > 0 && (
        <ul className="mt-3 space-y-3">
          {tries.map(({ r, u }) => (
            <li key={r.id} className={`rounded-lg border border-trait bg-white p-4 ${u === 0 ? "border-s-8 border-s-perte" : u === 1 ? "border-s-8 border-s-signal" : ""}`}>
              <h3 className="text-lg font-semibold">{r.nom}</h3>
              <p>
                {[r.le && new Date(`${r.le}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }), r.km !== null && tk("{n} km", { n: Math.round(deKm(r.km)).toLocaleString(locale()) })].filter(Boolean).join(", ")}
              </p>
              {u < 2 && <p className="font-semibold">{u === 0 ? t("En retard") : t("Bientôt")}</p>}
              <div className="flex flex-wrap gap-x-5">
                {r.le && (
                  <button type="button" onClick={() => calendrier(r)} className="h-11 font-semibold text-route underline underline-offset-4">
                    {t("Mettre dans mon calendrier")}
                  </button>
                )}
                <Partager texte={() => [`${t("À ne pas oublier")} : ${r.nom}`, [r.le && new Date(`${r.le}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" }), r.km !== null && tk("{n} km", { n: Math.round(deKm(r.km)).toLocaleString(locale()) })].filter(Boolean).join(", ")]} />
                <button type="button" onClick={() => setRappels(rappels.filter((x) => x.id !== r.id))} className="h-11 min-w-11 font-semibold text-route underline underline-offset-4">
                  {t("C'est fait")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={ajouter} noValidate className="mt-3 grid grid-cols-2 gap-3">
        <label className="col-span-2">
          {t("À ne pas oublier")}
          <input className={champ} list="idees-rappels" autoComplete="off" maxLength={80} placeholder={t("Vidange")} value={nom} onChange={(e) => setNom(e.currentTarget.value)} />
          <datalist id="idees-rappels">
            {IDEES.map((i) => (
              <option key={i} value={t(i)} />
            ))}
          </datalist>
        </label>
        <label>
          {t("Avant le")}
          <input className={champ} type="date" value={le} onChange={(e) => setLe(e.currentTarget.value)} />
        </label>
        <label>
          {tk("Ou à (km)")}
          <input className={champ} inputMode="numeric" autoComplete="off" value={km} onChange={(e) => setKm(e.currentTarget.value)} />
        </label>
        {erreur && <p role="alert" className="col-span-2 text-perte">{erreur}</p>}
        <button type="submit" className="col-span-2 h-12 rounded-lg border-2 border-route bg-white font-semibold text-route">{t("Ajouter le rappel")}</button>
      </form>
      <p className="mt-2 text-sm text-gris">{t("Pour être prévenu par votre téléphone, touchez « Mettre dans mon calendrier ».")}</p>
    </Tiroir>
  );
}
