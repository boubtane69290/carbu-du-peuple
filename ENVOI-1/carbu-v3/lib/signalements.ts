"use client";
// Signalements des conducteurs : pénurie, station fermée, prix, AdBlue, cartes. Sans compte.
// Ils passent par la même base que l'Espace Pro ; tant qu'elle n'est pas branchée, tout ceci reste invisible.
import { useEffect, useSyncExternalStore } from "react";
import { appelPublic, proConfigure } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";

export const signalementsActifs = proConfigure;

export type Sujet = "carburant" | "station" | "prix" | "adblue" | "carte";
export interface Avis {
  station: string;
  sujet: Sujet;
  objet: string;
  pour: number;
  contre: number;
  quand: string;
  prix: number | null;
  devise: string | null;
}

const VIDE: Avis[] = [];
const avis = new Map<string, Avis[]>();
const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());
const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => void abonnes.delete(f);
};

async function charger(ids: string[]) {
  const lus = (await appelPublic<Avis[]>("fx_lire", { p_stations: ids })) ?? [];
  for (const id of ids) avis.set(id, lus.filter((a) => a.station === id));
  prevenir();
}

/** Lit les avis des stations affichées. Une panne ne se voit pas : les prix officiels suffisent. */
export function useChargerAvis(ids: string[]) {
  const cle = ids.join(",");
  useEffect(() => {
    if (!signalementsActifs || !cle) return;
    const liste = cle.split(",");
    for (let i = 0; i < liste.length; i += 200) charger(liste.slice(i, i + 200)).catch(() => {});
  }, [cle]);
}

/** Change à chaque nouvelle lecture : à utiliser pour retrier une liste. */
let version = 0;
abonnes.add(() => version++);
export const useVersionAvis = () => useSyncExternalStore(abonner, () => version, () => 0);
export const avisDe = (id: string) => avis.get(id) ?? VIDE;
export const useAvis = (id: string): Avis[] => useSyncExternalStore(abonner, () => avisDe(id), () => VIDE);

export const trouver = (liste: Avis[], sujet: Sujet, objet = "") => liste.find((a) => a.sujet === sujet && a.objet === objet);
/** « sûr » à partir de 2 personnes d'accord ; une seule reste « à confirmer ». */
export const conteste = (a: Avis | undefined): "sur" | "a confirmer" | null => (!a || a.contre <= a.pour ? null : a.contre - a.pour >= 2 ? "sur" : "a confirmer");

/** Une station sans le carburant demandé, ou fermée, d'après au moins 2 conducteurs. */
export const aEviter = (id: string, carburant: string) => conteste(trouver(avisDe(id), "carburant", carburant)) === "sur" || conteste(trouver(avisDe(id), "station")) === "sur";

export interface Envoi {
  station: string;
  sujet: Sujet;
  objet?: string;
  oui: boolean;
  prix?: number;
  devise?: string;
}

/** Envoie un signalement et renvoie le nombre de coups de main donnés depuis ce téléphone. */
export function useSignaler(): [(e: Envoi) => Promise<number>, number] {
  const [auteur, setAuteur] = useStocke<string>("auteur", "");
  const [aides, setAides] = useStocke<number>("aides", 0);
  async function envoyer(e: Envoi) {
    let moi = auteur;
    if (!moi) setAuteur((moi = crypto.randomUUID()));
    await appelPublic("fx_signaler", { p_station: e.station, p_sujet: e.sujet, p_objet: e.objet ?? "", p_oui: e.oui, p_auteur: moi, p_prix: e.prix ?? null, p_devise: e.devise ?? null });
    await charger([e.station]).catch(() => {});
    setAides(aides + 1);
    return aides + 1;
  }
  return [envoyer, aides];
}
