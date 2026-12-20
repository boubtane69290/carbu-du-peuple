"use client";

import Tiroir from "@/components/Tiroir";
import { useState } from "react";
import config from "@/data/config.json";
import { t } from "@/lib/langue";
import { exporterDonnees, importerDonnees } from "@/lib/stockage";

/** Copie des données du téléphone dans un fichier, pour changer d'appareil sans créer de compte. */
export default function Sauvegarde() {
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);

  function sauver() {
    const url = URL.createObjectURL(new Blob([exporterDonnees()], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${config.nom.toLowerCase()}-sauvegarde-${new Date().toLocaleDateString("sv-SE")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage({ texte: t("Fichier créé. Gardez-le, ou envoyez-le à votre nouveau téléphone."), erreur: false });
  }

  return (
    <Tiroir titre={t("Changer de téléphone")}>
      <p className="mt-1">{t("Enregistrez vos favoris, votre carnet, vos dépenses et vos rappels dans un fichier, puis ouvrez ce fichier sur l'autre téléphone.")}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button type="button" onClick={sauver} className="min-h-12 rounded-lg bg-route px-3 font-semibold text-white">{t("Sauvegarder")}</button>
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-gris/60 bg-white px-3 font-semibold focus-within:outline-3 focus-within:outline-route">
          {t("Restaurer")}
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const champ = e.currentTarget;
              const fichier = champ.files?.[0];
              if (!fichier) return;
              const texte = await fichier.text().catch(() => "");
              champ.value = "";
              if (!confirm(t("Remplacer les données de ce téléphone par celles du fichier ?"))) return;
              const ok = importerDonnees(texte);
              setMessage(ok ? { texte: t("Vos données sont restaurées."), erreur: false } : { texte: t("Ce fichier n'est pas une sauvegarde {app}.", { app: config.nom }), erreur: true });
            }}
          />
        </label>
      </div>
      <p role="status" className={`mt-2 font-semibold ${message?.erreur ? "text-perte" : "text-gain"}`}>{message?.texte}</p>
    </Tiroir>
  );
}
