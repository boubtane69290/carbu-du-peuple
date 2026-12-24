"use client";
// Missions du jour : clients à voir, livraisons, chantiers. Le chef les prépare, le conducteur coche ce qui est fait.
import { RendezVousEnLigne } from "@/components/pro/Rdv27";
import { APrevoirChezClient } from "@/components/pro/Fidelite21";
import { useState } from "react";
import { CarteJour } from "@/components/pro/CarteJour54";
import { AvantDePartir, noteAvecCoches } from "@/components/pro/Fin38";
import { telechargerAgenda, versAgenda } from "@/lib/agenda";
import { PrevenirClient } from "@/components/pro/Prevenir31";
import { telValable } from "@/lib/contact";
import Partager from "@/components/Partager";
import { Bloc, Bouton, carte, Choix, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { locale, t as T } from "@/lib/langue";
import { absencesValides, affiche } from "@/lib/pro";
import { cache } from "@/components/pro/Roles18";
import type { Mission, PropsPro } from "@/lib/pro";

const jourIso = (decalage = 0) => new Date(Date.now() + decalage * 86_400_000).toLocaleDateString("sv-SE");
const nomJour = (j: string) =>
  j === jourIso() ? T("Aujourd'hui") : j === jourIso(1) ? T("Demain") : new Date(`${j}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
const itineraire = (adresse: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse)}`;
/** La tournée du jour dans l'ordre, au départ de là où on est : une seule carte avec tous les arrêts. */
const parHeure = (a: Mission, b: Mission) => (a.heure || "99").localeCompare(b.heure || "99") || a.ordre - b.ordre;
export const tournee = (l: Mission[]) => {
  const arrets = [...l].filter((m) => !m.fait && m.adresse.trim()).sort(parHeure).map((m) => m.adresse.trim());
  return arrets.length ? `https://www.google.com/maps/dir//${arrets.map((a) => encodeURIComponent(a)).join("/")}` : "";
};
function LienTournee({ l }: { l: Mission[] }) {
  const url = tournee(l);
  const n = l.filter((m) => !m.fait && m.adresse.trim()).length;
  return url ? <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-3xl bg-route px-4 font-semibold text-white">{T("Carte et itinéraire de la journée ({a} arrêts)", { a: n })}</a> : null;
}

function Ligne({ m, t, faire, chef, facturer = false }: { m: Mission; chef: boolean; facturer?: boolean } & Pick<PropsPro, "t" | "faire">) {
  const [note, setNote] = useState(m.note);
  const [coches, setCoches] = useState<string[]>([]);
  const [ouvert, setOuvert] = useState(false);
  const [prevenir, setPrevenir] = useState(false);
  const telClient = (t.clients ?? []).find((x) => x.id === m.client)?.telephone;
  const v = t.vehicules.find((x) => x.id === m.vehicule);
  const peut = chef || !m.membre || m.membre === t.moi.id;
  return (
    <li className={`${carte} border-s-8 ${m.fait ? "border-s-gain" : "border-s-signal"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`text-lg font-semibold wrap-anywhere ${m.fait ? "line-through decoration-2" : ""}`}>{[m.heure, m.titre].filter(Boolean).join(" · ")}</h3>
          {m.adresse && <p className="wrap-anywhere">{m.adresse}</p>}
          {m.detail && <p className="whitespace-pre-line text-gris wrap-anywhere">{m.detail}</p>}
          <APrevoirChezClient pref={m.client_pref} />
          <p className="text-gris">{[chef && (m.nom ?? T("Pour toute l'équipe")), v && nomVehicule(v)].filter(Boolean).join(", ")}</p>
          {m.fait && <p className="font-semibold text-gain">{T("Fait")}{m.note && ` : ${m.note}`}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {m.adresse && <a href={itineraire(m.adresse)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-3xl border border-asphalte px-4 font-semibold">{T("Itinéraire")}</a>}
        {peut && !m.fait && <button type="button" onClick={() => setOuvert(!ouvert)} className="min-h-11 rounded-3xl bg-asphalte px-4 font-semibold text-white">{T("C'est fait")}</button>}
        {facturer && m.client && <button type="button" onClick={() => versVentes(t, m, m.fait ? "facture" : "devis")} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">{m.fait ? T("Faire la facture") : T("Faire un devis")}</button>}
        {telValable(telClient ?? "") && <button type="button" aria-expanded={prevenir} onClick={() => setPrevenir(!prevenir)} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">{T("Prévenir le client")}</button>}
        {peut && m.fait && <button type="button" onClick={() => faire("mission_faite", { p_id: m.id, p_fait: false, p_note: m.note }, T("C'est noté."))} className="min-h-11 rounded-3xl border border-gris/60 px-4 font-semibold">{T("Pas encore fait")}</button>}
        {chef && <button type="button" onClick={() => confirm(T("Supprimer cette mission ?")) && faire("supprimer_mission", { p_id: m.id }, T("Mission supprimée."))} className="min-h-11 px-2 font-semibold underline underline-offset-4">{T("Supprimer")}</button>}
      </div>
      {prevenir && <PrevenirClient t={t} m={m} />}
      {ouvert && (
        <Formulaire bouton={T("Confirmer")} annuler={() => setOuvert(false)} envoyer={async () => { if (await faire("mission_faite", { p_id: m.id, p_fait: true, p_note: noteAvecCoches(coches, note) }, T("Mission faite."))) { setOuvert(false); setCoches([]); } }}>
          <AvantDePartir coches={coches} changer={setCoches} />
          <Texte nom={T("Un mot pour le responsable")} placeholder={T("Facultatif : client absent, colis laissé à l'accueil…")} maxLength={300} valeur={note} changer={setNote} />
        </Formulaire>
      )}
    </li>
  );
}

/** Ma journée : les missions d'aujourd'hui et de demain pour moi (ou pour toute l'équipe). */
export function MesMissions({ t, faire, droit }: PropsPro) {
  const facturer = droit("comptabilite") && affiche(t, "devis") && !cache(t, "devis");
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
            <ul className="space-y-3">{[...l].sort(parHeure).map((m) => <Ligne key={m.id} m={m} t={t} faire={faire} chef={false} facturer={facturer} />)}</ul>
            {j === jourIso() && <LienTournee l={l} />}
            {j === jourIso() && <CarteJour l={l} />}
          </div>
        );
      })}
      <AgendaMissions t={t} />
    </Bloc>
  );
}

/** Paquet 37 : de la mission à la facture (ou au devis), avec le client, le jour et le travail déjà écrits. */
function versVentes(t: PropsPro["t"], m: Mission, type: "devis" | "facture") {
  const lignes = [{ designation: m.detail.trim() || T("Intervention du {a}", { a: new Date(`${m.jour}T12:00`).toLocaleDateString(locale()) }), quantite: 1, unite: "forfait", prix_ht: 0, tva: t.structure.tva ?? 20 }];
  try { sessionStorage.setItem("fx-devis-depart", JSON.stringify({ __type: type, lignes, objet: m.titre, client_id: m.client ?? null, date_prestation: type === "facture" ? m.jour : null, details: m.adresse ? { chantier: m.adresse } : {} })); } catch {}
  window.dispatchEvent(new CustomEvent("fx-aller", { detail: "devis" }));
}

/** Paquet 34 : mes missions des 14 prochains jours dans l'agenda du téléphone, avec un rappel 30 minutes avant. */
function AgendaMissions({ t }: Pick<PropsPro, "t">) {
  const l = (t.missions ?? []).filter((m) => (!m.membre || m.membre === t.moi.id) && !m.fait && m.jour >= jourIso() && m.jour <= jourIso(14));
  if (!l.length) return null;
  return (
    <div className="space-y-1">
      <button type="button" onClick={() => telechargerAgenda("missions.ics", versAgenda(l, t.facturation?.raison || t.structure.nom))} className="min-h-11 font-semibold underline underline-offset-4">{T("Mettre mes missions dans l'agenda du téléphone")}</button>
      <p className="text-sm text-gris">{T("{a} mission(s) sur 14 jours, avec un rappel 30 minutes avant. Ouvrez le fichier pour l'ajouter à votre agenda.", { a: l.length })}</p>
    </div>
  );
}

/** Avant de prévoir : la personne est-elle en congé, ou déjà prise à cette heure ? On prévient, le chef décide. */
function verifier(t: PropsPro["t"], jour: string, membre: string | null, heure: string, sauf?: string) {
  if (!membre) return true;
  const nom = t.membres.find((m) => m.id === membre)?.nom ?? "";
  const conge = absencesValides(t.absences ?? []).some((a) => a.membre === membre && a.du <= jour && a.au >= jour);
  if (conge && !confirm(T("{a} est en congé ce jour-là. Prévoir quand même ?", { a: nom }))) return false;
  const pris = heure.trim() && (t.missions ?? []).some((m) => m.id !== sauf && m.membre === membre && m.jour === jour && m.heure.trim() === heure.trim());
  if (pris && !confirm(T("{a} a déjà une mission à {b} ce jour-là. Prévoir quand même ?", { a: nom, b: heure.trim() }))) return false;
  return true;
}

/** La semaine en tableau : une ligne par personne, une colonne par jour. On glisse une mission (ordinateur),
 * ou on la touche puis on touche la case où la mettre (téléphone). */
function SemaineEquipe({ t, faire, semaine }: Pick<PropsPro, "t" | "faire"> & { semaine: string[] }) {
  const [choisie, setChoisie] = useState<string | null>(null);
  const missions = t.missions ?? [];
  const lignes: { id: string | null; nom: string }[] = [{ id: null, nom: T("Toute l'équipe") }, ...t.membres.map((m) => ({ id: m.id, nom: m.nom }))];
  const enConge = (membre: string | null, j: string) => !!membre && absencesValides(t.absences ?? []).some((a) => a.membre === membre && a.du <= j && a.au >= j);
  const deplacer = async (id: string, jour: string, membre: string | null) => {
    setChoisie(null);
    const m = missions.find((x) => x.id === id);
    if (!m || (m.jour === jour && m.membre === membre)) return;
    if (!verifier(t, jour, membre, m.heure, m.id)) return;
    await faire("mission", { p_structure: t.structure.id, p_id: m.id, p_jour: jour, p_membre: membre, p_vehicule: m.vehicule, p_titre: m.titre, p_adresse: m.adresse, p_detail: m.detail, p_heure: m.heure, p_ordre: missions.filter((x) => x.jour === jour).length }, T("Mission déplacée."));
  };
  const nomCourt = (j: string) => new Date(`${j}T12:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric" });
  return (
    <div className="space-y-2">
      <p className="text-sm text-gris" role="status">{choisie ? T("Touchez maintenant la case où mettre la mission.") : T("Pour déplacer une mission : glissez-la, ou touchez-la puis touchez la nouvelle case.")}</p>
      <div className="overflow-x-auto rounded-lg border border-trait bg-white">
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <thead>
            <tr>
              <th className="sticky start-0 z-10 w-28 bg-white p-2 text-start">{T("Qui")}</th>
              {semaine.map((j) => <th key={j} className="p-2 text-start font-semibold first-letter:uppercase">{j === semaine[0] ? T("Aujourd'hui") : nomCourt(j)}</th>)}
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.id ?? "tous"} className="border-t border-trait align-top">
                <th scope="row" className="sticky start-0 z-10 bg-white p-2 text-start font-semibold wrap-anywhere">{l.nom}</th>
                {semaine.map((j) => {
                  const ici = missions.filter((m) => m.jour === j && m.membre === l.id).sort(parHeure);
                  const conge = enConge(l.id, j);
                  return (
                    <td key={j} aria-label={`${l.nom}, ${nomJour(j)}`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); if (id) deplacer(id, j, l.id); }}
                      onClick={() => choisie && deplacer(choisie, j, l.id)}
                      className={`min-h-16 space-y-1 p-1 ${conge ? "bg-perte/10" : ""} ${choisie ? "cursor-pointer outline-dashed outline-1 outline-route/40" : ""}`}>
                      {conge && <p className="text-xs font-semibold text-perte">{T("Congé")}</p>}
                      {ici.map((m) => (
                        <button key={m.id} type="button" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", m.id)}
                          onClick={(e) => { e.stopPropagation(); setChoisie(choisie === m.id ? null : m.id); }} aria-pressed={choisie === m.id}
                          className={`block w-full rounded-md border px-2 py-1 text-start text-xs font-semibold wrap-anywhere ${choisie === m.id ? "border-route bg-route text-white" : m.fait ? "border-trait bg-brume text-gris line-through" : "border-asphalte/40 bg-signal/40"}`}>
                          {[m.heure, m.titre].filter(Boolean).join(" · ")}
                        </button>
                      ))}
                      {!ici.length && !conge && <span className="block min-h-8" />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Flotte : le chef prépare les missions des jours à venir. */
export function PlanMissions({ t, faire, droit }: PropsPro) {
  const facturer = droit("comptabilite") && affiche(t, "devis") && !cache(t, "devis");
  const [jour, setJour] = useState(jourIso());
  const [membre, setMembre] = useState("");
  const [vehicule, setVehicule] = useState("");
  const [titre, setTitre] = useState("");
  const [adresse, setAdresse] = useState("");
  const [heure, setHeure] = useState("");
  const [detail, setDetail] = useState("");
  const [client, setClient] = useState("");
  const missions = t.missions ?? [];
  const jours = [...new Set([jourIso(), ...missions.map((m) => m.jour)])].filter((j) => j >= jourIso(-1)).sort();
  const texteJour = (j: string) => [
    `${T("Missions")} ${nomJour(j)}`,
    ...missions.filter((m) => m.jour === j).map((m) => `${m.fait ? "✓" : "•"} ${[m.heure, m.titre, m.adresse, m.nom].filter(Boolean).join(", ")}`),
  ];
  const chantiers = t.projets.filter((x) => x.actif);
  const semaine = Array.from({ length: 7 }, (_, i) => jourIso(i));
  return (
    <>
      <RendezVousEnLigne t={t} faire={faire} droit={() => true} />
      <Bloc titre={T("La semaine de l'équipe")} range ouvert>
        <SemaineEquipe t={t} faire={faire} semaine={semaine} />
      </Bloc>
      <Bloc titre={T("Nouvelle mission")} range ouvert>
        <Formulaire
          bouton={T("Ajouter la mission")}
          envoyer={async () => {
            if (titre.trim().length < 2) return T("Indiquez le client ou le lieu.");
            if (!jour) return T("Choisissez le jour.");
            if (!verifier(t, jour, membre || null, heure)) return;
            const ordre = missions.filter((m) => m.jour === jour).length;
            if (await faire(client ? "rdv" : "mission", { p_structure: t.structure.id, ...(client ? { p_client: client } : { p_id: null }), p_jour: jour, p_membre: membre || null, p_vehicule: vehicule || null, p_titre: titre, p_adresse: adresse, p_detail: detail, p_heure: heure, p_ordre: ordre }, T("Mission ajoutée."))) {
              setTitre("");
              setAdresse("");
              setDetail("");
              setClient("");
              setHeure("");
            }
          }}
        >
          {chantiers.length > 0 && (
            <Choix nom={T("Chantier en cours")} valeur={chantiers.find((x) => x.nom === titre)?.id ?? ""} vide={T("Autre")} options={chantiers.map((x) => [x.id, x.nom])}
              changer={(id) => { const c = chantiers.find((x) => x.id === id); if (c) { setTitre(c.nom); setAdresse(c.adresse ?? ""); } }} />
          )}
          {(t.clients ?? []).length > 0 && (
            <Choix nom={T("Client (pour le rappel la veille)")} valeur={client} vide={T("Aucun")} options={(t.clients ?? []).map((c) => [c.id, c.nom])}
              changer={(id) => { setClient(id); const c = (t.clients ?? []).find((x) => x.id === id); if (c) { if (!titre.trim()) setTitre(c.nom); if (!adresse.trim()) setAdresse(c.adresse); } }} />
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
            {l.length === 0 ? <p className="text-gris">{T("Aucune mission ce jour-là.")}</p> : <ul className="space-y-3">{[...l].sort(parHeure).map((m) => <Ligne key={m.id} m={m} t={t} faire={faire} chef facturer={facturer} />)}</ul>}
            <LienTournee l={l} />
            {l.length > 0 && <Partager texte={() => texteJour(j)} nom={T("Envoyer la liste")} />}
          </Bloc>
        );
      })}
      <Bouton style="clair" onClick={() => setJour(jourIso(1))}>{T("Préparer demain")}</Bouton>
    </>
  );
}
