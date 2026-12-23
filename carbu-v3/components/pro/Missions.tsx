"use client";
// Missions du jour : clients à voir, livraisons, chantiers. Le chef les prépare, le conducteur coche ce qui est fait.
import { useState } from "react";
import Partager from "@/components/Partager";
import { Bloc, Bouton, carte, Choix, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { locale, t as T } from "@/lib/langue";
import { absencesValides } from "@/lib/pro";
import type { Mission, PropsPro } from "@/lib/pro";

const jourIso = (decalage = 0) => new Date(Date.now() + decalage * 86_400_000).toLocaleDateString("sv-SE");
const nomJour = (j: string) =>
  j === jourIso() ? T("Aujourd'hui") : j === jourIso(1) ? T("Demain") : new Date(`${j}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
const itineraire = (adresse: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse)}`;

function Ligne({ m, t, faire, chef }: { m: Mission; chef: boolean } & Pick<PropsPro, "t" | "faire">) {
  const [note, setNote] = useState(m.note);
  const [ouvert, setOuvert] = useState(false);
  const v = t.vehicules.find((x) => x.id === m.vehicule);
  const peut = chef || !m.membre || m.membre === t.moi.id;
  return (
    <li className={`${carte} border-s-8 ${m.fait ? "border-s-gain" : "border-s-signal"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`text-lg font-semibold wrap-anywhere ${m.fait ? "line-through decoration-2" : ""}`}>{[m.heure, m.titre].filter(Boolean).join(" · ")}</h3>
          {m.adresse && <p className="wrap-anywhere">{m.adresse}</p>}
          {m.detail && <p className="whitespace-pre-line text-gris wrap-anywhere">{m.detail}</p>}
          <p className="text-gris">{[chef && (m.nom ?? T("Pour toute l'équipe")), v && nomVehicule(v)].filter(Boolean).join(", ")}</p>
          {m.fait && <p className="font-semibold text-gain">{T("Fait")}{m.note && ` : ${m.note}`}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {m.adresse && <a href={itineraire(m.adresse)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-3xl border border-asphalte px-4 font-semibold">{T("Itinéraire")}</a>}
        {peut && !m.fait && <button type="button" onClick={() => setOuvert(!ouvert)} className="min-h-11 rounded-3xl bg-asphalte px-4 font-semibold text-white">{T("C'est fait")}</button>}
        {peut && m.fait && <button type="button" onClick={() => faire("mission_faite", { p_id: m.id, p_fait: false, p_note: m.note }, T("C'est noté."))} className="min-h-11 rounded-3xl border border-gris/60 px-4 font-semibold">{T("Pas encore fait")}</button>}
        {chef && <button type="button" onClick={() => confirm(T("Supprimer cette mission ?")) && faire("supprimer_mission", { p_id: m.id }, T("Mission supprimée."))} className="min-h-11 px-2 font-semibold underline underline-offset-4">{T("Supprimer")}</button>}
      </div>
      {ouvert && (
        <Formulaire bouton={T("Confirmer")} annuler={() => setOuvert(false)} envoyer={async () => { if (await faire("mission_faite", { p_id: m.id, p_fait: true, p_note: note }, T("Mission faite."))) setOuvert(false); }}>
          <Texte nom={T("Un mot pour le responsable")} placeholder={T("Facultatif : client absent, colis laissé à l'accueil…")} maxLength={300} valeur={note} changer={setNote} />
        </Formulaire>
      )}
    </li>
  );
}

/** Ma journée : les missions d'aujourd'hui et de demain pour moi (ou pour toute l'équipe). */
export function MesMissions({ t, faire }: PropsPro) {
  const miennes = (t.missions ?? []).filter((m) => (!m.membre || m.membre === t.moi.id) && m.jour >= jourIso() && m.jour <= jourIso(1));
  if (miennes.length === 0) return null;
  const reste = miennes.filter((m) => !m.fait && m.jour === jourIso()).length;
  return (
    <Bloc titre={T("Mes missions")} nombre={reste}>
      {[jourIso(), jourIso(1)].map((j) => {
        const l = miennes.filter((m) => m.jour === j);
        return l.length > 0 && (
          <div key={j} className="space-y-2">
            <h3 className="font-semibold first-letter:uppercase">{nomJour(j)}</h3>
            <ul className="space-y-3">{l.map((m) => <Ligne key={m.id} m={m} t={t} faire={faire} chef={false} />)}</ul>
          </div>
        );
      })}
    </Bloc>
  );
}

/** Flotte : le chef prépare les missions des jours à venir. */
export function PlanMissions({ t, faire }: PropsPro) {
  const [jour, setJour] = useState(jourIso());
  const [membre, setMembre] = useState("");
  const [vehicule, setVehicule] = useState("");
  const [titre, setTitre] = useState("");
  const [adresse, setAdresse] = useState("");
  const [heure, setHeure] = useState("");
  const [detail, setDetail] = useState("");
  const missions = t.missions ?? [];
  const jours = [...new Set([jourIso(), ...missions.map((m) => m.jour)])].filter((j) => j >= jourIso(-1)).sort();
  const texteJour = (j: string) => [
    `${T("Missions")} ${nomJour(j)}`,
    ...missions.filter((m) => m.jour === j).map((m) => `${m.fait ? "✓" : "•"} ${[m.heure, m.titre, m.adresse, m.nom].filter(Boolean).join(", ")}`),
  ];
  const chantiers = t.projets.filter((x) => x.actif);
  const semaine = Array.from({ length: 7 }, (_, i) => jourIso(i));
  const absents = (j: string) => absencesValides(t.absences ?? []).filter((a) => a.du <= j && a.au >= j).map((a) => t.membres.find((m) => m.id === a.membre)?.nom).filter(Boolean);
  return (
    <>
      <Bloc titre={T("La semaine de l'équipe")} range ouvert>
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {semaine.map((j) => {
            const l = missions.filter((m) => m.jour === j);
            const a = absents(j);
            return (
              <li key={j} className="px-3 py-2">
                <p className="font-semibold first-letter:uppercase">{nomJour(j)}</p>
                {l.length === 0 && a.length === 0 && <p className="text-sm text-gris">{T("Rien de prévu.")}</p>}
                {l.map((m) => <p key={m.id} className={`text-sm wrap-anywhere ${m.fait ? "text-gris line-through" : ""}`}><b>{m.nom ?? T("Toute l'équipe")}</b> : {[m.heure, m.titre].filter(Boolean).join(", ")}</p>)}
                {a.length > 0 && <p className="text-sm text-perte">{T("Absents : {a}", { a: a.join(", ") })}</p>}
              </li>
            );
          })}
        </ul>
      </Bloc>
      <Bloc titre={T("Nouvelle mission")} range ouvert>
        <Formulaire
          bouton={T("Ajouter la mission")}
          envoyer={async () => {
            if (titre.trim().length < 2) return T("Indiquez le client ou le lieu.");
            if (!jour) return T("Choisissez le jour.");
            const ordre = missions.filter((m) => m.jour === jour).length;
            if (await faire("mission", { p_structure: t.structure.id, p_id: null, p_jour: jour, p_membre: membre || null, p_vehicule: vehicule || null, p_titre: titre, p_adresse: adresse, p_detail: detail, p_heure: heure, p_ordre: ordre }, T("Mission ajoutée."))) {
              setTitre("");
              setAdresse("");
              setDetail("");
              setHeure("");
            }
          }}
        >
          {chantiers.length > 0 && (
            <Choix nom={T("Chantier en cours")} valeur={chantiers.find((x) => x.nom === titre)?.id ?? ""} vide={T("Autre")} options={chantiers.map((x) => [x.id, x.nom])}
              changer={(id) => { const c = chantiers.find((x) => x.id === id); if (c) { setTitre(c.nom); setAdresse(c.adresse ?? ""); } }} />
          )}
          <Texte nom={T("Client, chantier ou lieu")} maxLength={120} valeur={titre} changer={setTitre} />
          <Texte nom={T("Adresse")} placeholder={T("Facultatif : pour l'itinéraire")} maxLength={200} autoComplete="street-address" valeur={adresse} changer={setAdresse} />
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={T("Jour")} type="date" min={jourIso(-1)} valeur={jour} changer={setJour} />
            <Texte nom={T("Heure")} placeholder={T("Facultatif")} maxLength={20} valeur={heure} changer={setHeure} />
          </div>
          <Choix nom={T("Pour qui ?")} valeur={membre} changer={setMembre} vide={T("Toute l'équipe")} options={t.membres.map((m) => [m.id, m.nom])} />
          <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Non précisé")} options={t.vehicules.map((v) => [v.id, nomVehicule(v)])} />
          <Texte nom={T("Ce qu'il faut faire")} placeholder={T("Facultatif : colis, code de la porte, matériel…")} maxLength={500} valeur={detail} changer={setDetail} />
        </Formulaire>
      </Bloc>
      {jours.map((j) => {
        const l = missions.filter((m) => m.jour === j);
        const faites = l.filter((m) => m.fait).length;
        return (
          <Bloc key={j} titre={`${nomJour(j)}${l.length ? ` (${faites}/${l.length})` : ""}`} range ouvert={j === jourIso()}>
            {l.length === 0 ? <p className="text-gris">{T("Aucune mission ce jour-là.")}</p> : <ul className="space-y-3">{l.map((m) => <Ligne key={m.id} m={m} t={t} faire={faire} chef />)}</ul>}
            {l.length > 0 && <Partager texte={() => texteJour(j)} nom={T("Envoyer la liste")} />}
          </Bloc>
        );
      })}
      <Bouton style="clair" onClick={() => setJour(jourIso(1))}>{T("Préparer demain")}</Bouton>
    </>
  );
}
