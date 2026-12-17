// Prix d'une station française sur 30 jours : l'État garde un fichier par jour pendant 30 jours.
// On lit un fichier par semaine, gardé en mémoire : quelques téléchargements par jour en tout.
import { cleStation } from "@/lib/enseignes";
import { heureParis, telechargerPrix } from "@/lib/stations";
import type { Carburant, PointPrix } from "@/lib/types";

const JOURS = [29, 22, 15, 8, 1];
type Jour = Map<string, Partial<Record<Carburant, number>>>;
const cache = new Map<string, Promise<Jour>>();

async function lire(date: string): Promise<Jour> {
  const stations = await telechargerPrix(`https://donnees.roulez-eco.fr/opendata/jour/${date.replaceAll("-", "")}`);
  return new Map(stations.map((s) => [cleStation(s.id), s.prix]));
}

function jour(date: string): Promise<Jour> {
  let p = cache.get(date);
  if (!p) {
    p = lire(date);
    cache.set(date, p);
    // Un échec n'est retenté qu'au bout d'une minute.
    p.catch(() => setTimeout(() => cache.delete(date), 60_000));
  }
  return p;
}

export async function historique(id: string, carburant: Carburant): Promise<PointPrix[]> {
  const dates = JOURS.map((j) => heureParis(Date.now() - j * 86_400_000).slice(0, 10));
  for (const d of cache.keys()) if (d < dates[0]) cache.delete(d);
  const lus = await Promise.allSettled(dates.map(jour));
  if (lus.every((l) => l.status === "rejected")) throw new Error("Historique indisponible");
  return lus.flatMap((l, i) => {
    const prix = l.status === "fulfilled" ? l.value.get(cleStation(id))?.[carburant] : undefined;
    return prix ? [{ date: dates[i], prix }] : [];
  });
}
