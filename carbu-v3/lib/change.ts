// Taux de change de la Banque centrale européenne, une fois par jour ouvré. Serveur uniquement.
const URL_BCE = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
export interface Taux {
  date: string;
  taux: Record<string, number>; // pour 1 euro
}
export function parserBce(xml: string): Taux {
  const date = /time=['"](\d{4}-\d\d-\d\d)['"]/.exec(xml)?.[1];
  const taux = Object.fromEntries([...xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)].map((m) => [m[1], Number(m[2])]));
  if (!date || Object.keys(taux).length < 10) throw new Error("BCE : taux introuvables");
  return { date, taux: { EUR: 1, ...taux } };
}
let garde: { quand: number; t: Taux } | null = null;
export async function lireTaux(): Promise<Taux> {
  if (garde && Date.now() - garde.quand < 6 * 3600_000) return garde.t;
  try {
    const rep = await fetch(URL_BCE, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!rep.ok) throw new Error(`BCE : HTTP ${rep.status}`);
    garde = { quand: Date.now(), t: parserBce(await rep.text()) };
  } catch (e) {
    if (!garde) throw e; // sinon, le taux de la veille suffit
  }
  return garde!.t;
}
