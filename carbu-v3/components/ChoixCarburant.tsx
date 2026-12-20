import { accepte } from "@/lib/energies";
import { t } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";
import type { Carburant } from "@/lib/types";

/**
 * Formes de l'étiquetage européen présent sur les pompes et les trappes :
 * rond pour l'essence, carré pour le diesel, losange pour le gaz.
 */
export type Energie = Carburant | "Electrique";

export const AUCUNE_ENERGIE: Energie[] = [];
const OPTIONS: { id: Energie; nom: string; code: string; forme: "carre" | "rond" | "losange" }[] = [
  { id: "Gazole", nom: "Gazole", code: "B7", forme: "carre" },
  { id: "SP95", nom: "SP95-E5", code: "E5", forme: "rond" },
  { id: "E10", nom: "SP95-E10", code: "E10", forme: "rond" },
  { id: "E85", nom: "E85", code: "E85", forme: "rond" },
  { id: "SP98", nom: "SP98", code: "E5", forme: "rond" },
  { id: "GPLc", nom: "GPL", code: "LPG", forme: "losange" },
  { id: "Electrique", nom: "Borne", code: "⚡", forme: "carre" },
];

/** En Amérique et en Australie, les pompes portent d'autres noms : ordinaire et super. */
const AMERIQUE: Partial<Record<Energie, string>> = { SP95: "Ordinaire", SP98: "Super" };
export const enAmerique = (pays: string) => pays === "CA" || pays === "MX" || pays === "US" || pays === "AU";

export const nomCarburant = (c: Energie, pays = "FR") => t((enAmerique(pays) && AMERIQUE[c]) || (c === "Gazole" && enAmerique(pays) ? "Diesel" : null) || nomEurope(c));
const nomEurope = (c: Energie) => (OPTIONS.find((o) => o.id === c)?.nom ?? c);

/** « Gazole + Électrique » : ce que la personne a noté pour sa voiture. */
export const nomsEnergies = (l: Energie[], pays = "FR") => l.map((e) => (e === "Electrique" ? t("Électrique") : nomCarburant(e, pays))).join(" + ");
export const energiesDuPays = (pays: string) => OPTIONS.filter((o) => !enAmerique(pays) || ["Gazole", "SP95", "SP98", "Electrique"].includes(o.id) || (pays === "US" && o.id === "E85")).map((o) => o.id);

export default function ChoixCarburant({
  groupe,
  valeur,
  changer,
  poidsLourd,
  pays = "FR",
}: {
  groupe: string; // nom du groupe de boutons, unique sur la page
  valeur: Energie;
  changer: (c: Energie) => void;
  /** Absent : la case est rangée ailleurs. */
  poidsLourd?: [boolean, (b: boolean) => void];
  pays?: string;
}) {
  const [energies] = useStocke<Energie[]>("energies", AUCUNE_ENERGIE);
  return (
    <fieldset>
      <legend className="sr-only">{t("Votre carburant")}</legend>
      <div className={`choix-carburant grid gap-0.5 ${pays === "US" ? "grid-cols-5" : enAmerique(pays) ? "grid-cols-4" : "grid-cols-7"}`}>
        {OPTIONS.filter((o) => energiesDuPays(pays).includes(o.id)).map((o) => {
          const choisi = o.id === valeur;
          const forme =
            o.forme === "rond" ? "rounded-full" : o.forme === "losange" ? "rotate-45 scale-[.8]" : "";
          return (
            <label
              key={o.id}
              className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg py-1 text-center text-[0.78rem] leading-tight has-focus-visible:outline-3 has-focus-visible:outline-route"
            >
              <input
                type="radio"
                name={groupe}
                value={o.id}
                checked={choisi}
                onChange={() => changer(o.id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={`grid size-10 place-items-center border-2 text-sm font-extrabold ${forme} ${
                  choisi ? "border-route bg-route text-white" : "border-gris/50 bg-white"
                }`}
              >
                <span className={o.forme === "losange" ? "-rotate-45" : ""}>
                  {o.id === "Electrique" ? (
                    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor">
                      <path d="M13.5 2 5 13.5h5.5L9.5 22 19 9.8h-6z" />
                    </svg>
                  ) : (
                    enAmerique(pays) ? ((pays === "AU" ? { Gazole: "D", SP95: "91", SP98: "95+" } : { Gazole: "D", SP95: "87", SP98: "91+" }) as Record<string, string>)[o.id] ?? o.code : o.code
                  )}
                </span>
              </span>
              <span className={choisi ? "font-semibold" : ""}>
                {nomCarburant(o.id, pays)}
                {o.id === "Electrique" && <span className="sr-only"> {t("électrique")}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {energies.length > 0 && (
        <p role="status" className={`mt-2 rounded-lg px-3 py-2 font-semibold ${accepte(energies, valeur) ? "border border-trait bg-white" : "bg-white text-perte"}`}>
          {accepte(energies, valeur) ? t("Ma voiture prend : {a}", { a: nomsEnergies(energies, pays) }) : t("Attention, ce n'est pas le bon carburant. Ma voiture prend : {a}", { a: nomsEnergies(energies, pays) })}
        </p>
      )}
      {poidsLourd && valeur !== "Electrique" && (
        <label className="mt-2 flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-6 accent-route" checked={poidsLourd[0]} onChange={(e) => poidsLourd[1](e.currentTarget.checked)} />
          {t("Poids lourd : stations avec piste adaptée")}
        </label>
      )}
    </fieldset>
  );
}
