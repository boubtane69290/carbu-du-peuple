"use client";
// Coin recherche : un véhicule par son modèle, sa plaque, son carburant, son état, son dépôt, son conducteur…
import { useState } from "react";
import { Texte } from "@/components/pro/ui";
import { correspond } from "@/lib/chercher";
import { serveur as S, t as T } from "@/lib/langue";
import { etatVehicule } from "@/lib/parc";
import { type Tableau, TYPES, type Vehicule } from "@/lib/pro";

const ORDRE = ["Disponible", "En panne", "Hors service", "En révision", "Réservé", "En tournée", "En pause"];

/** `parmi` : les véhicules de la liste. Renvoie ceux qui correspondent, et le bloc de recherche à afficher au-dessus. */
export function useChercherVehicule(t: Tableau, parmi: Vehicule[]) {
  const [texte, setTexte] = useState("");
  const [etat, setEtat] = useState("");
  const nomEtat = (v: Vehicule) => etatVehicule(v, t).nom;
  const trouve = (v: Vehicule) =>
    correspond(texte, v.plaque, [
      v.nom, TYPES[v.type], S(v.carburant), v.carburant2 && S(v.carburant2), T(nomEtat(v)), v.lieu && S(v.lieu), v.note, v.hs?.texte, v.trajet?.nom,
      t.depots.find((d) => d.id === v.depot)?.nom, ...(v.equipements ?? []).map((e) => T(e)),
    ]);
  const etats = ORDRE.filter((e) => parmi.some((v) => nomEtat(v) === e));
  const choisi = etats.includes(etat) ? etat : ""; // l'état choisi peut disparaître après une action
  const liste = parmi.filter((v) => trouve(v) && (!choisi || nomEtat(v) === choisi));
  const ailleurs = texte.trim() ? t.vehicules.filter((v) => !parmi.includes(v) && trouve(v)) : [];
  const actif = !!texte.trim() || !!choisi;
  const pastille = (valeur: string, nom: string, nombre: number) => (
    <button key={valeur} type="button" aria-pressed={choisi === valeur} onClick={() => setEtat(valeur)} className={`min-h-11 rounded-full border px-4 font-semibold ${choisi === valeur ? "border-asphalte bg-asphalte text-white" : "border-gris/60 bg-white"}`}>
      {nom} ({nombre})
    </button>
  );
  const recherche = t.vehicules.length > 1 && (
    <div className="space-y-3" role="search">
      <Texte nom={T("Chercher un véhicule")} placeholder={T("Modèle, plaque, carburant…")} type="search" enterKeyHint="search" valeur={texte} changer={setTexte} />
      {etats.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {pastille("", T("Tous"), parmi.length)}
          {etats.map((e) => pastille(e, T(e), parmi.filter((v) => nomEtat(v) === e).length))}
        </div>
      )}
      <div role="status">
        {actif && liste.length === 0 && ailleurs.length === 0 && <p className="font-semibold">{T("Aucun véhicule ne correspond.")}</p>}
        {ailleurs.map((v) => (
          <p key={v.id} className="border-s-4 border-s-route ps-3">
            <strong className="font-semibold">{v.nom ? `${v.nom} (${v.plaque})` : v.plaque}</strong> : {[T(nomEtat(v)), v.trajet?.nom].filter(Boolean).join(", ")}
          </p>
        ))}
      </div>
      {actif && (
        <button type="button" onClick={() => { setTexte(""); setEtat(""); }} className="min-h-11 font-semibold underline underline-offset-4">{T("Effacer la recherche")}</button>
      )}
    </div>
  );
  return [liste, recherche] as const;
}
