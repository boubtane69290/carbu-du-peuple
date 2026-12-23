// Horaires d'ouverture d'une station, et réponse à « est-ce ouvert maintenant ? ».

/** Du lundi (0) au dimanche (6) : plages [ouverture, fermeture] en minutes, [] si fermé, null si inconnu. */
export type Semaine = ([number, number][] | null)[];

export interface Ouverture {
  ouvert: boolean;
  /** Heure du prochain changement, "21:00", si elle est connue et aujourd'hui. */
  a?: string;
}

const JOUR = 1440;
export const minutes = (h: string | undefined): number | null => {
  const m = /^(\d{1,2})[.:h](\d{2})$/.exec(h?.trim() ?? "");
  return m && Number(m[1]) <= 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const heure = (m: number) => `${String(Math.floor((m % JOUR) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Une plage « 01.00-01.00 » est un champ mal rempli : on l'ignore. */
export function plage(ouverture: string | undefined, fermeture: string | undefined): [number, number] | null {
  const a = minutes(ouverture);
  const b = minutes(fermeture);
  return a === null || b === null || a === b ? null : [a, b];
}

/** "L-D: 24H", "L-V: 06:00-22:00; S: 07:00-14:00 y 16:00-20:00" : horaires espagnols. */
export function horairesEspagne(texte: string): Semaine | undefined {
  const semaine: Semaine = [null, null, null, null, null, null, null];
  for (const bloc of texte.toUpperCase().split(";")) {
    const m = /^\s*([LMXJVSD])(?:-([LMXJVSD]))?\s*:\s*(.+)$/.exec(bloc);
    if (!m) continue;
    const debut = "LMXJVSD".indexOf(m[1]);
    const fin = m[2] ? "LMXJVSD".indexOf(m[2]) : debut;
    const plages: [number, number][] = /24\s*H/.test(m[3])
      ? [[0, JOUR]]
      : [...m[3].matchAll(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g)].map((x) => plage(x[1], x[2])).filter((p) => p !== null);
    if (plages.length === 0) continue;
    for (let j = debut; j <= fin; j++) semaine[j] = plages;
  }
  if (semaine.every((j) => j === null)) return undefined;
  // Un jour absent alors que les autres sont donnés : la station est fermée ce jour-là.
  return semaine.map((j) => j ?? []);
}

const formats = new Map<string, Intl.DateTimeFormat>();
function moment(ms: number, fuseau: string): { jour: number; min: number } {
  let f = formats.get(fuseau);
  if (!f) formats.set(fuseau, (f = new Intl.DateTimeFormat("en-GB", { timeZone: fuseau, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })));
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return { jour: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday), min: Number(p.hour) * 60 + Number(p.minute) };
}

/** null : horaires inconnus. Les jours fériés ne sont pas connus des stations. */
export function ouverture(s: Semaine | undefined, ms = Date.now(), fuseau = "Europe/Paris"): Ouverture | null {
  if (!s) return null;
  const { jour, min } = moment(ms, fuseau);
  const hier = s[(jour + 6) % 7] ?? [];
  const auj = s[jour];
  // Une plage qui passe minuit (06:00-02:00) déborde sur le lendemain.
  for (const [a, b] of hier) if (b < a && min < b) return { ouvert: true, a: heure(b) };
  if (auj === null) return null;
  for (const [a, b] of auj) {
    const fin = b < a ? b + JOUR : b;
    if (min >= a && min < fin) {
      // Deux plages collées (06:30-13:30 puis 13:30-20:30) n'en font qu'une.
      let f = fin;
      for (let i = 0; i < auj.length; i++) for (const [c, d] of auj) if (c === f && d > c) f = d;
      return a === 0 && f >= JOUR - 1 ? { ouvert: true } : { ouvert: true, a: heure(f) };
    }
  }
  const suite = auj.map(([a]) => a).filter((a) => a > min).sort((x, y) => x - y)[0];
  return suite === undefined ? { ouvert: false } : { ouvert: false, a: heure(suite) };
}

/** Fermée en ce moment, sans automate pour payer par carte : elle ne peut pas être la meilleure, elle passe en bas. */
export const fermeeMaintenant = (s: { ouverture?: Ouverture | null; automate24h?: boolean }) => s.ouverture?.ouvert === false && !s.automate24h;
