"use client";
// Alerte prix sur les stations favorites. Sans compte ni serveur : le téléphone vérifie lui-même.
// À l'ouverture partout ; en arrière-plan quand le navigateur le permet (Chrome sur Android, application installée).
import { useEffect, useState } from "react";
import { prixLitre, symbole } from "@/lib/format";
import { langueCourante, t } from "@/lib/langue";
import { deviseDe, paysDeId } from "@/lib/pays";
import { useStocke } from "@/lib/stockage";
import type { Carburant, ReponseFavoris } from "@/lib/types";

export interface Alerte {
  carburant: Carburant;
  seuil: number;
  devise: string;
}
export interface Trouvee {
  nom: string;
  prix: number;
  devise: string;
  carburant: Carburant;
}

const AUCUN: string[] = [];
const CACHE = "fullx-alerte";
const CLE = "/alerte.json";
type Periodique = { register: (nom: string, o: { minInterval: number }) => Promise<void>; unregister: (nom: string) => Promise<void> };

/** Lit l'enregistrement du service worker, sans attendre indéfiniment s'il n'y en a pas. */
async function periodique(): Promise<Periodique | null> {
  const reg = (await navigator.serviceWorker?.getRegistration()) as (ServiceWorkerRegistration & { periodicSync?: Periodique }) | undefined;
  return reg?.periodicSync ?? null;
}

/** Demande l'autorisation. Vrai si le téléphone pourra prévenir application fermée. */
export async function activerArrierePlan(): Promise<boolean> {
  try {
    if (!("Notification" in window) || (await Notification.requestPermission()) !== "granted") return false;
    const p = await periodique();
    if (!p) return false;
    await p.register("alerte-prix", { minInterval: 12 * 3_600_000 });
    return true;
  } catch {
    return false; // application non installée, ou navigateur qui refuse
  }
}

export async function arreterArrierePlan() {
  await periodique().then((p) => p?.unregister("alerte-prix")).catch(() => {});
}

export const idsSuivis = (favoris: string[], devise: string) => favoris.filter((id) => deviseDe(paysDeId(id)) === devise);

/** Vérifie l'alerte à l'ouverture, et transmet ses réglages à l'arrière-plan. */
export function useAlerte(): Trouvee | null {
  const [alerte] = useStocke<Alerte | null>("alerte", null);
  const [favoris] = useStocke<string[]>("favoris", AUCUN);
  const [trouvee, setTrouvee] = useState<{ cle: string; valeur: Trouvee } | null>(null);
  const ids = alerte ? idsSuivis(favoris, alerte.devise).join(",") : "";
  const cle = alerte && ids ? `${alerte.carburant}|${alerte.seuil}|${ids}` : "";

  useEffect(() => {
    if (!("caches" in window)) return;
    if (!cle || !alerte) {
      caches.delete(CACHE).catch(() => {});
      return;
    }
    const reglages = { ids, carburant: alerte.carburant, seuil: alerte.seuil, langue: langueCourante(), titre: t("Alerte prix FULLX"), devise: symbole(alerte.devise) };
    // `dernier` : prix déjà annoncé, pour ne pas prévenir deux fois.
    const garder = (dernier: number | null) => caches.open(CACHE).then((c) => c.put(CLE, Response.json({ ...reglages, dernier }))).catch(() => {});
    garder(null);
    const arret = new AbortController();
    fetch(`/api/stations?ids=${ids}`, { signal: arret.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: ReponseFavoris) => {
        const s = d.stations
          .filter((x) => (x.prix[alerte.carburant]?.valeur ?? Infinity) <= alerte.seuil)
          .sort((a, b) => a.prix[alerte.carburant]!.valeur - b.prix[alerte.carburant]!.valeur)[0];
        garder(s?.prix[alerte.carburant]?.valeur ?? null);
        if (s) setTrouvee({ cle, valeur: { nom: s.enseigne || s.adresse, prix: s.prix[alerte.carburant]!.valeur, devise: alerte.devise, carburant: alerte.carburant } });
      })
      .catch(() => {}); // pas de réseau : l'onglet Favoris le dira
    return () => arret.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  return trouvee?.cle === cle ? trouvee.valeur : null;
}

export const enPrix = (prix: number, devise: string) => `${prixLitre(prix)} ${symbole(devise)}`;
