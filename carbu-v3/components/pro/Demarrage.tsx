"use client";
// Pour un nouveau responsable : les 4 premières choses à faire, cochées toutes seules quand elles sont faites.
import { suivre, type Onglet } from "@/components/pro/Menu";
import { Bloc } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import type { Tableau } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";

export function PourBienDemarrer({ t, aller }: { t: Tableau; aller: (o: Onglet) => void }) {
  const [cache, setCache] = useStocke<boolean>(`fx-demarrage-${t.structure.id}`, false);
  const f = t.facturation ?? {};
  const etapes: { fait: boolean; texte: string; onglet: Onglet; chemin: string[]; facultatif?: boolean }[] = [
    { fait: t.vehicules.length > 0, texte: "Ajouter votre véhicule", onglet: "gestion", chemin: ["Véhicules|Ajouter un véhicule"] },
    { fait: !!(f.adresse && (f.siren || f.siret)), texte: "Remplir vos informations (nom, adresse, SIREN)", onglet: "devis", chemin: [] },
    { fait: (t.clients ?? []).length > 0, texte: "Ajouter votre premier client", onglet: "gestion", chemin: ["Clients"] },
    { fait: (t.ventes ?? []).length > 0, texte: "Faire votre premier devis", onglet: "devis", chemin: [] },
    { fait: t.membres.length > 1, texte: "Inviter un apprenti ou un salarié", onglet: "gestion", chemin: ["Équipe"], facultatif: true },
  ];
  const restent = etapes.filter((e) => !e.fait && !e.facultatif).length;
  if (cache || t.moi.role !== "patron" || restent === 0) return null;
  return (
    <Bloc titre={T("Pour bien démarrer")} nombre={restent}>
      <ol className="space-y-2">
        {etapes.map((e) => (
          <li key={e.texte}>
            <button type="button" disabled={e.fait} onClick={() => { aller(e.onglet); if (e.chemin.length) void suivre(e.chemin); }}
              className={`flex min-h-12 w-full items-center gap-3 rounded-lg border-2 px-3 text-start font-semibold ${e.fait ? "border-transparent bg-brume text-gris line-through" : "border-asphalte bg-white"}`}>
              <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full ${e.fait ? "bg-gain text-white" : "border-2 border-asphalte"}`}>{e.fait ? "✓" : ""}</span>
              <span>{T(e.texte)}{e.facultatif && <span className="font-normal text-gris"> ({T("facultatif")})</span>}</span>
              <span className="sr-only">{e.fait ? T("fait") : ""}</span>
            </button>
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => setCache(true)} className="min-h-11 text-sm underline underline-offset-4">{T("Masquer cette liste")}</button>
    </Bloc>
  );
}
