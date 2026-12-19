import { traduits } from "@/lib/langue";

/** Type d'événement -> phrase dans l'historique, action dans l'export. */
export const EVENEMENTS: Record<string, [string, string]> = traduits({
  prise: ["a pris", "Prise"],
  attribution: ["a reçu", "Attribution"],
  pause: ["en pause avec", "Pause"],
  reprise: ["a repris", "Reprise"],
  etape: ["a noté une étape avec", "Étape"],
  depot: ["a déposé", "Retour"],
  cloture: ["trajet clôturé,", "Clôture"],
  demande: ["demande la clôture de", "Demande de clôture"],
  litige: ["litige ouvert,", "Litige ouvert"],
  litige_fin: ["litige fermé,", "Litige fermé"],
});

/** Neutralise les cellules qu'un tableur prendrait pour une formule. */
const cellule = (v: string | number | null) => {
  if (typeof v === "number") return String(v).replace(".", ",");
  const s = v ?? "";
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export const versTableur = (entete: string[], lignes: (string | number | null)[][]) => "\ufeff" + [entete, ...lignes].map((l) => l.map(cellule).join(";")).join("\r\n");

export function telecharger(nom: string, texte: string) {
  const url = URL.createObjectURL(new Blob([texte], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
