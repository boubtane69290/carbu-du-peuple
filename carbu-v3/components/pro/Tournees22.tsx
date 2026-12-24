"use client";
// Paquet 22 : tournées de ménage chaque semaine. Le responsable prépare la liste à cocher ;
// la personne de l'équipe coche le jour même ; le responsable voit la semaine et peut l'envoyer au client.
import { useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { APrevoirChezClient } from "@/components/pro/Fidelite21";
import { Bloc, Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { locale, t as T } from "@/lib/langue";
import type { PropsPro, Tableau } from "@/lib/pro";

export type Tournee = NonNullable<Tableau["tournees"]>[number];
const iso = (d: Date) => d.toLocaleDateString("sv-SE");
const jourSemaine = (d: Date) => ((d.getDay() + 6) % 7) + 1; // 1 = lundi
const nomJour = (n: number) => new Date(2024, 0, n).toLocaleDateString(locale(), { weekday: "long" });
const court = (j: string) => new Date(`${j}T12:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric" });
const passage = (t: Tableau, id: string, jour: string) => (t.passages ?? []).find((p) => p.tournee === id && p.jour === jour);

/** Dans Ma journée : les tournées prévues aujourd'hui pour moi (ou pour personne en particulier). */
export function TourneesDuJour({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const auj = new Date();
  const l = (t.tournees ?? []).filter((x) => x.jours.includes(jourSemaine(auj)) && (!x.membre || x.membre === t.moi.id));
  if (!l.length) return null;
  const faites = l.filter((x) => passage(t, x.id, iso(auj))?.fini).length;
  return (
    <Bloc titre={T("Tournées du jour")} nombre={l.length - faites || undefined}>
      <ul className="space-y-3">{l.map((x) => <UnPassage key={x.id} t={t} faire={faire} x={x} jour={iso(auj)} />)}</ul>
    </Bloc>
  );
}

function UnPassage({ t, faire, x, jour }: Pick<PropsPro, "t" | "faire"> & { x: Tournee; jour: string }) {
  const p = passage(t, x.id, jour);
  const [coches, setCoches] = useState<number[]>(p?.coches ?? []);
  const [note, setNote] = useState(p?.note ?? "");
  const enregistrer = (c: number[], fini: boolean) => faire("passage", { p_tournee: x.id, p_jour: jour, p_coches: c, p_fini: fini, p_note: note }, fini ? T("Passage terminé.") : undefined);
  return (
    <li className={`space-y-2 rounded-lg border-2 p-3 ${p?.fini ? "border-gain bg-brume" : "border-trait bg-white"}`}>
      <p className="font-semibold">{x.nom}{x.client_nom ? ` · ${x.client_nom}` : ""}</p>
      {x.adresse && <p className="text-sm">{x.adresse}</p>}
      <APrevoirChezClient pref={x.client_pref} />
      <fieldset className="space-y-0.5">
        <legend className="sr-only">{T("Liste à cocher")}</legend>
        {x.taches.map((tache, i) => (
          <Coche key={i} coche={coches.includes(i)} changer={(c) => { const n = c ? [...coches, i] : coches.filter((y) => y !== i); setCoches(n); void enregistrer(n, false); }}>{tache}</Coche>
        ))}
      </fieldset>
      <p className="text-sm font-semibold">{T("{a} sur {b} fait(s)", { a: coches.length, b: x.taches.length })}</p>
      {p?.fini ? <p className="font-semibold text-gain">{T("Passage terminé à {a}", { a: new Date(p.fini).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) })}</p> : (
        <>
          <Texte nom={T("Note pour le responsable (facultatif)")} maxLength={500} valeur={note} changer={setNote} />
          <Bouton onClick={() => enregistrer(coches, true)}>{T("Passage terminé")}</Bouton>
        </>
      )}
    </li>
  );
}

/** Dans Gestion : préparer les tournées et voir la semaine passée. */
export function GestionTournees({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const [fiche, setFiche] = useState<"" | "nouvelle" | string>("");
  const l = t.tournees ?? [];
  return (
    <Bloc titre={T("Tournées de ménage")} range nombre={l.length || undefined}>
      {l.length === 0 && <p className="text-gris">{T("Une tournée : un client, ses jours de passage et la liste des tâches. L'équipe coche sur place.")}</p>}
      <ul className="space-y-3">
        {l.map((x) => fiche === x.id ? <li key={x.id}><FicheTournee t={t} faire={faire} x={x} fermer={() => setFiche("")} /></li> : <Semaine key={x.id} t={t} faire={faire} x={x} modifier={() => setFiche(x.id)} />)}
      </ul>
      {fiche === "nouvelle" ? <FicheTournee t={t} faire={faire} fermer={() => setFiche("")} /> : <Bouton style="clair" onClick={() => setFiche("nouvelle")}>{T("Nouvelle tournée")}</Bouton>}
    </Bloc>
  );
}

function Semaine({ t, faire, x, modifier }: Pick<PropsPro, "t" | "faire"> & { x: Tournee; modifier: () => void }) {
  const jours = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; }).filter((d) => x.jours.includes(jourSemaine(d)));
  const lignes = jours.map((d) => ({ j: iso(d), p: passage(t, x.id, iso(d)) }));
  const client = (t.clients ?? []).find((c) => c.id === x.client);
  const texte = [T("Bonjour, voici les passages de la semaine pour {a} :", { a: x.nom }), ...lignes.map(({ j, p }) => `${court(j)} : ${p?.fini ? `✓ ${T("fait")} (${p.coches.length}/${x.taches.length})` : `✗ ${T("pas fait")}`}`), t.facturation?.raison || t.structure.nom].join("\n");
  return (
    <li className="space-y-2 rounded-lg border border-trait bg-white p-3">
      <p className="font-semibold">{x.nom}{x.client_nom ? ` · ${x.client_nom}` : ""}</p>
      <p className="text-sm text-gris">{x.jours.map(nomJour).join(", ")} · {T("{a} tâche(s)", { a: x.taches.length })}{x.membre ? ` · ${t.membres.find((m) => m.id === x.membre)?.nom ?? ""}` : ""}</p>
      <ul className="flex flex-wrap gap-2 text-sm" aria-label={T("Les 7 derniers jours")}>
        {lignes.map(({ j, p }) => (
          <li key={j} className={`rounded-full px-3 py-1 font-semibold ${p?.fini ? "bg-gain text-white" : "bg-brume"}`} title={p?.note || undefined}>
            {court(j)} {p?.fini ? "✓" : "✗"}
          </li>
        ))}
      </ul>
      {lignes.some(({ p }) => p?.note) && <p className="text-sm">{lignes.filter(({ p }) => p?.note).map(({ j, p }) => `${court(j)} : ${p!.note}`).join(" · ")}</p>}
      <div className="flex flex-wrap gap-x-4">
        {client && telValable(client.telephone) && <a href={lienSms(client.telephone, texte)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Envoyer la semaine par SMS")}</a>}
        {client && telValable(client.telephone) && <a href={lienWhatsApp(client.telephone, texte)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">WhatsApp</a>}
        <button type="button" onClick={modifier} className="min-h-11 font-semibold underline underline-offset-4">{T("Modifier")}</button>
        <button type="button" onClick={() => confirm(T("Arrêter cette tournée ? L'historique reste.")) && faire("arreter_tournee", { p_id: x.id }, T("Tournée arrêtée."))} className="min-h-11 text-sm underline underline-offset-4">{T("Arrêter")}</button>
      </div>
    </li>
  );
}

function FicheTournee({ t, faire, x, fermer }: Pick<PropsPro, "t" | "faire"> & { x?: Tournee; fermer: () => void }) {
  const [nom, setNom] = useState(x?.nom ?? "");
  const [jours, setJours] = useState<number[]>(x?.jours ?? []);
  const [client, setClient] = useState(x?.client ?? "");
  const [adresse, setAdresse] = useState(x?.adresse ?? "");
  const [membre, setMembre] = useState(x?.membre ?? "");
  const [taches, setTaches] = useState((x?.taches ?? []).join("\n"));
  return (
    <div className="rounded-lg border-2 border-asphalte bg-white p-3">
      <Formulaire bouton={x ? T("Enregistrer") : T("Créer la tournée")} annuler={fermer} envoyer={async () => {
        if (nom.trim().length < 2) return T("Donnez un nom à cette tournée.");
        if (!jours.length) return T("Choisissez au moins un jour.");
        const l = taches.split("\n").map((s) => s.trim()).filter(Boolean);
        if (!l.length) return T("Écrivez au moins une tâche.");
        if (await faire("tournee", { p_structure: t.structure.id, p_id: x?.id ?? null, p_nom: nom, p_jours: jours, p_client: client || null, p_adresse: adresse, p_membre: membre || null, p_taches: l }, x ? T("Enregistré.") : T("Tournée créée."))) fermer();
      }}>
        <Texte nom={T("Nom de la tournée")} maxLength={120} placeholder={T("Bureaux Martin, cage d'escalier…")} valeur={nom} changer={setNom} />
        <fieldset className="space-y-1">
          <legend className="font-semibold">{T("Jours de passage")}</legend>
          <div className="flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => {
              const on = jours.includes(n);
              return <button key={n} type="button" aria-pressed={on} onClick={() => setJours(on ? jours.filter((y) => y !== n) : [...jours, n])}
                className={`min-h-11 rounded-full border-2 px-3 font-semibold first-letter:uppercase ${on ? "border-asphalte bg-asphalte text-white" : "border-trait bg-white"}`}>{nomJour(n)}</button>;
            })}
          </div>
        </fieldset>
        {(t.clients ?? []).length > 0 && <Choix nom={T("Client")} valeur={client} vide={T("Aucun")} options={(t.clients ?? []).map((c) => [c.id, c.nom])} changer={(id) => { setClient(id); const c = (t.clients ?? []).find((y) => y.id === id); if (c && !adresse.trim()) setAdresse(c.adresse); }} />}
        <Texte nom={T("Adresse")} maxLength={200} valeur={adresse} changer={setAdresse} />
        <Choix nom={T("Qui la fait ?")} valeur={membre} vide={T("Toute l'équipe")} options={t.membres.map((m) => [m.id, m.nom])} changer={setMembre} />
        <label className="block">
          <span className="block font-semibold">{T("Liste des tâches")}</span>
          <span className="block text-sm text-gris">{T("Une tâche par ligne : vider les poubelles, aspirer, sanitaires…")}</span>
          <textarea value={taches} rows={6} maxLength={4000} onChange={(e) => setTaches(e.currentTarget.value)} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3" />
        </label>
      </Formulaire>
    </div>
  );
}
