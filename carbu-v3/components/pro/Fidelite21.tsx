"use client";
// Paquet 21 : fidéliser les clients. Rappel du rendez-vous la veille, entretiens annuels (chaudière, clim, ramonage…),
// message un an après les travaux, remise de client fidèle, préférences du client montrées avant l'intervention.
// Rien n'est envoyé tout seul : chaque message est préparé, et c'est vous qui l'envoyez.
import { useState } from "react";
import { Bloc, Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { joursAvant } from "@/lib/echeances";
import { locale, t as T, traduits } from "@/lib/langue";
import { type ClientPro, type PropsPro, type Tableau } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";

export const TYPES_ENTRETIEN: Record<string, string> = traduits({ chaudiere: "Chaudière", clim: "Climatisation", ramonage: "Ramonage", pompe_chaleur: "Pompe à chaleur", alarme: "Alarme", video: "Vidéosurveillance", autre: "Autre entretien" });
export type Contrat = NonNullable<Tableau["contrats_entretien"]>[number];
const jourLong = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
const demain = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString("sv-SE"); };
const entreprise = (t: Tableau) => t.facturation?.raison || t.structure.nom;
const emailValable = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** SMS, WhatsApp et e-mail avec le même texte prêt à envoyer. */
function Envoyer({ c, texte, sujet, fait }: { c: ClientPro; texte: string; sujet: string; fait?: () => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {telValable(c.telephone) && <a onClick={fait} href={lienSms(c.telephone, texte)} className="inline-flex min-h-11 items-center rounded-lg bg-asphalte px-4 font-semibold text-white">{T("SMS")}</a>}
      {telValable(c.telephone) && <a onClick={fait} href={lienWhatsApp(c.telephone, texte)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border-2 border-asphalte px-4 font-semibold">WhatsApp</a>}
      {emailValable(c.email) && <a onClick={fait} href={`mailto:${c.email}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte)}`} className="inline-flex min-h-11 items-center rounded-lg border-2 border-asphalte px-4 font-semibold">{T("E-mail")}</a>}
      {!telValable(c.telephone) && !emailValable(c.email) && <p className="text-sm text-gris">{T("Ajoutez un téléphone ou un e-mail dans la fiche du client.")}</p>}
    </div>
  );
}

// ---------------- Rappel la veille ----------------

/** Pour le responsable : les rendez-vous clients de demain, avec le rappel prêt à envoyer. */
export function RappelsDemain({ t }: { t: Tableau }) {
  const [envoyes, setEnvoyes] = useStocke<string[]>(`fx-rappels-rdv-${t.structure.id}`, []);
  const clients = new Map((t.clients ?? []).map((c) => [c.id, c]));
  const l = (t.missions ?? []).filter((m) => m.jour === demain() && m.client && clients.get(m.client) && clients.get(m.client)!.rappels !== false);
  if (!l.length) return null;
  const reste = l.filter((m) => !envoyes.includes(m.id)).length;
  return (
    <Bloc titre={T("Rappels des rendez-vous de demain")} nombre={reste || undefined} range>
      <ul className="space-y-2">
        {l.map((m) => {
          const c = clients.get(m.client!)!;
          const texte = T("Bonjour {a}, petit rappel : {b} passe chez vous demain{c}. À demain !", { a: c.nom, b: entreprise(t), c: m.heure ? ` ${T("vers {a}", { a: m.heure })}` : "" });
          return (
            <li key={m.id} className={`space-y-2 rounded-lg p-3 ${envoyes.includes(m.id) ? "bg-brume" : "border-2 border-trait bg-white"}`}>
              <p className="font-semibold">{c.nom}{m.heure ? ` · ${m.heure}` : ""}{envoyes.includes(m.id) ? ` · ${T("rappel envoyé")}` : ""}</p>
              <Envoyer c={c} texte={texte} sujet={T("Rendez-vous de demain")} fait={() => setEnvoyes([...envoyes.filter((x) => x !== m.id), m.id].slice(-200))} />
            </li>
          );
        })}
      </ul>
    </Bloc>
  );
}

// ---------------- Entretiens annuels ----------------

/** Contrats à prévoir : en retard ou dans les 30 jours. */
export const entretiensProches = (t: Tableau) => (t.contrats_entretien ?? []).filter((x) => joursAvant(x.prochain) <= 30);

export function EntretiensAPrevoir({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const l = entretiensProches(t);
  const clients = new Map((t.clients ?? []).map((c) => [c.id, c]));
  if (!l.length) return null;
  return (
    <Bloc titre={T("Entretiens annuels à prévoir")} nombre={l.length} range>
      <ul className="space-y-2">
        {l.map((x) => {
          const c = clients.get(x.client);
          if (!c) return null;
          const quoi = x.libelle || TYPES_ENTRETIEN[x.type];
          const j = joursAvant(x.prochain);
          const texte = T("Bonjour {a}, l'entretien annuel de votre {b} arrive ({c}). Quand pouvons-nous passer ? {d}", { a: c.nom, b: quoi.toLowerCase(), c: jourLong(x.prochain), d: entreprise(t) });
          return (
            <li key={x.id} className="space-y-2 rounded-lg border-2 border-trait bg-white p-3">
              <p className="font-semibold">{c.nom} · {quoi}</p>
              <p className={j < 0 ? "font-semibold text-perte" : ""}>{j < 0 ? T("En retard depuis le {a}", { a: jourLong(x.prochain) }) : T("Prévu le {a}", { a: jourLong(x.prochain) })}</p>
              <Envoyer c={c} texte={texte} sujet={T("Entretien annuel : {a}", { a: quoi })} />
              <Bouton style="clair" onClick={() => faire("contrat_fait", { p_id: x.id }, T("Entretien fait. Le prochain est noté."))}>{T("Entretien fait")}</Bouton>
            </li>
          );
        })}
      </ul>
    </Bloc>
  );
}

/** Dans la fiche d'un client : ses entretiens annuels, ses préférences, sa remise. */
export function FideliteClient({ t, faire, c }: Pick<PropsPro, "t" | "faire"> & { c: ClientPro }) {
  const contrats = (t.contrats_entretien ?? []).filter((x) => x.client === c.id);
  const [ajout, setAjout] = useState<"" | "contrat" | "pref">("");
  const [type, setType] = useState("chaudiere");
  const [libelle, setLibelle] = useState("");
  const [prochain, setProchain] = useState("");
  const [mois, setMois] = useState("12");
  const [pref, setPref] = useState(c.preferences ?? "");
  const [remise, setRemise] = useState(c.remise != null ? String(c.remise).replace(".", ",") : "");
  return (
    <div className="space-y-2">
      {(c.preferences || c.remise) && (
        <p className="rounded-lg bg-brume p-3 text-sm">
          {c.preferences && <span className="block whitespace-pre-line"><b>{T("À savoir")} :</b> {c.preferences}</span>}
          {c.remise ? <span className="block"><b>{T("Client fidèle")} :</b> {T("remise de {a} %", { a: String(c.remise).replace(".", ",") })}</span> : null}
        </p>
      )}
      {contrats.map((x) => (
        <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brume p-3 text-sm">
          <span><b>{x.libelle || TYPES_ENTRETIEN[x.type]}</b> · {T("prochain le {a}", { a: jourLong(x.prochain) })} · {T("tous les {a} mois", { a: x.mois })}</span>
          <button type="button" onClick={() => confirm(T("Retirer cet entretien ?")) && faire("supprimer_contrat", { p_id: x.id }, T("Retiré."))} className="min-h-11 underline underline-offset-4">{T("Retirer")}</button>
        </div>
      ))}
      {ajout === "contrat" ? (
        <Formulaire bouton={T("Ajouter l'entretien")} annuler={() => setAjout("")} envoyer={async () => {
          if (!prochain) return T("Indiquez la date du prochain entretien.");
          const n = Number(mois);
          if (!(n >= 1 && n <= 60)) return T("Une quantité ou un prix n'est pas valable.");
          if (await faire("contrat_entretien", { p_structure: t.structure.id, p_id: null, p_client: c.id, p_type: type, p_libelle: libelle, p_prochain: prochain, p_mois: n }, T("Entretien ajouté."))) { setAjout(""); setLibelle(""); setProchain(""); }
        }}>
          <Choix nom={T("Type d'entretien")} valeur={type} changer={setType} options={Object.keys(TYPES_ENTRETIEN).map((k) => [k, TYPES_ENTRETIEN[k]])} />
          <Texte nom={T("Précision (facultatif)")} maxLength={120} placeholder={T("Chaudière gaz Saunier Duval…")} valeur={libelle} changer={setLibelle} />
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={T("Prochain entretien")} type="date" valeur={prochain} changer={setProchain} />
            <Texte nom={T("Tous les … mois")} inputMode="numeric" valeur={mois} changer={setMois} />
          </div>
        </Formulaire>
      ) : ajout === "pref" ? (
        <Formulaire bouton={T("Enregistrer")} annuler={() => setAjout("")} envoyer={async () => {
          const r = remise.trim() ? Number(remise.replace(",", ".")) : null;
          if (r !== null && !(r >= 0 && r <= 50)) return T("La remise doit être entre 0 et 50 %.");
          if (await faire("client_fidelite", { p_client: c.id, p_preferences: pref, p_remise: r }, T("Enregistré."))) setAjout("");
        }}>
          <label className="block">
            <span className="block font-semibold">{T("Ce que le client préfère")}</span>
            <textarea value={pref} maxLength={500} rows={3} onChange={(e) => setPref(e.currentTarget.value)} placeholder={T("Appeler avant de venir, chien dans le jardin, se garer devant le portail…")} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3" />
          </label>
          <Texte nom={T("Remise de client fidèle (%)")} inputMode="decimal" placeholder={T("Aucune")} valeur={remise} changer={setRemise} />
          <p className="text-sm text-gris">{T("Les préférences sont montrées à l'équipe avant l'intervention. N'écrivez rien sur la santé du client.")}</p>
        </Formulaire>
      ) : (
        <div className="flex flex-wrap gap-x-4">
          <button type="button" onClick={() => setAjout("contrat")} className="min-h-11 font-semibold underline underline-offset-4">{T("Ajouter un entretien annuel")}</button>
          <button type="button" onClick={() => setAjout("pref")} className="min-h-11 font-semibold underline underline-offset-4">{T("Préférences et remise")}</button>
        </div>
      )}
    </div>
  );
}

// ---------------- Un an après ----------------

/** Les clients facturés il y a un an : un petit message pour garder le lien. */
export function UnAnApres({ t }: { t: Tableau }) {
  const [faits, setFaits] = useStocke<string[]>(`fx-un-an-${t.structure.id}`, []);
  const clients = new Map((t.clients ?? []).map((c) => [c.id, c]));
  const vus = new Set<string>();
  const l = (t.ventes ?? [])
    .filter((v) => v.type === "facture" && v.statut === "emis" && v.emis && v.client_id && clients.has(v.client_id))
    .filter((v) => { const j = -joursAvant(v.emis!.slice(0, 10)); return j >= 335 && j <= 395; })
    .filter((v) => !faits.includes(v.id) && !vus.has(v.client_id!) && (vus.add(v.client_id!), true))
    .slice(0, 20);
  if (!l.length) return null;
  return (
    <Bloc titre={T("Un an après les travaux")} nombre={l.length} range>
      <p className="text-sm">{T("Ces clients ont été facturés il y a environ un an. Un petit message entretient la relation.")}</p>
      <ul className="space-y-2">
        {l.map((v) => {
          const c = clients.get(v.client_id!)!;
          const texte = T("Bonjour {a}, cela fait un an que nous sommes intervenus chez vous. Tout se passe bien ? N'hésitez pas si vous avez besoin de nous. {b}", { a: c.nom, b: entreprise(t) });
          return (
            <li key={v.id} className="space-y-2 rounded-lg border-2 border-trait bg-white p-3">
              <p className="font-semibold">{c.nom} · {v.objet || v.numero}</p>
              <Envoyer c={c} texte={texte} sujet={T("Des nouvelles de vos travaux")} fait={() => setFaits([...faits, v.id].slice(-300))} />
              <button type="button" onClick={() => setFaits([...faits, v.id].slice(-300))} className="min-h-11 text-sm underline underline-offset-4">{T("Ne plus proposer")}</button>
            </li>
          );
        })}
      </ul>
    </Bloc>
  );
}

/** Ce que le client préfère, montré à l'équipe avant d'arriver. */
export function APrevoirChezClient({ pref }: { pref?: string | null }) {
  if (!pref) return null;
  return <p className="whitespace-pre-line rounded-lg border-s-8 border-s-signal bg-white p-3 text-sm"><b>{T("À savoir avant d'arriver")} :</b> {pref}</p>;
}
