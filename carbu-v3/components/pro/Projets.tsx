"use client";

import { useState } from "react";
import { Bloc, Bouton, carte, Choix, Formulaire, Texte } from "@/components/pro/ui";
import type { PropsPro, Tableau } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";
import { t as T } from "@/lib/langue";

/** Le dernier chantier choisi est proposé d'office ; rien ne s'affiche si l'entreprise n'en a pas. */
export function useProjet(t: Tableau, depart?: string | null): [string | null, React.ReactNode, () => void] {
  const actifs = t.projets.filter((p) => p.actif);
  const [dernier, setDernier] = useStocke<string>("pro-projet", "");
  const [choisi, setChoisi] = useState<string | null>(null);
  const voulu = choisi ?? depart ?? dernier;
  const projet = actifs.some((p) => p.id === voulu) ? voulu : "";
  return [
    projet || null,
    actifs.length > 0 && <Choix nom={T("Chantier, client ou tournée (facultatif)")} valeur={projet} changer={setChoisi} vide={T("Aucun")} options={actifs.map((p) => [p.id, p.nom])} />,
    () => setDernier(projet),
  ];
}

export default function Projets({ t, faire }: PropsPro) {
  const [nom, setNom] = useState("");
  const [termines, setTermines] = useState(false);
  const liste = t.projets.filter((p) => p.actif || termines);
  return (
    <Bloc titre={T("Chantiers, clients et tournées")} range nombre={liste.length}>
      <p>{T("Chacun peut en choisir un en prenant un véhicule ou en notant un plein. Vous voyez ensuite ce que coûte chaque chantier, dans Tickets.")}</p>
      {liste.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {liste.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-1">
              <span className={`min-w-0 wrap-anywhere ${p.actif ? "font-semibold" : "text-gris"}`}>{p.nom}</span>
              <button
                type="button"
                className="h-11 shrink-0 font-semibold underline underline-offset-4"
                onClick={() => faire("projet", { p_structure: t.structure.id, p_id: p.id, p_nom: p.nom, p_actif: !p.actif }, p.actif ? T("Terminé. Les coûts restent enregistrés.") : T("De nouveau actif."))}
              >
                {p.actif ? T("Terminer") : T("Rouvrir")}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={carte}>
        <Formulaire
          bouton={T("Ajouter")}
          envoyer={async () => {
            if (nom.trim().length < 2) return T("Donnez un nom au chantier, au client ou à la tournée.");
            if (await faire("projet", { p_structure: t.structure.id, p_id: null, p_nom: nom, p_actif: true }, T("Ajouté."))) setNom("");
          }}
        >
          <Texte nom={T("Nom du chantier, du client ou de la tournée")} maxLength={120} valeur={nom} changer={setNom} />
        </Formulaire>
      </div>
      {t.projets.some((p) => !p.actif) && <Bouton style="clair" onClick={() => setTermines(!termines)}>{termines ? T("Cacher les chantiers terminés") : T("Voir les chantiers terminés")}</Bouton>}
    </Bloc>
  );
}
