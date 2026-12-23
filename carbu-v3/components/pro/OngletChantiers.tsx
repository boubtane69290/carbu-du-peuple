"use client";
// Un seul endroit pour les chantiers : les créer, les voir, y travailler, et le planning de l'équipe.
import { useState } from "react";
import Chantiers from "@/components/pro/Chantiers";
import { PlanMissions } from "@/components/pro/Missions";
import Projets from "@/components/pro/Projets";
import { SousOnglets } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import type { PropsPro } from "@/lib/pro";

export default function OngletChantiers(p: PropsPro & { aller: () => void }) {
  const chef = p.droit("trajets") || p.droit("equipe") || p.droit("comptabilite");
  const [vue, setVue] = useState<"chantiers" | "planning">(() => {
    try { const v = sessionStorage.getItem("fx-chantiers-vue"); sessionStorage.removeItem("fx-chantiers-vue"); return v === "planning" ? "planning" : "chantiers"; } catch { return "chantiers"; }
  });
  return (
    <div className="space-y-4">
      {p.droit("trajets") && <SousOnglets nom={T("Chantiers")} valeur={vue} changer={setVue} choix={[["chantiers", T("Chantiers")], ["planning", T("Planning de l'équipe")]]} />}
      {vue === "chantiers" && (
        <>
          <Chantiers {...p} aller={p.aller} />
          {chef && <Projets {...p} />}
        </>
      )}
      {vue === "planning" && p.droit("trajets") && <PlanMissions {...p} />}
    </div>
  );
}
