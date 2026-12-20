import { t } from "@/lib/langue";
import { partager } from "@/lib/partage";

export type Lignes = (string | false | 0 | null | undefined)[];

/** « Partager » : le texte n'est écrit qu'au moment où on touche. Les lignes vides sont retirées. */
export default function Partager({ texte, faire, nom, large = false }: { texte?: () => Lignes; faire?: () => void; nom?: string; large?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => (faire ? faire() : partager(texte!().filter(Boolean).join("\n")))}
      className={large
        ? "flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border-2 border-route bg-white px-3 py-2 text-center font-semibold text-route"
        : "inline-flex min-h-11 items-center gap-1.5 text-start font-semibold text-route underline underline-offset-4"}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
      </svg>
      {nom ?? t("Partager")}
    </button>
  );
}
