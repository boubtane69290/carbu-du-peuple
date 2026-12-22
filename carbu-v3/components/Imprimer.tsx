"use client";

import { t as T } from "@/lib/langue";

/** Imprimer ou enregistrer la page en PDF. */
export default function Imprimer() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-12 w-full rounded-3xl bg-asphalte px-4 font-semibold text-white print:hidden">
      {T("Imprimer ou enregistrer en PDF")}
    </button>
  );
}
