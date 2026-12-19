"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { locale, serveur as S, t as T } from "@/lib/langue";

export const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";

export function Champ({ nom, aide, children }: { nom: string; aide?: string; children: ReactNode }) {
  return (
    <label className="block">
      {nom}
      {children}
      {aide && <span className="mt-1 block text-sm text-gris">{aide}</span>}
    </label>
  );
}

export function Texte({ nom, aide, valeur, changer, ...reste }: { nom: string; aide?: string; valeur: string; changer: (v: string) => void; [cle: string]: unknown }) {
  return (
    <Champ nom={nom} aide={aide}>
      <input autoComplete="off" {...reste} className={champ} value={valeur} onChange={(e) => changer(e.currentTarget.value)} />
    </Champ>
  );
}

/** Le ou les carburants du véhicule, bien visibles pour ne pas se tromper à la pompe. */
export function AMettre({ v }: { v: { carburant: string; carburant2?: string | null } }) {
  return (
    <p className="mt-1 inline-block rounded-lg bg-signal px-3 py-1 font-extrabold text-asphalte">
      {T("À mettre : {a}", { a: [v.carburant, v.carburant2].filter(Boolean).map((c) => S(c)).join(" + ") })}
    </p>
  );
}

/** Qui a mis le véhicule hors service, quand et pourquoi. */
export function RaisonHs({ hs }: { hs?: { texte: string; de: string; quand: string } | null }) {
  if (!hs) return null;
  return (
    <div className="border-s-4 border-s-perte ps-3">
      <p className="break-words whitespace-pre-line">{hs.texte}</p>
      <p className="text-sm text-gris">{[hs.de, dateHeure(hs.quand)].join(", ")}</p>
    </div>
  );
}

export function Choix({ nom, valeur, changer, options, vide }: { nom: string; valeur: string; changer: (v: string) => void; options: [string, string][]; vide?: string }) {
  return (
    <Champ nom={nom}>
      <select className={champ} value={valeur} onChange={(e) => changer(e.currentTarget.value)}>
        {vide !== undefined && <option value="">{vide}</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </Champ>
  );
}

const STYLES = {
  fort: "bg-asphalte text-white",
  clair: "border border-gris/60 bg-white",
  danger: "border-2 border-perte bg-white text-perte",
};

export function Bouton({ style = "fort", children, ...reste }: { style?: keyof typeof STYLES; children: ReactNode; [cle: string]: unknown }) {
  return (
    <button type="button" {...reste} className={`min-h-12 w-full rounded-lg px-4 font-semibold disabled:opacity-60 ${STYLES[style]}`}>
      {children}
    </button>
  );
}

/** Formulaire qui se verrouille pendant l'envoi. `envoyer` renvoie un message d'erreur, ou rien. */
export function Formulaire({ envoyer, bouton, children, annuler }: { envoyer: () => Promise<string | void>; bouton: string; children: ReactNode; annuler?: () => void }) {
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  async function soumettre(e: FormEvent) {
    e.preventDefault();
    if (occupe) return;
    setOccupe(true);
    setErreur(null);
    try {
      setErreur(S((await envoyer()) || "") || null);
    } catch (x) {
      setErreur(x instanceof Error ? S(x.message) : T("L'action n'a pas abouti. Réessayez."));
    } finally {
      setOccupe(false);
    }
  }
  return (
    <form onSubmit={soumettre} noValidate className="space-y-3">
      {children}
      {erreur && (
        <p role="alert" className="text-perte">
          {erreur}
        </p>
      )}
      <Bouton type="submit" disabled={occupe}>
        {occupe ? T("Un instant…") : bouton}
      </Bouton>
      {annuler && (
        <Bouton style="clair" onClick={annuler}>{T("Annuler")}</Bouton>
      )}
    </form>
  );
}

export function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-extrabold">{titre}</h2>
      {children}
    </section>
  );
}

export const carte = "space-y-3 rounded-lg border border-trait bg-white p-4";

export const dateHeure = (iso: string) =>
  new Date(iso).toLocaleString(locale(), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const enKmPro = (n: number) => `${n.toLocaleString(locale())} km`;
/** "12 345" -> 12345 ; null si vide ou illisible. */
export const entier = (s: string) => {
  const n = Number(s.replace(/[\s .]/g, ""));
  return s.trim() && Number.isInteger(n) ? n : null;
};
export const nomVehicule = (v: { nom: string; plaque: string }) => (v.nom ? `${v.nom} (${v.plaque})` : v.plaque);
/** Date et heure locales, au format attendu par un champ datetime-local. */
export const maintenantLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Petits onglets dans une page, pour ne pas tout empiler. */
export function SousOnglets<T extends string>({ nom, choix, valeur, changer }: { nom: string; choix: [T, string][]; valeur: T; changer: (v: T) => void }) {
  return (
    <div role="group" aria-label={nom} className="flex flex-wrap gap-2">
      {choix.map(([id, texte]) => (
        <button key={id} type="button" aria-pressed={valeur === id} onClick={() => changer(id)} className={`min-h-11 rounded-lg border px-3 font-semibold ${valeur === id ? "border-asphalte bg-asphalte text-white" : "border-gris/60 bg-white"}`}>
          {texte}
        </button>
      ))}
    </div>
  );
}
