"use client";
// Un membre de l'équipe demande un véhicule pour plus tard. Le responsable accepte ou refuse, et la personne reçoit la réponse.
import { useState } from "react";
import { Bloc, Bouton, carte, Choix, dateHeure, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import type { PropsPro } from "@/lib/pro";

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export default function MesReservations({ t, faire, droit }: PropsPro) {
  const [ouvert, setOuvert] = useState(false);
  const demain = new Date(Date.now() + 86_400_000);
  const [vehicule, setVehicule] = useState("");
  const [debut, setDebut] = useState(local(new Date(demain.setHours(8, 0, 0, 0))));
  const [fin, setFin] = useState(local(new Date(demain.setHours(18, 0, 0, 0))));
  const [motif, setMotif] = useState("");
  const miennes = t.reservations.filter((r) => r.pour_moi);
  const chef = droit("trajets");
  const nom = (id: string) => {
    const v = t.vehicules.find((x) => x.id === id);
    return v ? nomVehicule(v) : "";
  };
  return (
    <Bloc titre={T("Mes réservations")} range={miennes.length === 0} nombre={miennes.length}>
      {miennes.length > 0 && (
        <ul className="space-y-2">
          {miennes.map((r) => (
            <li key={r.id} className={`${carte} border-s-8 ${r.statut === "demandee" ? "border-s-signal" : "border-s-gain"}`}>
              <p className="font-semibold">{nom(r.vehicule)}</p>
              <p>{T("Du {a} au {b}", { a: dateHeure(r.debut), b: dateHeure(r.fin) })}</p>
              {r.motif && <p className="text-gris">{r.motif}</p>}
              <p className={`font-semibold ${r.statut === "demandee" ? "" : "text-gain"}`}>{r.statut === "demandee" ? T("En attente de réponse") : T("Acceptée")}</p>
              <button type="button" onClick={() => confirm(T("Annuler cette réservation ?")) && faire("annuler_reservation", { p_reservation: r.id }, T("Réservation annulée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Annuler")}</button>
            </li>
          ))}
        </ul>
      )}
      {ouvert ? (
        <div className={carte}>
          <Formulaire
            bouton={chef ? T("Réserver ce véhicule") : T("Envoyer la demande")}
            annuler={() => setOuvert(false)}
            envoyer={async () => {
              if (!vehicule) return T("Choisissez le véhicule.");
              if (!debut || !fin) return T("Indiquez le début et la fin.");
              if (fin <= debut) return T("La fin doit être après le début.");
              if (await faire("demander_reservation", { p_vehicule: vehicule, p_debut: new Date(debut).toISOString(), p_fin: new Date(fin).toISOString(), p_motif: motif }, chef ? T("Véhicule réservé.") : T("Demande envoyée à votre responsable."))) setOuvert(false);
            }}
          >
            <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={t.vehicules.filter((v) => v.statut !== "hors_service").map((v) => [v.id, nomVehicule(v)])} />
            <Texte nom={T("Début")} type="datetime-local" valeur={debut} changer={setDebut} />
            <Texte nom={T("Fin")} type="datetime-local" valeur={fin} changer={setFin} />
            <Texte nom={T("Pour quoi ?")} placeholder={T("Facultatif : chantier Dupont, livraison à Lyon…")} maxLength={200} valeur={motif} changer={setMotif} />
            {!chef && <p className="text-sm text-gris">{T("Votre responsable reçoit la demande. Le véhicule est à vous seulement quand il accepte.")}</p>}
          </Formulaire>
        </div>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Demander un véhicule pour plus tard")}</Bouton>
      )}
    </Bloc>
  );
}
