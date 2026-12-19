import { useState } from "react";
import { t } from "@/lib/langue";
import { CARTES, type Carte, CODES, CODES_CARTES, type Service, SERVICES } from "@/lib/services";

export interface Criteres {
  ouvert: boolean;
  nonstop?: boolean;
  services: Service[];
  carte: Carte | "";
}
export const AUCUN_CRITERE: Criteres = { ouvert: false, services: [], carte: "" };
export const nombreCriteres = (c: Criteres) => Number(c.ouvert) + Number(Boolean(c.nonstop)) + c.services.length + Number(c.carte !== "");
export const enRequete = (c: Criteres): Record<string, string> => ({
  ...(c.ouvert ? { ouvert: "1" } : {}),
  ...(c.nonstop ? { nonstop: "1" } : {}),
  ...(c.services.length ? { service: c.services.join(",") } : {}),
  ...(c.carte ? { carte: c.carte } : {}),
});

/** Pays dont on connaît les horaires. */
export const AVEC_HORAIRES = ["FR", "ES", "AT", "DE", "GB", "HR", "SI", "AU"];
const ROUTIER: Service[] = ["adblue", "douches"];

/** `ouvert` : faux quand la question n'a pas de sens, par exemple sur un long trajet. */
export default function Filtres({ c, changer, pays, ouvert = true, poidsLourd }: { c: Criteres; changer: (c: Criteres) => void; pays: string; ouvert?: boolean; poidsLourd: boolean }) {
  const [deplie, setDeplie] = useState(false);
  const n = nombreCriteres(c);
  const france = pays === "FR";
  const horaires = ouvert && AVEC_HORAIRES.includes(pays);
  if (!france && !horaires) return null;
  const basculer = (s: Service) => changer({ ...c, services: c.services.includes(s) ? c.services.filter((x) => x !== s) : [...c.services, s] });
  const puce = (actif: boolean) => `min-h-11 rounded-lg border-2 px-2 font-semibold ${actif ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`;
  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap gap-2">
        {horaires && (
          <button type="button" aria-pressed={c.ouvert} onClick={() => changer({ ...c, ouvert: !c.ouvert })} className={puce(c.ouvert)}>
            {t("Ouvert maintenant")}
          </button>
        )}
        {france && (
          <button type="button" aria-pressed={Boolean(c.nonstop)} onClick={() => changer({ ...c, nonstop: !c.nonstop })} className={puce(Boolean(c.nonstop))}>
            {t("24h/24")}
          </button>
        )}
        {france && (
          <button type="button" aria-expanded={deplie} onClick={() => setDeplie(!deplie)} className={puce(false)}>
            {t("Services et cartes")}
            {c.services.length + Number(c.carte !== "") > 0 && ` (${c.services.length + Number(c.carte !== "")})`}
          </button>
        )}
        {n > 0 && (
          <button type="button" onClick={() => changer(AUCUN_CRITERE)} className="min-h-11 px-1 font-semibold text-route underline underline-offset-4">
            {t("Tout effacer")}
          </button>
        )}
      </div>
      {france && deplie && (
        <div className="space-y-3 rounded-lg bg-white p-3">
          {poidsLourd && (
            <button type="button" onClick={() => changer({ ...c, services: [...new Set([...c.services, ...ROUTIER])] })} className="h-12 w-full rounded-lg bg-signal font-semibold">
              {t("Tout pour les routiers : AdBlue et douches")}
            </button>
          )}
          <fieldset>
            <legend className="font-semibold">{t("La station doit avoir")}</legend>
            <div className="mt-1 grid grid-cols-2 gap-x-3">
              {CODES.map((s) => (
                <label key={s} className="flex min-h-11 items-center gap-2 leading-tight">
                  <input type="checkbox" checked={c.services.includes(s)} onChange={() => basculer(s)} className="size-5 shrink-0 accent-route" />
                  {t(SERVICES[s][0])}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="font-semibold">{t("Elle doit accepter")}</span>
            <select value={c.carte} onChange={(e) => changer({ ...c, carte: e.currentTarget.value as Carte | "" })} className="mt-1 h-12 w-full rounded-lg border border-gris/60 bg-white px-2 font-semibold">
              <option value="">{t("Peu importe")}</option>
              {CODES_CARTES.map((x) => (
                <option key={x} value={x}>{x === "especes" ? t(CARTES[x][0]) : t("Carte {nom}", { nom: CARTES[x][0] })}</option>
              ))}
            </select>
          </label>
          <p className="text-sm text-gris">{t("L'AdBlue et les cartes viennent d'OpenStreetMap. Beaucoup de stations n'y sont pas encore renseignées : une station absente peut quand même convenir.")}</p>
        </div>
      )}
    </div>
  );
}
