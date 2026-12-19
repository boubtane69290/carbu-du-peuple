"use client";

import { useState } from "react";
import { Comparer } from "@/components/pro/Fichiers";
import { Bloc, Bouton, carte, Choix, dateHeure, enKmPro, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { base, type PropsPro } from "@/lib/pro";
import { t as T } from "@/lib/langue";

interface Etat {
  id: string;
  nom: string;
  debut: string;
  fin: string | null;
  km_debut: number;
  km_fin: number | null;
  lieu: string;
  litige: string | null;
  motif: string;
  photos: { id: string; moment: "prise" | "retour"; vue: string }[];
}

function Ligne({ e, faire, recharger }: { e: Etat; faire: PropsPro["faire"]; recharger: () => Promise<void> }) {
  const [ouvert, setOuvert] = useState(false);
  const [motif, setMotif] = useState("");
  const changer = async (ouvrir: boolean) => {
    if (await faire("litige", { p_attribution: e.id, p_ouvert: ouvrir, p_motif: motif }, ouvrir ? T("Litige ouvert. Les photos sont gardées.") : T("Litige fermé."))) {
      setOuvert(false);
      await recharger().catch(() => {});
    }
  };
  return (
    <li className={`${carte} ${e.litige ? "border-s-8 border-s-perte" : ""}`}>
      <div>
        <h3 className="text-lg font-semibold">{e.nom}</h3>
        <p className="text-gris">
          {dateHeure(e.debut)}, {enKmPro(e.km_debut)}
          {e.fin ? T(", rendu {a}, {b}", { a: dateHeure(e.fin), b: enKmPro(e.km_fin!) }) : T(", en cours")}
          {e.lieu && `, ${e.lieu}`}
        </p>
        {e.litige && <p className="font-semibold text-perte">{T("Litige : {a}", { a: e.motif })}</p>}
      </div>
      <Comparer photos={e.photos} />
      {e.litige ? (
        <Bouton style="clair" onClick={() => confirm(T("Fermer ce litige ? Les photos de plus de 30 jours seront effacées.")) && changer(false)}>{T("Fermer le litige")}</Bouton>
      ) : ouvert ? (
        <Formulaire
          bouton={T("Ouvrir le litige")}
          annuler={() => setOuvert(false)}
          envoyer={async () => {
            if (motif.trim().length < 2) return T("Indiquez la raison du litige.");
            await changer(true);
          }}
        >
          <Texte nom={T("Que s'est-il passé ?")} placeholder={T("Rayure sur l'aile gauche")} maxLength={300} valeur={motif} changer={setMotif} />
        </Formulaire>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Signaler un litige")}</Bouton>
      )}
    </li>
  );
}

/** Photos à la prise et au retour, avec les litiges en premier. */
export default function Etats({ t, faire }: PropsPro) {
  const [vehicule, setVehicule] = useState("");
  const [liste, setListe] = useState<Etat[] | null>(null);
  const charger = async (id: string) => setListe(await base<Etat[]>("etats", { p_structure: t.structure.id, p_vehicule: id }));
  return (
    <Bloc titre={T("État des lieux")}>
      <p>{T("Comparez les photos à la prise et au retour. Elles sont effacées après 30 jours, sauf pendant un litige.")}</p>
      {t.vehicules.every((v) => v.etat === "non") && <p>{T("Pour demander des photos aux conducteurs, modifiez un véhicule dans Gestion.")}</p>}
      <div className={carte}>
        <Formulaire
          bouton={T("Voir les trajets")}
          envoyer={async () => {
            if (!vehicule) return T("Choisissez le véhicule.");
            await charger(vehicule);
          }}
        >
          <Choix
            nom={T("Véhicule")}
            valeur={vehicule}
            vide={T("Choisir")}
            options={t.vehicules.map((v) => [v.id, nomVehicule(v)])}
            changer={(id) => {
              setVehicule(id);
              setListe(null);
            }}
          />
        </Formulaire>
      </div>
      {liste?.length === 0 && <p>{T("Aucun trajet pour ce véhicule.")}</p>}
      {liste && liste.length > 0 && (
        <ul className="space-y-3">
          {liste.map((e) => (
            <Ligne key={e.id} e={e} faire={faire} recharger={() => charger(vehicule)} />
          ))}
        </ul>
      )}
    </Bloc>
  );
}
