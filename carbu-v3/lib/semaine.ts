// Prix de chaque jour, et jour où une station est la moins chère. Serveur uniquement.
// On lit les 29 derniers fichiers de l'État : avec le prix du moment, cela fait 30 jours.
// Le meilleur jour se calcule sur les 28 derniers. Chaque prix est comparé à la moyenne des 7 jours autour de lui :
// une hausse ou une baisse générale ne fausse donc pas le résultat.
import { cleStation } from "@/lib/enseignes";
import { departement } from "@/lib/pays";
import { heureParis, telechargerPrix } from "@/lib/stations";
import { type Carburant, CARBURANTS, type MeilleurJour } from "@/lib/types";

const JOURS = 29;
const JOURS_MEILLEUR = 28;
const PARALLELE = 4;
const SEUIL = 0.5; // centimes : en dessous, la différence ne vaut pas la peine
type Serie = Map<string, { dep: string; prix: (number | undefined)[][] }>; // [carburant][jour]

/** `serie` : prix de jours qui se suivent, le premier étant le jour `premier` de la semaine (0 = lundi). */
export function meilleurJour(serie: (number | undefined)[], premier: number): MeilleurJour {
  const parJour: number[][] = [[], [], [], [], [], [], []];
  for (let i = 3; i < serie.length - 3; i++) {
    const autour = serie.slice(i - 3, i + 4);
    if (serie[i] === undefined || autour.some((x) => x === undefined)) continue;
    const moyenne = (autour as number[]).reduce((s, x) => s + x, 0) / 7;
    parJour[(premier + i) % 7].push((serie[i]! - moyenne) * 100);
  }
  if (parJour.some((e) => e.length < 3)) return { jour: null, ecart: 0 };
  const moyennes = parJour.map((e) => e.reduce((s, x) => s + x, 0) / e.length);
  const jour = moyennes.indexOf(Math.min(...moyennes));
  // Le jour doit être moins cher à chaque fois, pas seulement en moyenne.
  const net = moyennes[jour] <= -SEUIL && parJour[jour].every((x) => x < 0);
  return net ? { jour, ecart: Math.round(-moyennes[jour] * 10) / 10 } : { jour: null, ecart: 0 };
}

interface Lecture {
  serie: Serie;
  dates: string[];
  lus: boolean[]; // un fichier que l'État n'a pas donné n'est pas un jour sans prix
}
let cache: { fin: string; lecture: Promise<Lecture> } | null = null;

async function charger(fin: number): Promise<Lecture> {
  const dates = Array.from({ length: JOURS }, (_, i) => heureParis(fin - (JOURS - 1 - i) * 86_400_000).slice(0, 10));
  const serie: Serie = new Map();
  const lus = dates.map(() => false);
  let echecs = 0;
  let suivant = 0;
  await Promise.all(
    Array.from({ length: PARALLELE }, async () => {
      while (suivant < dates.length) {
        const i = suivant++;
        try {
          for (const s of await telechargerPrix(`https://donnees.roulez-eco.fr/opendata/jour/${dates[i].replaceAll("-", "")}`)) {
            const cle = cleStation(s.id);
            let x = serie.get(cle);
            if (!x) serie.set(cle, (x = { dep: departement(s.cp), prix: CARBURANTS.map(() => new Array(JOURS)) }));
            CARBURANTS.forEach((c, k) => (x.prix[k][i] = s.prix[c]));
          }
          lus[i] = true;
        } catch {
          if (++echecs > 6) throw new Error("Historique indisponible");
        }
      }
    }),
  );
  return { serie, dates, lus };
}

export interface Mois {
  stations: Record<string, MeilleurJour>;
  dates: string[]; // du plus ancien au plus récent, hier compris
  prix: Record<string, (number | null)[]>; // un prix par date, null si la station n'en avait pas
  complet: boolean;
}

/** Toutes les stations d'un département en une fois : la réponse est gardée un jour et partagée entre les visiteurs. */
export async function semaine(dep: string, carburant: Carburant): Promise<Mois> {
  const hier = Date.now() - 86_400_000;
  const fin = heureParis(hier).slice(0, 10);
  if (cache?.fin !== fin) {
    const demande = { fin, lecture: charger(hier) };
    cache = demande;
    const oublier = (ms: number) => setTimeout(() => cache === demande && (cache = null), ms);
    demande.lecture.then((l) => l.lus.includes(false) && oublier(10 * 60_000), () => oublier(60_000));
  }
  const { serie, dates, lus } = await cache!.lecture;
  const k = CARBURANTS.indexOf(carburant);
  const debut = JOURS - JOURS_MEILLEUR;
  const premier = (new Date(`${dates[debut]}T12:00Z`).getUTCDay() + 6) % 7;
  const garder = <T,>(x: T[]) => x.filter((_, i) => lus[i]);
  const sortie: Mois = { stations: {}, dates: garder(dates), prix: {}, complet: !lus.includes(false) };
  for (const [id, s] of serie) {
    if (s.dep !== dep) continue;
    const jours = garder(Array.from(s.prix[k], (p) => p ?? null));
    if (jours.some((p) => p !== null)) sortie.prix[id] = jours;
    const m = meilleurJour(s.prix[k].slice(debut), premier);
    if (m.jour !== null) sortie.stations[id] = m;
  }
  return sortie;
}
