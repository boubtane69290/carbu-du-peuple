"use client";
// Paquet 27 : rendez-vous pris par le client. L'entreprise propose des créneaux libres ; le client en choisit un
// depuis son espace client (sans compte). La demande arrive dans la cloche ; l'entreprise confirme (le rendez-vous
// va au planning) ou refuse (le créneau redevient libre). Rien n'est envoyé tout seul.
import { useEffect, useState } from "react";
import { Bloc, Bouton, Formulaire, Texte } from "@/components/pro/ui";
import { ListeLibre } from "@/components/pro/Ventes";
import { locale, serveur as S, t as T } from "@/lib/langue";
import { base, type PropsPro, type Tableau } from "@/lib/pro";

export type Creneau = NonNullable<Tableau["creneaux"]>[number];
const jourLong = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
const auj = () => new Date().toLocaleDateString("sv-SE");
const DUREES: [string, string][] = [["30", "30 min"], ["60", "1 h"], ["90", "1 h 30"], ["120", "2 h"], ["180", "3 h"], ["240", "4 h"]];

/** Les demandes de rendez-vous pas encore confirmées. */
export const rdvADemander = (t: Tableau) => (t.creneaux ?? []).filter((c) => c.client && !c.confirme && c.jour >= auj());

/** Lit « 9h, 14:30 16 » et rend ["09:00", "14:30", "16:00"]. */
export function lireHeures(s: string): string[] | null {
  const l = s.split(/[\s,;]+/).filter(Boolean);
  const r: string[] = [];
  for (const x of l) {
    const m = /^(\d{1,2})(?:[h:.](\d{2})?)?$/i.exec(x);
    if (!m || Number(m[1]) > 23 || (m[2] && Number(m[2]) > 59)) return null;
    const h = `${m[1].padStart(2, "0")}:${m[2] ?? "00"}`;
    if (!r.includes(h)) r.push(h);
  }
  return r.length ? r.sort() : null;
}

export function RendezVousEnLigne({ t, faire }: PropsPro) {
  const [jour, setJour] = useState("");
  const [heures, setHeures] = useState("");
  const [duree, setDuree] = useState("60");
  const tous = (t.creneaux ?? []).filter((c) => c.jour >= auj());
  const demandes = rdvADemander(t);
  const libres = tous.filter((c) => !c.client);
  const confirmes = tous.filter((c) => c.confirme);
  const demain = new Date(Date.now() + 86_400_000).toLocaleDateString("sv-SE");
  return (
    <Bloc titre={T("Rendez-vous en ligne")} range nombre={demandes.length || undefined}>
      <p className="text-sm text-gris">{T("Proposez vos heures libres. Vos clients choisissent eux-mêmes depuis leur espace client (le lien est dans la fiche du client). Vous confirmez, et le rendez-vous va au planning.")}</p>
      {demandes.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-extrabold">{T("À confirmer")}</h3>
          {demandes.map((c) => (
            <div key={c.id} className="space-y-2 rounded-lg border-s-8 border-route bg-brume p-3">
              <p><span className="font-semibold">{c.nom}</span> · {jourLong(c.jour)} · {c.heure}</p>
              {c.motif && <p className="whitespace-pre-line">{c.motif}</p>}
              <div className="flex flex-wrap gap-2">
                <Bouton onClick={() => faire("creneau_repondre", { p_id: c.id, p_accepte: true }, T("Rendez-vous confirmé et mis au planning. Prévenez le client."))}>{T("Confirmer")}</Bouton>
                <Bouton style="clair" onClick={() => confirm(T("Refuser ? Le créneau redevient libre.")) && faire("creneau_repondre", { p_id: c.id, p_accepte: false }, T("Refusé. Le créneau est de nouveau libre."))}>{T("Refuser")}</Bouton>
              </div>
            </div>
          ))}
        </div>
      )}
      <Formulaire bouton={T("Proposer ces créneaux")} envoyer={async () => {
        if (!jour || jour < demain) return T("Choisissez un jour à partir de demain.");
        if (!(Number(duree) >= 15 && Number(duree) <= 600)) return T("La durée va de 15 à 600 minutes.");
        const l = lireHeures(heures);
        if (!l) return T("Écrivez les heures, par exemple : 9h 14h 16h30");
        for (const [i, h] of l.entries()) if (!(await faire("creneau", { p_structure: t.structure.id, p_jour: jour, p_heure: h, p_duree: Number(duree) }, i === l.length - 1 ? T("{a} créneau(x) proposé(s).", { a: l.length }) : undefined))) return;
        setHeures("");
      }}>
        <Texte nom={T("Jour")} type="date" min={demain} valeur={jour} changer={setJour} />
        <Texte nom={T("Heures de début")} aide={T("Plusieurs à la fois : 9h 14h 16h30")} valeur={heures} changer={setHeures} inputMode="text" />
        <ListeLibre memoire="durees" nombre nom={T("Durée (minutes)")} valeur={duree} changer={setDuree} options={DUREES} autre={T("Autre durée")} placeholder="45" max={3} />
      </Formulaire>
      <div className="space-y-1">
        <h3 className="font-extrabold">{T("Créneaux libres")}</h3>
        {libres.length === 0 ? <p className="text-gris">{T("Aucun créneau libre pour le moment.")}</p> : (
          <ul className="divide-y divide-trait rounded-lg border border-trait">
            {libres.map((c) => (
              <li key={c.id} className="flex min-h-12 items-center justify-between gap-2 px-3">
                <span>{jourLong(c.jour)} · {c.heure}</span>
                <button type="button" onClick={() => faire("retirer_creneau", { p_id: c.id }, T("Retiré."))} className="min-h-11 underline underline-offset-4">{T("Retirer")}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {confirmes.length > 0 && (
        <div className="space-y-1">
          <h3 className="font-extrabold">{T("Rendez-vous confirmés")}</h3>
          <ul className="space-y-1">{confirmes.map((c) => <li key={c.id}>✓ {jourLong(c.jour)} · {c.heure} · {c.nom}</li>)}</ul>
        </div>
      )}
    </Bloc>
  );
}

interface Mes { libres: { id: string; jour: string; heure: string; duree: number }[]; miens: { id: string; jour: string; heure: string; duree: number; motif: string; confirme: boolean }[] }

/** Dans l'espace client : prendre un rendez-vous. Rien ne s'affiche si l'entreprise ne propose aucun créneau. */
export function PrendreRendezVous({ lien, entreprise }: { lien: string; entreprise: string }) {
  const [d, setD] = useState<Mes | null>(null);
  const [choisi, setChoisi] = useState("");
  const [motif, setMotif] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const charger = () => base<Mes>("espace_creneaux", { p_lien: lien }, true).then(setD, () => setD(null));
  useEffect(() => { if (lien) charger(); }, [lien]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d || (d.libres.length === 0 && d.miens.length === 0)) return null;
  const jours = [...new Set(d.libres.map((x) => x.jour))];
  const appel = async (args: Record<string, unknown>, ok: string) => {
    setMsg(null); setEnvoi(true);
    try { await base("espace_creneau", { p_lien: lien, ...args }, true); setChoisi(""); setMotif(""); setMsg({ t: ok, ok: true }); await charger(); }
    catch (x) { setMsg({ t: S(x instanceof Error ? x.message : "L'action n'a pas abouti. Vérifiez les champs, puis réessayez."), ok: false }); await charger(); }
    finally { setEnvoi(false); }
  };
  return (
    <section aria-labelledby="rdv" className="space-y-3 rounded-lg bg-brume p-4 print:hidden">
      <h2 id="rdv" className="text-lg font-extrabold">{T("Prendre rendez-vous")}</h2>
      {d.miens.map((x) => (
        <div key={x.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 ${x.confirme ? "border-s-8 border-gain" : ""}`}>
          <p><span className="font-semibold">{jourLong(x.jour)} · {x.heure}</span><br />
            <span className="text-sm">{x.confirme ? T("Confirmé par {a}", { a: entreprise }) : T("En attente de confirmation")}</span></p>
          {!x.confirme && <button type="button" disabled={envoi} onClick={() => appel({ p_creneau: x.id, p_annuler: true }, T("Demande annulée."))} className="min-h-11 underline underline-offset-4">{T("Annuler")}</button>}
        </div>
      ))}
      {jours.length > 0 && (
        <fieldset className="space-y-3">
          <legend className="font-semibold">{T("Choisissez un créneau libre")}</legend>
          {jours.map((j) => (
            <div key={j}>
              <p className="text-sm font-semibold first-letter:uppercase">{jourLong(j)}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {d.libres.filter((x) => x.jour === j).map((x) => (
                  <button key={x.id} type="button" aria-pressed={choisi === x.id} onClick={() => setChoisi(x.id)}
                    className={`min-h-11 min-w-20 rounded-lg border-2 px-3 font-semibold ${choisi === x.id ? "border-route bg-route text-white" : "border-route bg-white text-route"}`}>{x.heure}</button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
      )}
      {choisi && (
        <>
          <label className="block font-semibold">
            {T("Pour quoi ? (facultatif)")}
            <textarea value={motif} onChange={(x) => setMotif(x.currentTarget.value)} maxLength={300} rows={2} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3 text-lg font-normal" />
          </label>
          <button type="button" disabled={envoi} onClick={() => appel({ p_creneau: choisi, p_motif: motif.trim() }, T("Demande envoyée. {a} va la confirmer.", { a: entreprise }))}
            className="min-h-12 w-full rounded-lg bg-route px-3 py-2 font-semibold text-white disabled:opacity-50">{envoi ? T("Un instant…") : T("Demander ce rendez-vous")}</button>
        </>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`font-semibold ${msg.ok ? "" : "text-perte"}`}>{msg.t}</p>}
    </section>
  );
}
