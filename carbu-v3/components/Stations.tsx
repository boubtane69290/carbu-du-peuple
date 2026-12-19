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
      <div role="group" aria-label={t("Type de recherche")} className="flex bg-route px-4 pb-4">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`h-12 flex-1 border-b-4 text-lg text-white ${mode === m.id ? "border-signal font-extrabold" : "border-white/30"}`}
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
