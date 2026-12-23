"use client";
// Accès du chantier (digicode, stationnement, animal…) et registre des clés confiées par le client.
import { useState } from "react";
import { Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { locale, t as T } from "@/lib/langue";
import type { Cle, Projet, PropsPro } from "@/lib/pro";

const CHAMPS: [keyof NonNullable<Projet["acces"]>, string, string][] = [
  ["entree", "Entrée", "Digicode, portail, interphone, gardien…"],
  ["cles", "Clés", "Boîte à clés, chez le voisin, à prendre au bureau…"],
  ["stationnement", "Stationnement", "Où se garer, place livraison, badge parking…"],
  ["etage", "Étage", "Étage, ascenseur, escalier étroit…"],
  ["animal", "Animal", "Chien, chat à ne pas laisser sortir…"],
  ["dispo", "Quand le client est là", "Par exemple : le matin, jamais le mercredi"],
  ["consignes", "Autres consignes", "Bruit, horaires de l'immeuble, chaussures…"],
];
const quand = (iso: string) => new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Ce qu'il faut savoir avant d'arriver, visible par toute l'équipe (pas par le lien du sous-traitant). */
export function AccesChantier({ p, faire, chef }: Pick<PropsPro, "faire"> & { p: Projet; chef: boolean }) {
  const [modifier, setModifier] = useState(false);
  const [a, setA] = useState<NonNullable<Projet["acces"]>>(p.acces ?? {});
  const rempli = CHAMPS.filter(([k]) => p.acces?.[k]);
  if (modifier) {
    return (
      <Formulaire bouton={T("Enregistrer")} annuler={() => setModifier(false)} envoyer={async () => { if (await faire("acces_chantier", { p_id: p.id, p_acces: a }, T("Accès enregistrés."))) setModifier(false); }}>
        <p className="text-sm text-gris">{T("Visible par toute l'équipe. N'écrivez jamais un code d'alarme ici.")}</p>
        {CHAMPS.map(([k, n, aide]) => <Texte key={k} nom={T(n)} placeholder={T(aide)} maxLength={200} valeur={a[k] ?? ""} changer={(x) => setA({ ...a, [k]: x })} />)}
      </Formulaire>
    );
  }
  return (
    <div className="space-y-1">
      {rempli.length > 0 && (
        <dl className="space-y-1 rounded-lg border-s-8 border-s-signal bg-brume p-3">
          {rempli.map(([k, n]) => <div key={k}><dt className="inline font-semibold">{T(n)} : </dt><dd className="inline wrap-anywhere">{p.acces?.[k]}</dd></div>)}
        </dl>
      )}
      {chef && <button type="button" onClick={() => { setA(p.acces ?? {}); setModifier(true); }} className="min-h-11 font-semibold underline underline-offset-4">{rempli.length ? T("Modifier les accès") : T("Ajouter les accès : digicode, stationnement, animal…")}</button>}
    </div>
  );
}

function UneCle({ c, t, faire, chef }: Pick<PropsPro, "t" | "faire"> & { c: Cle; chef: boolean }) {
  const [donner, setDonner] = useState(false);
  const [a, setA] = useState("");
  const peut = chef || c.membre === t.moi.id;
  return (
    <li className="space-y-1 rounded-lg bg-white p-3">
      <p className="font-semibold wrap-anywhere">{c.libelle}</p>
      <p className="text-sm">{c.rendue ? T("Rendues au client le {a}", { a: quand(c.rendue) }) : c.membre ? T("Chez {a} depuis le {b}", { a: c.nom ?? "", b: quand(c.depuis) }) : T("Au bureau depuis le {a}", { a: quand(c.depuis) })}</p>
      {!c.rendue && peut && !donner && (
        <div className="flex flex-wrap gap-x-4">
          <button type="button" onClick={() => setDonner(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Donner à…")}</button>
          <button type="button" onClick={() => confirm(T("Les clés ont bien été rendues au client ?")) && faire("cle_bouger", { p_id: c.id, p_membre: null, p_rendue: true }, T("Clés rendues au client."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Rendues au client")}</button>
        </div>
      )}
      {donner && (
        <div className="space-y-2">
          <Choix nom={T("À qui ?")} valeur={a} changer={setA} vide={T("Rangées au bureau")} options={t.membres.filter((m) => m.id !== c.membre).map((m) => [m.id, m.nom])} />
          <div className="grid grid-cols-2 gap-2">
            <Bouton onClick={async () => { if (await faire("cle_bouger", { p_id: c.id, p_membre: a || null, p_rendue: false }, T("C'est noté."))) setDonner(false); }}>{T("Confirmer")}</Bouton>
            <Bouton style="clair" onClick={() => setDonner(false)}>{T("Annuler")}</Bouton>
          </div>
        </div>
      )}
      {c.historique.length > 1 && (
        <details className="text-sm text-gris">
          <summary className="min-h-9 cursor-pointer">{T("Historique ({a})", { a: c.historique.length })}</summary>
          <ul>{c.historique.map((h, i) => <li key={i}>{quand(h.quand)} · {h.vers === "client" ? T("rendues au client") : h.vers ? T("données à {a}", { a: h.vers }) : T("au bureau")} ({h.par})</li>)}</ul>
        </details>
      )}
    </li>
  );
}

/** Les clés de ce chantier : le chef les note, puis on suit qui les a. */
export function ClesChantier({ t, faire, p, chef }: Pick<PropsPro, "t" | "faire"> & { p: Projet; chef: boolean }) {
  const [nouveau, setNouveau] = useState(false);
  const [libelle, setLibelle] = useState("");
  const [membre, setMembre] = useState("");
  const l = (t.cles ?? []).filter((c) => c.projet === p.id);
  if (!chef && l.length === 0) return null;
  return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <h4 className="font-semibold">{T("Clés du client ({a})", { a: l.filter((c) => !c.rendue).length })}</h4>
      {l.length > 0 && <ul className="space-y-2">{l.map((c) => <UneCle key={c.id} c={c} t={t} faire={faire} chef={chef} />)}</ul>}
      {chef && (nouveau ? (
        <Formulaire bouton={T("Noter les clés")} annuler={() => setNouveau(false)} envoyer={async () => {
          if (await faire("cle", { p_structure: t.structure.id, p_projet: p.id, p_libelle: libelle, p_membre: membre || null }, T("Clés notées."))) { setNouveau(false); setLibelle(""); }
        }}>
          <Texte nom={T("Quelles clés ?")} placeholder={T("Par exemple : 2 clés porte d'entrée et badge garage")} maxLength={160} valeur={libelle} changer={setLibelle} />
          <Choix nom={T("Qui les a ?")} valeur={membre} changer={setMembre} vide={T("Rangées au bureau")} options={t.membres.map((m) => [m.id, m.nom])} />
        </Formulaire>
      ) : <button type="button" onClick={() => setNouveau(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Le client nous confie des clés")}</button>)}
    </div>
  );
}

/** Ma journée : les clés que j'ai sur moi. */
export function MesCles({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const l = (t.cles ?? []).filter((c) => !c.rendue && c.membre === t.moi.id);
  if (!l.length) return null;
  return (
    <div className="space-y-2 rounded-lg border-s-8 border-s-signal bg-white p-3">
      <h3 className="text-lg font-extrabold">{T("Clés que vous avez ({a})", { a: l.length })}</h3>
      <ul className="space-y-2">{l.map((c) => <UneCle key={c.id} c={{ ...c, libelle: `${c.libelle}${c.projet ? ` · ${t.projets.find((x) => x.id === c.projet)?.nom ?? ""}` : ""}` }} t={t} faire={faire} chef={false} />)}</ul>
    </div>
  );
}
