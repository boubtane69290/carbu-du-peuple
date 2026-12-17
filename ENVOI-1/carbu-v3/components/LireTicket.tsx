"use client";

import { useState } from "react";
import { t } from "@/lib/langue";
import { lireTicket, type TicketLu } from "@/lib/lecture";
import { compresser } from "@/lib/photo";

/** Remplit un formulaire à partir de la photo d'un ticket. La personne vérifie toujours avant d'enregistrer. */
export default function LireTicket({ lu }: { lu: (r: TicketLu) => void }) {
  const [etat, setEtat] = useState<"" | "attente" | "lu" | "rien" | "panne">("");
  return (
    <div>
      <label className={`flex min-h-12 cursor-pointer items-center justify-center rounded-lg border-2 border-route bg-white px-4 text-center font-semibold text-route focus-within:outline-3 focus-within:outline-signal ${etat === "attente" ? "opacity-60" : ""}`}>
        {etat === "attente" ? t("Lecture du ticket…") : t("Remplir avec une photo du ticket")}
        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={etat === "attente"}
          onChange={async (e) => {
            const champ = e.currentTarget;
            const fichier = champ.files?.[0];
            if (!fichier) return;
            setEtat("attente");
            try {
              const r = await lireTicket(await compresser(fichier));
              const utile = r.litres !== undefined || r.montant !== undefined;
              if (utile) lu(r);
              setEtat(utile ? "lu" : "rien");
            } catch {
              setEtat("panne");
            }
            champ.value = "";
          }}
        />
      </label>
      <p role="status" className={`mt-1 ${etat === "lu" ? "font-semibold text-gain" : etat === "rien" || etat === "panne" ? "text-perte" : "text-sm text-gris"}`}>
        {etat === "attente"
          ? t("Cela peut prendre une minute la première fois.")
          : etat === "lu"
            ? t("Ticket lu. Vérifiez chaque chiffre avant d'enregistrer.")
            : etat === "rien"
              ? t("Le ticket n'a pas pu être lu. Posez-le à plat, bien éclairé, ou remplissez à la main.")
              : etat === "panne"
                ? t("La lecture n'est pas disponible en ce moment. Remplissez à la main.")
                : t("La photo est lue sur votre téléphone. Elle n'est envoyée à personne.")}
      </p>
    </div>
  );
}
