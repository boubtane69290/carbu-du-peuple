"use client";

import { useEffect, useState } from "react";
import { t } from "@/lib/langue";
import type { Brouillon } from "@/components/Carnet";
import Recherche from "@/components/Recherche";
import Trajet from "@/components/Trajet";

const MODES = [
  { id: "autour", nom: "Autour de moi" },
  { id: "trajet", nom: "Sur mon trajet" },
] as const;

export default function Stations({ noterPlein }: { noterPlein: (b: Brouillon) => void }) {
  const [mode, setMode] = useState<(typeof MODES)[number]["id"]>("autour");
  useEffect(() => {
    if (location.hash === "#trajet" || location.hash === "#cout") setMode("trajet");
  }, []);
  return (
    <>
      <div role="group" aria-label={t("Type de recherche")} className="mx-4 mb-4 flex gap-1 rounded-full bg-asphalte/7 p-1">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`min-h-11 min-w-0 flex-1 rounded-full px-2 text-lg leading-tight ${mode === m.id ? "bg-white font-extrabold shadow-sm" : ""}`}
          >
            {t(m.nom)}
          </button>
        ))}
      </div>
      {/* Les deux restent montées : on retrouve chaque liste en changeant de mode. */}
      <div hidden={mode !== "autour"}>
        <Recherche noterPlein={noterPlein} />
      </div>
      <div hidden={mode !== "trajet"}>
        <Trajet noterPlein={noterPlein} />
      </div>
    </>
  );
}
