"use client";

import { useState } from "react";
import { Bloc, Bouton, Choix, dateHeure, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import type { PropsPro } from "@/lib/pro";
import { locale, t as T } from "@/lib/langue";

const jourDe = (d: Date) => d.toLocaleDateString("sv-SE");
const decaler = (jour: string, n: number) => {
  const d = new Date(`${jour}T12:00`);
  d.setDate(d.getDate() + n);
  return jourDe(d);
};
const heure = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });

/** Qui a quoi, un jour donné : chaque véhicule est libre, pris ou réservé. */
export default function Planning({ t, faire }: PropsPro) {
  const aujourdhui = jourDe(new Date());
  const [jour, setJour] = useState(aujourdhui);
  const [ouvert, setOuvert] = useState("");
  const [membre, setMembre] = useState("");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [a, b] = [Date.parse(`${jour}T00:00`), Date.parse(`${decaler(jour, 1)}T00:00`)];
  const bouton = "h-11 rounded-lg border border-gris/60 bg-white px-3 font-semibold disabled:opacity-50";

  return (
    <Bloc titre={T("Planning")}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={bouton} disabled={jour <= aujourdhui} onClick={() => setJour(decaler(jour, -1))}>{T("Précédent")}</button>
        <p className="text-center font-semibold first-letter:uppercase" aria-live="polite">
          {jour === aujourdhui ? T("Aujourd'hui") : new Date(`${jour}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <button type="button" className={bouton} onClick={() => setJour(decaler(jour, 1))}>{T("Suivant")}</button>
      </div>
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {t.vehicules.map((v) => {
          const du = t.reservations.filter((r) => r.vehicule === v.id && Date.parse(r.debut) < b && Date.parse(r.fin) > a);
          const pris = jour === aujourdhui && v.trajet;
          return (
            <li key={v.id} className="space-y-2 px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold">{nomVehicule(v)}</h3>
                  {pris && <p>{T("Pris par {a}", { a: v.trajet!.nom })}</p>}
                  {!pris && du.length === 0 && <p className="text-gain">{T("Libre")}</p>}
                </div>
                {ouvert !== v.id && (
                  <button
                    type="button"
                    className="h-11 shrink-0 font-semibold underline underline-offset-4"
                    onClick={() => {
                      setOuvert(v.id);
                      setDebut(`${jour}T08:00`);
                      setFin(`${jour}T18:00`);
                    }}
                  >{T("Réserver")}</button>
                )}
              </div>
              {du.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-x-3">
                  <p>
                    {Date.parse(r.debut) <= a ? T("Depuis le matin") : heure(r.debut)} – {Date.parse(r.fin) >= b ? T("fin de journée") : heure(r.fin)} : <strong className="font-semibold">{r.nom}</strong>
                    {r.statut === "demandee" && <span className="ms-2 rounded-full bg-signal px-2 text-sm font-semibold">{T("Demande")}</span>}
                  </p>
                  {r.statut === "demandee" && (
                    <span className="flex gap-3">
                      <button type="button" className="h-11 font-semibold text-gain underline underline-offset-4" onClick={() => faire("repondre_reservation", { p_reservation: r.id, p_accepte: true }, T("Réservation acceptée."))}>{T("Accepter")}</button>
                      <button type="button" className="h-11 font-semibold text-perte underline underline-offset-4" onClick={() => faire("repondre_reservation", { p_reservation: r.id, p_accepte: false }, T("Demande refusée."))}>{T("Refuser")}</button>
                    </span>
                  )}
                  <button type="button" className="h-11 shrink-0 font-semibold text-perte underline underline-offset-4" onClick={() => confirm(T("Annuler la réservation de {a}, du {b} au {c} ?", { a: r.nom, b: dateHeure(r.debut), c: dateHeure(r.fin) })) && faire("annuler_reservation", { p_reservation: r.id }, T("Réservation annulée."))}>{T("Annuler")}</button>
                </div>
              ))}
              {ouvert === v.id && (
                <Formulaire
                  bouton={T("Réserver ce véhicule")}
                  annuler={() => setOuvert("")}
                  envoyer={async () => {
                    if (!membre) return T("Choisissez la personne.");
                    if (!debut || !fin) return T("Indiquez le début et la fin.");
                    if (fin <= debut) return T("La fin doit être après le début.");
                    if (await faire("reserver", { p_vehicule: v.id, p_membre: membre, p_debut: new Date(debut).toISOString(), p_fin: new Date(fin).toISOString() }, T("Véhicule réservé."))) setOuvert("");
                  }}
                >
                  <Choix nom={T("Pour")} valeur={membre} changer={setMembre} vide={T("Choisir")} options={t.membres.map((m) => [m.id, m.nom])} />
                  <Texte nom={T("Début")} type="datetime-local" valeur={debut} changer={setDebut} />
                  <Texte nom={T("Fin")} type="datetime-local" valeur={fin} changer={setFin} />
                </Formulaire>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-gris">{T("Pendant une réservation, seule la personne prévue peut prendre le véhicule. Vous pouvez toujours l'attribuer vous-même.")}</p>
      {jour !== aujourdhui && <Bouton style="clair" onClick={() => setJour(aujourdhui)}>{T("Revenir à aujourd'hui")}</Bouton>}
    </Bloc>
  );
}
