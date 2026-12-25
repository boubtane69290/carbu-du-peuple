import { useMemo, useSyncExternalStore } from "react";
import CadreChoix from "@/components/CadreChoix";
import { langueCourante, locale, nomIntl, t } from "@/lib/langue";
import { PAYS, PAYS_MONDE, PAYS_MOYENNE, statutPrix } from "@/lib/pays";
import type { Tendance } from "@/lib/types";

/** Nom du pays dans la langue affichée, fourni par le téléphone. */
export function nomPays(code: string): string {
  try {
    return nomIntl("region", code);
  } catch {
    return code;
  }
}

/** Comme statutPrix, mais un pays dont le serveur n'arrive pas à lire les prix ne compte pas. */
export function statutReel(code: string, td?: Tendance | "panne" | null) {
  const c = td && td !== "panne" ? td.capacites : null;
  if ((code === "DE" && !c?.allemagne) || (code !== "FR" && c?.prixStations === false)) return PAYS_MOYENNE.includes(code) || code === "DE" ? "moyenne" : "rien";
  return statutPrix(code);
}

/** Phrase honnête sur ce que l'application peut montrer dans un pays. */
export function phrasePrix(code: string, td?: Tendance | "panne" | null): string {
  const s = statutReel(code, td);
  if (code === "CA") return t("Le prix de chaque station est public au Québec. Ailleurs au Canada, vous voyez les stations proches, sans les prix.");
  if (code === "AU") return t("Le prix de chaque station est public en Australie-Occidentale (Perth). Ailleurs en Australie, vous voyez les stations proches, sans les prix.");
  if (s === "stations") return t("Dans ce pays, vous voyez le prix officiel de chaque station.");
  if (s === "moyenne") return t("Ce pays ne publie pas le prix de chaque station. Vous voyez les stations proches et le prix moyen du pays, mis à jour chaque semaine.");
  if (s === "fixe") return t("Dans ce pays, l'État fixe le prix du carburant. Vous voyez ce prix officiel et les stations proches.");
  return t("Les prix du carburant ne sont pas disponibles dans ce pays. Vous voyez quand même les stations et les bornes proches.");
}

const sansSuite = () => () => {};

export default function ChoixPays({ valeur, changer, style, id }: { valeur: string; changer: (code: string) => void; style: string; id?: string }) {
  const langue = langueCourante();
  // Les noms et leur ordre viennent de l'appareil : le serveur n'écrit que le pays choisi.
  const pret = useSyncExternalStore(sansSuite, () => true, () => false);
  const monde = useMemo(
    () => PAYS_MONDE.map((c) => [c, nomPays(c)] as const).sort((a, b) => a[1].localeCompare(b[1], locale())),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [langue],
  );
  return (
    <CadreChoix icone="pays" nom={t("Pays")} style={style}>
    <select id={id} aria-label={id ? undefined : t("Pays")} value={valeur} onChange={(e) => changer(e.currentTarget.value)} className="h-full w-full min-w-0 rounded-lg bg-transparent ps-8 pe-1 pt-3 font-semibold">
      {!pret && <option value={valeur} suppressHydrationWarning>{nomPays(valeur)}</option>}
      {pret && (
        <>
          <optgroup label={t("Prix de chaque station")} className="text-asphalte">
            {PAYS.map((c) => (
              <option key={c} value={c}>
                {nomPays(c)}
              </option>
            ))}
          </optgroup>
          {([["moyenne", t("Prix moyen du pays")], ["fixe", t("Prix fixé par l'État")], ["rien", t("Stations et bornes, sans les prix")]] as const).map(([statut, titre]) => (
            <optgroup key={statut} label={titre} className="text-asphalte">
              {monde.filter(([c]) => statutPrix(c) === statut).map(([c, nom]) => (
                <option key={c} value={c}>
                  {nom}
                </option>
              ))}
            </optgroup>
          ))}
        </>
      )}
    </select>
    </CadreChoix>
  );
}
