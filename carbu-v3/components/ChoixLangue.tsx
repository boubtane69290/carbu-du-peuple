import CadreChoix from "@/components/CadreChoix";
import { type Langue, LANGUES, t } from "@/lib/langue";

// 21 langues : le français d'abord, puis l'ordre alphabétique des noms, pour trouver la sienne vite.
const ORDRE = [LANGUES[0], ...LANGUES.slice(1).sort((a, b) => a.nom.localeCompare(b.nom, "en"))];

export default function ChoixLangue({ valeur, changer, style }: { valeur: Langue; changer: (l: Langue) => void; style: string }) {
  return (
    <CadreChoix icone="langue" nom={t("Langue")} style={style}>
    <select aria-label={t("Langue")} value={valeur} onChange={(e) => changer(e.currentTarget.value as Langue)} className="h-full w-full min-w-0 rounded-lg bg-transparent ps-8 pe-1 pt-3 font-semibold">
      {ORDRE.map((l) => (
        <option key={l.id} value={l.id} lang={l.id} className="text-asphalte">
          {l.nom}
        </option>
      ))}
    </select>
    </CadreChoix>
  );
}
