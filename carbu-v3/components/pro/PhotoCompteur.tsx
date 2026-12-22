"use client";
// Une photo du compteur remplit le kilométrage. La lecture se fait sur le téléphone ; la photo n'est pas gardée.
import { useState } from "react";
import { ChoisirFichier } from "@/components/pro/Fichiers";
import { preparerImage } from "@/lib/fichier-releve";
import { lireCompteur } from "@/lib/lecture";
import { t as T } from "@/lib/langue";

export default function PhotoCompteur({ dernier, lu }: { dernier: number; lu: (km: number) => void }) {
  const [etat, setEtat] = useState<"" | "attente" | "lu" | "rien">("");
  return (
    <div>
      <ChoisirFichier
        camera
        className="min-h-11 rounded-3xl border border-route bg-white px-4 text-route"
        choisi={async (f) => {
          setEtat("attente");
          try {
            const km = await lireCompteur(await preparerImage(f), dernier);
            if (km === undefined) return setEtat("rien");
            lu(km);
            setEtat("lu");
          } catch {
            setEtat("rien");
          }
        }}
      >
        {etat === "attente" ? T("Lecture en cours…") : T("Photographier le compteur")}
      </ChoisirFichier>
      {etat === "lu" && <p role="status" className="mt-1 font-semibold text-gain">{T("Kilométrage lu. Vérifiez-le avant de confirmer.")}</p>}
      {etat === "rien" && <p role="status" className="mt-1 text-perte">{T("Le compteur n'a pas pu être lu. Écrivez le kilométrage.")}</p>}
    </div>
  );
}
