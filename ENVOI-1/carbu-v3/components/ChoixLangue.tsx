import { type Langue, LANGUES, t } from "@/lib/langue";

export default function ChoixLangue({ valeur, changer, style }: { valeur: Langue; changer: (l: Langue) => void; style: string }) {
  return (
    <select aria-label={t("Langue")} value={valeur} onChange={(e) => changer(e.currentTarget.value as Langue)} className={`h-11 rounded-lg px-2 font-semibold ${style}`}>
      {LANGUES.map((l) => (
        <option key={l.id} value={l.id} lang={l.id} className="text-asphalte">
          {l.nom}
        </option>
      ))}
    </select>
  );
}
