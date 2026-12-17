// Quel jour une station est-elle la moins chère ? Serveur uniquement.
// On lit les 28 derniers fichiers de l'État. Chaque prix est comparé à la moyenne des 7 jours autour de lui :
// une hausse ou une baisse générale ne fausse donc pas le résultat.
import { cleStation } from "@/lib/enseignes";
import { departement } from "@/lib/pays";
import { heureParis, telechargerPrix } from "@/lib/stations";
import { type Carburant, CARBURANTS, type MeilleurJour } from "@/lib/types";

const JOURS = 28;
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

let cache: { fin: string; serie: Promise<{ serie: Serie; premier: number }> } | null = null;

async function charger(fin: number): Promise<{ serie: Serie; premier: number }> {
  const dates = Array.from({ length: JOURS }, (_, i) => heureParis(fin - (JOURS - 1 - i) * 86_400_000).slice(0, 10));
  const serie: Serie = new Map();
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
        } catch {
          if (++echecs > 6) throw new Error("Historique indisponible");
        }
      }
    }),
  );
  return { serie, premier: (new Date(`${dates[0]}T12:00Z`).getUTCDay() + 6) % 7 };
}

/** Toutes les stations d'un département en une fois : la réponse est gardée un jour et partagée entre les visiteurs. */
export async function semaine(dep: string, carburant: Carburant): Promise<Record<string, MeilleurJour>> {
  const hier = Date.now() - 86_400_000;
  const fin = heureParis(hier).slice(0, 10);
  if (cache?.fin !== fin) {
    const demande = { fin, serie: charger(hier) };
    cache = demande;
    demande.serie.catch(() => setTimeout(() => cache === demande && (cache = null), 60_000));
  }
  const { serie, premier } = await cache!.serie;
  const k = CARBURANTS.indexOf(carburant);
  const sortie: Record<string, MeilleurJour> = {};
  for (const [id, s] of serie) {
    if (s.dep !== dep) continue;
    const m = meilleurJour(s.prix[k], premier);
    if (m.jour !== null) sortie[id] = m;
  }
  return sortie;
}
