"use client";
// Garage : rendez-vous à l'atelier et rappels aux clients (contrôle technique, entretien).
// Les messages partent du téléphone du garage, par WhatsApp ou SMS : rien ne passe par nos serveurs.
import { useState } from "react";
import { Clients, texteJour } from "@/components/pro/Clients";
import { Bloc, Bouton, carte, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { joursAvant } from "@/lib/echeances";
import { locale, t as T } from "@/lib/langue";
import type { PropsPro, RendezVous, Tableau, VoitureClient } from "@/lib/pro";

const jourIso = (decalage = 0) => new Date(Date.now() + decalage * 86_400_000).toLocaleDateString("sv-SE");
const nomJour = (j: string) =>
  j === jourIso() ? T("Aujourd'hui") : j === jourIso(1) ? T("Demain") : new Date(`${j}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });

function Ecrire({ tel, texte, apres }: { tel: string; texte: string; apres?: () => void }) {
  if (!telValable(tel)) return <p className="text-sm text-gris">{T("Pas de téléphone pour ce client.")}</p>;
  return (
    <div className="grid grid-cols-2 gap-2">
      <a href={lienWhatsApp(tel, texte)} target="_blank" rel="noopener noreferrer" onClick={apres} className="flex min-h-12 items-center justify-center rounded-lg bg-[#0a6b40] px-3 font-semibold text-white">WhatsApp</a>
      <a href={lienSms(tel, texte)} onClick={apres} className="flex min-h-12 items-center justify-center rounded-lg border border-asphalte bg-white px-3 font-semibold">{T("SMS")}</a>
    </div>
  );
}

function NouveauRdv({ t, faire, fermer }: PropsPro & { fermer: () => void }) {
  const clients = t.clients ?? [];
  const [client, setClient] = useState("");
  const [voiture, setVoiture] = useState("");
  const [nom, setNom] = useState("");
  const [tel, setTel] = useState("");
  const [modele, setModele] = useState("");
  const [plaque, setPlaque] = useState("");
  const [jour, setJour] = useState(jourIso(1));
  const [heure, setHeure] = useState("");
  const [travaux, setTravaux] = useState("");
  const voitures = (t.voitures_clients ?? []).filter((w) => w.client === client);
  return (
    <div className={carte}>
      <h3 className="text-lg font-semibold">{T("Nouveau rendez-vous")}</h3>
      <Formulaire
        bouton={T("Ajouter le rendez-vous")}
        annuler={fermer}
        envoyer={async () => {
          if (!client && nom.trim().length < 2) return T("Indiquez le nom du client.");
          if (!jour) return T("Choisissez le jour.");
          if (await faire("rendez_vous", { p_structure: t.structure.id, p_id: null, p_client: client || null, p_voiture: voiture || null, p_jour: jour, p_heure: heure, p_nom: nom, p_telephone: tel, p_voiture_nom: modele, p_plaque: plaque, p_travaux: travaux }, T("Rendez-vous ajouté."))) fermer();
        }}
      >
        {clients.length > 0 && <Choix nom={T("Client")} valeur={client} changer={(x) => { setClient(x); setVoiture(""); }} vide={T("Nouveau client, pas encore noté")} options={clients.map((c) => [c.id, [c.nom, c.telephone].filter(Boolean).join(", ")])} />}
        {!client && (
          <>
            <Texte nom={T("Nom et prénom")} autoComplete="off" maxLength={120} valeur={nom} changer={setNom} />
            <Texte nom={T("Téléphone")} type="tel" autoComplete="off" maxLength={30} valeur={tel} changer={setTel} />
          </>
        )}
        {client && voitures.length > 0 && <Choix nom={T("Voiture")} valeur={voiture} changer={setVoiture} vide={T("Autre voiture")} options={voitures.map((w) => [w.id, [w.nom, w.plaque].filter(Boolean).join(" · ")])} />}
        {!voiture && (
          <>
            <Texte nom={T("Marque et modèle")} placeholder={T("Peugeot 208")} maxLength={80} valeur={modele} changer={setModele} />
            <Texte nom={T("Plaque")} autoComplete="off" maxLength={20} valeur={plaque} changer={setPlaque} />
          </>
        )}
        <Texte nom={T("Jour")} type="date" min={jourIso()} valeur={jour} changer={setJour} />
        <Texte nom={T("Heure")} placeholder={T("9h")} maxLength={20} valeur={heure} changer={setHeure} />
        <Texte nom={T("Travaux à faire")} placeholder={T("Vidange, pneus, bruit au freinage…")} maxLength={800} valeur={travaux} changer={setTravaux} />
      </Formulaire>
    </div>
  );
}

function UnRdv({ r, t, faire }: { r: RendezVous } & PropsPro) {
  const [ecrire, setEcrire] = useState(false);
  const message = T("Bonjour {a}, nous vous attendons {b}{c} pour votre voiture ({d}). {e}", {
    a: r.nom,
    b: nomJour(r.jour).toLowerCase(),
    c: r.heure ? ` ${T("à {a}", { a: r.heure })}` : "",
    d: [r.voiture, r.plaque].filter(Boolean).join(" ") || T("rendez-vous"),
    e: t.structure.nom,
  });
  return (
    <li className={`${carte} border-s-8 ${r.statut === "arrive" ? "border-s-gain" : "border-s-signal"}`}>
      <h3 className="text-lg font-semibold wrap-anywhere">{[r.heure, r.nom].filter(Boolean).join(" · ")}</h3>
      <p className="wrap-anywhere">{[r.voiture, r.plaque].filter(Boolean).join(" · ")}</p>
      {r.travaux && <p className="whitespace-pre-line text-gris wrap-anywhere">{r.travaux}</p>}
      {r.statut === "arrive" ? (
        <>
          <p className="font-semibold text-gain">{T("Arrivée, dans l'atelier")}</p>
          <Bouton style="clair" onClick={() => setEcrire(!ecrire)}>{T("Prévenir le client : la voiture est prête")}</Bouton>
          {ecrire && <Ecrire tel={r.telephone} texte={T("Bonjour {a}, votre voiture {b} est prête. Vous pouvez venir la chercher. {c}", { a: r.nom, b: [r.voiture, r.plaque].filter(Boolean).join(" "), c: t.facturation?.raison || t.structure.nom })} />}
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Bouton onClick={() => faire("rdv_statut", { p_id: r.id, p_statut: "arrive" }, T("La voiture est dans l'atelier."))}>{T("La voiture est arrivée")}</Bouton>
          <Bouton style="clair" onClick={() => setEcrire(!ecrire)}>{T("Rappeler le rendez-vous au client")}</Bouton>
          {ecrire && <div className="w-full"><Ecrire tel={r.telephone} texte={message} /></div>}
          <button type="button" onClick={() => confirm(T("Annuler ce rendez-vous ?")) && faire("rdv_statut", { p_id: r.id, p_statut: "annule" }, T("Rendez-vous annulé."))} className="min-h-11 px-2 font-semibold underline underline-offset-4">{T("Annuler le rendez-vous")}</button>
        </div>
      )}
    </li>
  );
}

export function RendezVousAtelier(p: PropsPro) {
  const [nouveau, setNouveau] = useState(false);
  const tous = (p.t.rendez_vous ?? []).filter((r) => r.jour >= jourIso());
  const jours = [...new Set(tous.map((r) => r.jour))].sort();
  const proches = jours.filter((j) => j <= jourIso(13));
  const plusTard = tous.filter((r) => r.jour > jourIso(13)).length;
  const aujourdhui = tous.filter((r) => r.jour === jourIso() && r.statut === "prevu").length;
  return (
    <Bloc titre={T("Rendez-vous à l'atelier")} nombre={aujourdhui}>
      {nouveau ? <NouveauRdv {...p} fermer={() => setNouveau(false)} /> : <Bouton onClick={() => setNouveau(true)}>{T("Nouveau rendez-vous")}</Bouton>}
      {proches.length === 0 && <p>{T("Aucun rendez-vous dans les 2 semaines.")}</p>}
      {proches.map((j) => (
        <div key={j} className="space-y-2">
          <h3 className="font-semibold first-letter:uppercase">{nomJour(j)}</h3>
          <ul className="space-y-3">{tous.filter((r) => r.jour === j).map((r) => <UnRdv key={r.id} r={r} {...p} />)}</ul>
        </div>
      ))}
      {plusTard > 0 && <p className="text-gris">{T("Et {a} rendez-vous plus tard.", { a: plusTard })}</p>}
    </Bloc>
  );
}

/** Voitures dont le contrôle technique ou l'entretien arrive dans 30 jours (ou est passé depuis moins de 2 mois), pas encore relancées. */
export function aRelancer(t: Tableau): { w: VoitureClient; quoi: "ct" | "entretien"; le: string }[] {
  const ok = new Set((t.clients ?? []).filter((c) => c.rappels !== false && telValable(c.telephone)).map((c) => c.id));
  const recent = (iso: string | null) => iso && Date.now() - Date.parse(iso) < 30 * 86_400_000;
  return (t.voitures_clients ?? [])
    .filter((w) => ok.has(w.client) && !recent(w.relance_le))
    .flatMap((w) => {
      const dates: [("ct" | "entretien"), string | null][] = [["ct", w.ct_le], ["entretien", w.entretien_le]];
      const due = dates.filter(([, le]) => le && joursAvant(le) <= 30 && joursAvant(le) >= -60).sort((a, b) => a[1]!.localeCompare(b[1]!))[0];
      return due ? [{ w, quoi: due[0], le: due[1]! }] : [];
    })
    .sort((a, b) => a.le.localeCompare(b.le));
}

export function Rappels({ t, faire }: PropsPro) {
  const liste = aRelancer(t);
  const [ouvert, setOuvert] = useState("");
  return (
    <Bloc titre={T("Clients à prévenir")} range nombre={liste.length}>
      <p>{T("Contrôle technique ou entretien dans moins de 30 jours. Le message part de votre téléphone. Seuls les clients qui acceptent les rappels sont listés.")}</p>
      {liste.length === 0 && <p>{T("Personne à prévenir pour le moment.")}</p>}
      <ul className="space-y-2">
        {liste.map(({ w, quoi, le }) => {
          const c = (t.clients ?? []).find((x) => x.id === w.client)!;
          const voiture = [w.nom, w.plaque].filter(Boolean).join(" ") || T("votre voiture");
          const texte = T(quoi === "ct"
            ? "Bonjour {a}, le contrôle technique de votre voiture ({b}) est à faire avant le {c}. Voulez-vous un rendez-vous ? {d}. Répondez STOP pour ne plus recevoir de rappel."
            : "Bonjour {a}, l'entretien de votre voiture ({b}) est prévu pour le {c}. Voulez-vous un rendez-vous ? {d}. Répondez STOP pour ne plus recevoir de rappel.", { a: c.nom, b: voiture, c: texteJour(le), d: t.structure.nom });
          return (
            <li key={w.id + quoi} className={carte}>
              <p className="font-semibold">{c.nom} · {voiture}</p>
              <p className={joursAvant(le) < 0 ? "font-semibold text-perte" : ""}>{quoi === "ct" ? T("Contrôle technique : {a}", { a: texteJour(le) }) : T("Entretien : {a}", { a: texteJour(le) })}</p>
              {ouvert === w.id ? (
                <>
                  <p className="rounded-lg bg-brume p-3 text-sm">{texte}</p>
                  <Ecrire tel={c.telephone} texte={texte} apres={() => setTimeout(() => faire("relance", { p_id: w.id }, T("Rappel noté.")), 500)} />
                </>
              ) : (
                <Bouton style="clair" onClick={() => setOuvert(w.id)}>{T("Prévenir le client")}</Bouton>
              )}
            </li>
          );
        })}
      </ul>
    </Bloc>
  );
}

/** Ce qui s'ajoute à « Ma journée » pour un garage. */
export default function Garage(p: PropsPro) {
  return (
    <div className="mb-8 space-y-4">
      <RendezVousAtelier {...p} />
      <Rappels {...p} />
      <Clients {...p} />
    </div>
  );
}
