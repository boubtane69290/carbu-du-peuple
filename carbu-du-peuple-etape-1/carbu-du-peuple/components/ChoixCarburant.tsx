import type { Carburant } from "@/lib/types";

/**
 * Formes de l'étiquetage européen présent sur les pompes et les trappes :
 * rond pour l'essence, carré pour le diesel, losange pour le gaz.
 */
const OPTIONS: { id: Carburant; nom: string; code: string; forme: "carre" | "rond" | "losange" }[] = [
  { id: "Gazole", nom: "Gazole", code: "B7", forme: "carre" },
  { id: "SP95", nom: "SP95-E5", code: "E5", forme: "rond" },
  { id: "E10", nom: "SP95-E10", code: "E10", forme: "rond" },
  { id: "E85", nom: "E85", code: "E85", forme: "rond" },
  { id: "SP98", nom: "SP98", code: "E5", forme: "rond" },
  { id: "GPLc", nom: "GPL", code: "LPG", forme: "losange" },
];

export const nomCarburant = (c: Carburant) => OPTIONS.find((o) => o.id === c)?.nom ?? c;

export default function ChoixCarburant({
  groupe,
  valeur,
  changer,
}: {
  groupe: string; // nom du groupe de boutons, unique sur la page
  valeur: Carburant;
  changer: (c: Carburant) => void;
}) {
  return (
    <fieldset>
      <legend className="sr-only">Votre carburant</legend>
      <div className="grid grid-cols-6 gap-1">
        {OPTIONS.map((o) => {
          const choisi = o.id === valeur;
          const forme =
            o.forme === "rond" ? "rounded-full" : o.forme === "losange" ? "rotate-45 scale-[.8]" : "";
          return (
            <label
              key={o.id}
              className="flex cursor-pointer flex-col items-center gap-1.5 rounded-lg py-1 text-center text-[0.8rem] leading-tight text-white has-focus-visible:outline-3 has-focus-visible:outline-signal"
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
                className={`grid size-11 place-items-center border-2 text-sm font-extrabold ${forme} ${
                  choisi ? "border-signal bg-signal text-asphalte" : "border-white/70 text-white"
                }`}
              >
                <span className={o.forme === "losange" ? "-rotate-45" : ""}>{o.code}</span>
              </span>
              <span className={choisi ? "font-semibold" : ""}>{o.nom}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
