"use client";
// Lecture automatique d'un ticket de carburant, gratuite et faite sur le téléphone : la photo n'est envoyée à personne.
// Le lecteur (Tesseract, licence Apache 2.0) est téléchargé chez jsDelivr au premier usage, environ 5 Mo.

const LECTEUR = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const EMPREINTE = "sha256-qOKZGNCYsrBuEBK9rv+0rsBEXF1WVHCQI+C9H0QqgOg=";
const DELAI_MS = 90_000;

export interface TicketLu {
  litres?: number;
  prix?: number; // par litre
  montant?: number;
  quand?: string; // AAAA-MM-JJTHH:mm, heure du ticket
  carburant?: "Gazole" | "SP95-E10" | "SP95-E5" | "SP98" | "E85" | "GPL" | "GNR";
}

const nombre = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
const proche = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;
const deux = (n: number) => Math.round(n * 100) / 100;

const CARBURANTS: [RegExp, TicketLu["carburant"]][] = [
  [/\bGNR\b|NON ROUTIER/i, "GNR"],
  [/\bE ?85\b|ETHANOL/i, "E85"],
  [/SP ?98|S\.?P\.? ?98|SUPER 98|SANS PLOMB 98/i, "SP98"],
  [/\bE ?10\b/i, "SP95-E10"],
  [/SP ?95|SUPER 95|SANS PLOMB 95/i, "SP95-E5"],
  [/GPL/i, "GPL"],
  [/GAZOLE|GASOIL|GAS-OIL|DIESEL|\bB ?7\b/i, "Gazole"],
];

/** Cherche litres, prix et montant dans le texte lu. Les trois se vérifient entre eux : litres x prix = montant. */
export function analyserTicket(brut: string): TicketLu {
  const texte = brut.replace(/[|]/g, " ").replace(/(\d)\s*[,.]\s*(\d)/g, "$1,$2");
  const r: TicketLu = {};

  const cherche = (motifs: RegExp[]) => {
    for (const m of motifs) {
      const n = nombre(m.exec(texte)?.[1] ?? "NaN");
      if (Number.isFinite(n)) return n;
    }
    return undefined;
  };
  const N = "(\\d{1,4},\\d{1,3})";
  let litres = cherche([new RegExp(`(?:VOLUME|QUANTIT[EÉ]|QT[EÉ]|LITRES?)\\s*(?:\\(?L\\)?)?\\s*[:=]?\\s*${N}`, "i"), new RegExp(`${N}\\s*(?:LITRES?|L)(?![A-Z0-9/])`, "i")]);
  let prix = cherche([
    new RegExp(`(?:PRIX\\s*(?:AU\\s*LITRE|UNITAIRE|UNIT\\.?|/\\s*L(?:ITRE)?)?|P\\.?U\\.?)\\s*(?:TTC)?\\s*[:=]?\\s*(\\d,\\d{2,3})`, "i"),
    /(\d,\d{3})\s*(?:€|EUR|E)?\s*\/\s*L/i,
  ]);
  let montant = cherche([
    new RegExp(`(?:MONTANT\\s*(?:R[EÉ]EL|TTC|TOTAL)?|TOTAL\\s*(?:TTC)?|NET\\s*[AÀ]\\s*PAYER|A\\s*PAYER)\\s*(?:€|EUR)?\\s*[:=]?\\s*(\\d{1,4},\\d{2})(?!\\d)`, "i"),
    /(\d{1,4},\d{2})(?!\d)\s*(?:€|EUR)(?!\s*\/)/i,
  ]);
  if (litres !== undefined && !(litres >= 1 && litres <= 1500)) litres = undefined;
  if (prix !== undefined && !(prix >= 0.4 && prix <= 4)) prix = undefined;
  if (montant !== undefined && !(montant >= 1 && montant <= 5000)) montant = undefined;

  const coherent = (l?: number, p?: number, m?: number) => l !== undefined && p !== undefined && m !== undefined && proche(l * p, m, Math.max(0.03, m * 0.002));
  if (!coherent(litres, prix, montant)) {
    // Trois nombres du ticket dont l'un est le produit des deux autres : ce sont eux, même sans leur nom.
    const tous = [...texte.matchAll(/(?<![\d,])\d{1,4},\d{2,3}(?![\d,])/g)].map((m) => nombre(m[0]));
    const prixPossibles = tous.filter((n) => n >= 0.6 && n <= 3.5);
    recherche: for (const p of prix !== undefined ? [prix, ...prixPossibles] : prixPossibles)
      for (const l of tous) for (const m of tous)
        if (l >= 2 && l !== m && m >= 2 && coherent(l, p, m) && l !== p) {
          [litres, prix, montant] = [l, p, m];
          break recherche;
        }
    if (!coherent(litres, prix, montant)) {
      // Il manque un seul nombre : on le calcule. S'ils se contredisent, le prix au litre est le moins sûr.
      if (litres !== undefined && montant !== undefined) {
        const p = Math.round((montant / litres) * 1000) / 1000;
        if (p >= 0.4 && p <= 4) prix = p;
        else litres = prix = undefined; // l'un des deux est mal lu : on ne garde que le montant
      } else if (litres !== undefined && prix !== undefined) montant = deux(litres * prix);
      else if (montant !== undefined && prix !== undefined) litres = deux(montant / prix);
    }
  }
  if (litres !== undefined) r.litres = litres;
  if (prix !== undefined) r.prix = prix;
  if (montant !== undefined) r.montant = montant;

  const d = /(?<!\d)([0-3]?\d)\s?[/.\-]\s?([01]?\d)\s?[/.\-]\s?(20\d{2}|\d{2})(?!\d)/.exec(brut);
  if (d) {
    const [j, m, a] = [Number(d[1]), Number(d[2]), d[3].length === 2 ? 2000 + Number(d[3]) : Number(d[3])];
    const h = /(?<!\d)([01]?\d|2[0-3])\s?[:hH]\s?([0-5]\d)(?!\d)/.exec(brut.slice(d.index + d[0].length)) ?? /(?<!\d)([01]?\d|2[0-3])\s?[:hH]\s?([0-5]\d)(?!\d)/.exec(brut);
    const p = (n: number) => String(n).padStart(2, "0");
    const jour = new Date(Date.UTC(a, m - 1, j));
    const age = Date.now() - jour.getTime();
    if (jour.getUTCDate() === j && jour.getUTCMonth() === m - 1 && age > -86_400_000 && age < 3 * 366 * 86_400_000) r.quand = `${a}-${p(m)}-${p(j)}T${h ? `${p(Number(h[1]))}:${h[2]}` : "12:00"}`;
  }
  r.carburant = CARBURANTS.find(([m]) => m.test(brut))?.[1];
  if (!r.carburant) delete r.carburant;
  return r;
}

type Lecteur = { createWorker: (langue: string) => Promise<{ recognize: (image: string) => Promise<{ data: { text: string } }>; terminate: () => Promise<unknown> }> };

let charge: Promise<Lecteur> | null = null;
const lecteur = () =>
  (charge ??= new Promise<Lecteur>((ok, ko) => {
    const s = document.createElement("script");
    s.src = LECTEUR;
    s.integrity = EMPREINTE;
    s.crossOrigin = "anonymous";
    s.onload = () => ok((window as unknown as { Tesseract: Lecteur }).Tesseract);
    s.onerror = () => {
      charge = null;
      s.remove();
      ko(new Error("Lecteur indisponible"));
    };
    document.head.append(s);
  }));

/** Lit une photo (data:image/jpeg). Échoue si le réseau manque ou si la lecture dure trop longtemps. */
export async function lireTicket(image: string): Promise<TicketLu> {
  let fin: ReturnType<typeof setTimeout> | undefined;
  const travail = async () => {
    const w = await (await lecteur()).createWorker("fra");
    try {
      return analyserTicket((await w.recognize(image)).data.text);
    } finally {
      w.terminate().catch(() => {});
    }
  };
  const limite = new Promise<never>((_, ko) => (fin = setTimeout(() => ko(new Error("Trop long")), DELAI_MS)));
  try {
    return await Promise.race([travail(), limite]);
  } finally {
    clearTimeout(fin);
  }
}
