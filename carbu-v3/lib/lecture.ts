"use client";
// Lecture automatique d'un ticket de carburant, gratuite et faite sur le téléphone : la photo n'est envoyée à personne.
// Le lecteur (Tesseract, licence Apache 2.0) est téléchargé chez jsDelivr au premier usage, environ 5 Mo.
import { procheEuro } from "@/lib/format";
import type { Mot } from "@/lib/releve";

const LECTEUR = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const EMPREINTE = "sha256-qOKZGNCYsrBuEBK9rv+0rsBEXF1WVHCQI+C9H0QqgOg=";
const DELAI_MS = 90_000;

export interface TicketLu {
  litres?: number;
  prix?: number; // par litre
  montant?: number;
  quand?: string; // AAAA-MM-JJTHH:mm, heure du ticket
  numero?: string; // du ticket ou de la facture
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
export function analyserTicket(brut: string, devise = "EUR"): TicketLu {
  // Un litre peut coûter 7 zlotys ou 14 dirhams : le prix ressemble alors aux litres.
  const autre = !procheEuro(devise);
  const E = `(?:€|EUR|${devise})`;
  const prixMax = autre ? 99_999 : 4;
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
    new RegExp(`(?:PRIX\\s*(?:AU\\s*LITRE|UNITAIRE|UNIT\\.?|/\\s*L(?:ITRE)?)?|P\\.?U\\.?)\\s*(?:TTC)?\\s*[:=]?\\s*(\\d${autre ? "{1,3}" : ""},\\d{2,3})`, "i"),
    new RegExp(`(\\d,\\d{3})\\s*(?:${E}|E)?\\s*\\/\\s*L`, "i"),
  ]);
  let montant = cherche([
    new RegExp(`(?:MONTANT\\s*(?:R[EÉ]EL|TTC|TOTAL)?|TOTAL\\s*(?:TTC)?|NET\\s*[AÀ]\\s*PAYER|A\\s*PAYER)\\s*${E}?\\s*[:=]?\\s*(\\d{1,4},\\d{2})(?!\\d)`, "i"),
    new RegExp(`(\\d{1,4},\\d{2})(?!\\d)\\s*${E}(?!\\s*\\/)`, "i"),
  ]);
  if (litres !== undefined && !(litres >= 1 && litres <= 1500)) litres = undefined;
  if (prix !== undefined && !(prix >= 0.4 && prix <= prixMax)) prix = undefined;
  if (montant !== undefined && !(montant >= 1 && montant <= (autre ? 9_999_999 : 5000))) montant = undefined;

  const coherent = (l?: number, p?: number, m?: number) => l !== undefined && p !== undefined && m !== undefined && proche(l * p, m, Math.max(0.03, m * 0.002));
  if (!coherent(litres, prix, montant)) {
    // Trois nombres du ticket dont l'un est le produit des deux autres : ce sont eux, même sans leur nom.
    // Avec ces monnaies, on ne devine pas : sans leur nom, litres et prix se confondent.
    const tous = autre ? [] : [...texte.matchAll(/(?<![\d,])\d{1,4},\d{2,3}(?![\d,])/g)].map((m) => nombre(m[0]));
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
        if (p >= 0.4 && p <= prixMax) prix = p;
        else litres = prix = undefined; // l'un des deux est mal lu : on ne garde que le montant
      } else if (litres !== undefined && prix !== undefined) montant = deux(litres * prix);
      else if (montant !== undefined && prix !== undefined) litres = deux(montant / prix);
    }
  }
  if (litres !== undefined) r.litres = litres;
  if (prix !== undefined) r.prix = prix;
  if (montant !== undefined) r.montant = montant;

  const quand = lireQuand(brut);
  if (quand) r.quand = quand;
  const numero = lireNumero(brut);
  if (numero) r.numero = numero;
  r.carburant = CARBURANTS.find(([m]) => m.test(brut))?.[1];
  if (!r.carburant) delete r.carburant;
  return r;
}

const p2 = (n: number) => String(n).padStart(2, "0");
/** Les mois écrits en lettres, sans accent : « 12 décembre 2026 » se lit comme « 12/12/2026 ». */
const sansAccent = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
let moisEcrits: Map<string, number> | null = null;
const moisEnLettres = () =>
  (moisEcrits ??= new Map(
    ["fr", "en", "es", "de", "it", "pt", "nl", "tr", "pl", "ro", "hr", "sl"].flatMap((l) =>
      Array.from({ length: 12 }, (_, i) => [sansAccent(new Intl.DateTimeFormat(l, { day: "numeric", month: "long" }).formatToParts(new Date(2026, i, 15)).find((x) => x.type === "month")!.value), i + 1] as [string, number]),
    ),
  ));

/** La date du justificatif, et l'heure si elle est écrite. Les échéances de paiement et les dates impossibles sont écartées. */
export function lireQuand(brut: string, maintenant = Date.now()): string | undefined {
  const dates: { j: number; m: number; a: number; i: number; fin: number; points: number }[] = [];
  const ajouter = (j: number, m: number, a: number, i: number, fin: number) => {
    if (a < 100) a += 2000;
    const jour = new Date(Date.UTC(a, m - 1, j));
    const age = maintenant - jour.getTime();
    if (jour.getUTCDate() !== j || jour.getUTCMonth() !== m - 1 || age <= -86_400_000 || age >= 3 * 366 * 86_400_000) return;
    const avant = brut.slice(Math.max(0, i - 45), i).split("\n").slice(-2).join(" ");
    const points = (/[ée]ch[ée]ance|r[èe]glement|payer avant|valable|commande|circulation|due date|livraison/i.test(avant.slice(-28)) ? -2 : 0) + (/\bdate|factur|invoice|[ée]mis|rechnung|\ble\b|\bdu\b/i.test(avant) ? 1 : 0);
    dates.push({ j, m, a, i, fin, points });
  };
  for (const d of brut.matchAll(/(?<![\d/.\-])([0-3]?\d)\s?[/.\-]\s?([01]?\d)\s?[/.\-]\s?(20\d{2}|\d{2})(?!\d)/g)) ajouter(Number(d[1]), Number(d[2]), Number(d[3]), d.index, d.index + d[0].length);
  for (const d of brut.matchAll(/(?<!\d)(20\d{2})-([01]\d)-([0-3]\d)(?!\d)/g)) ajouter(Number(d[3]), Number(d[2]), Number(d[1]), d.index, d.index + d[0].length);
  for (const d of brut.matchAll(/(?<!\d)([0-3]?\d)(?:er|\.|\s+de)?\s+(\p{L}{3,12})\.?(?:\s+de)?\s+(20\d{2})(?!\d)/giu)) {
    const m = moisEnLettres().get(sansAccent(d[2]));
    if (m) ajouter(Number(d[1]), m, Number(d[3]), d.index, d.index + d[0].length);
  }
  const d = dates.sort((x, y) => y.points - x.points || x.i - y.i)[0];
  if (!d) return undefined;
  const HEURE = /(?<!\d)([01]?\d|2[0-3])\s?[:hH]\s?([0-5]\d)(?!\d)/;
  const h = HEURE.exec(brut.slice(d.fin)) ?? HEURE.exec(brut);
  return `${d.a}-${p2(d.m)}-${p2(d.j)}T${h ? `${p2(Number(h[1]))}:${h[2]}` : "12:00"}`;
}

/** Le numéro de la facture ou du ticket : après « Facture n° », « Invoice No »… Il contient toujours un chiffre. */
export function lireNumero(brut: string): string | undefined {
  const PIECE = "(?:FACTURE|FACT\\.?|INVOICE|RECHNUNGS?|FACTURA|FATTURA|FATURA|FACTUUR|FAKTUR[AY]|RA[CČ]UN|TICKET|RE[CÇ]U|RECEIPT|QUITTANCE|JUSTIFICATIF|DOCUMENT|PI[EÈ]CE)";
  const N = "(?:N\\s?[°ºo0*]\\.?|N[UÚ]M(?:[EÉ]RO|ER|BER|\\.)?|NO\\.?|NR\\.?|#)";
  const VAL = "([A-Z0-9][A-Z0-9\\-/_.]{1,24}(?: \\d{2,10})?)";
  for (const m of [
    new RegExp(`${PIECE}[ \\t]*${N}[ \\t]*[:.]?[ \\t]*${VAL}`, "gi"),
    new RegExp(`${N}[ \\t]*(?:DE[ \\t]+|DU[ \\t]+|D')?(?:LA[ \\t]+)?${PIECE}[ \\t]*[:.]?[ \\t]*${VAL}`, "gi"),
    new RegExp(`${PIECE}[ \\t]*[:#][ \\t]*${VAL}`, "gi"),
    new RegExp(`FACTURE[ \\t]+${VAL}`, "gi"),
  ])
    for (const x of brut.matchAll(m)) {
      const n = x[1].replace(/[.\-/_]+$/, "").trim();
      if (/\d/.test(n) && !/^\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4}/.test(n) && !/^\d{1,2}$/.test(n)) return n;
    }
  return undefined;
}

export interface FactureLue {
  numero?: string;
  quand?: string;
  montant?: number; // TTC
  tva?: number;
  type?: "peage" | "parking" | "lavage" | "adblue" | "garage";
  plaque?: string; // lue sur la facture, quand elle est dans la flotte
  vendeur?: string; // le nom du commerce ou de l'entreprise, en haut de la facture
  adresse?: string; // son adresse
  client?: { nom: string; adresse?: string }; // à qui la facture est adressée
}

const RUE = /\b\d{1,4}\s*(?:bis|ter|[a-z])?\s*,?\s*(?:rue|av(?:enue|\.)?|bd|boulevard|chemin|ch\.|place|pl\.|all[ée]e|route|rte|impasse|quai|cours|faubourg|r[ée]sidence|lotissement|zone|za|zi|zac|parc|via|calle|strasse|stra[ßs]e|street|st\.?|road|rd)\b/i;
const VILLE = /\b(?:F-?)?\d{5}\s+[A-ZÀ-Ü][A-Za-zÀ-ÿ' -]{2,}/;
const MOTS_HAUT = /^(?:facture|ticket|re[çc]u|invoice|rechnung|fattura|factura|bon|devis|date|le\s|n[°ºo]\s|t[ée]l|tel\b|fax|www\.|https?:|e-?mail|siret|siren|tva|rcs|ape|naf|caisse|merci)/i;
const propre = (x: string) => x.replace(/[|_*#=~]+/g, " ").replace(/\s+/g, " ").trim().replace(/^[-–:,. ]+|[-–:,. ]+$/g, "");
/** Le nom en haut de la facture, son adresse, et le client à qui elle est adressée. Rien n'est inventé : sans repère clair, on laisse vide. */
export function lireCoordonnees(brut: string): Pick<FactureLue, "vendeur" | "adresse" | "client"> {
  const r: Pick<FactureLue, "vendeur" | "adresse" | "client"> = {};
  const lignes = brut.split("\n").map(propre).filter(Boolean);
  const adresseApres = (i: number) => {
    const l: string[] = [];
    for (let j = i; j < Math.min(lignes.length, i + 3); j++) {
      if (RUE.test(lignes[j]) || VILLE.test(lignes[j])) l.push(lignes[j]);
      else if (l.length) break;
      if (VILLE.test(lignes[j])) break;
    }
    return l.length ? l.join(", ").slice(0, 200) : undefined;
  };
  // Le client : après « Client : », « Facturé à », « Destinataire », « Bill to »…
  const ETIQ = /^(?:client|facturer?\s*[àa]|factur[ée]e?\s*[àa]|destinataire|adress[ée]e?\s*[àa]|bill(?:ed)?\s*to|sold\s*to|customer|kunde|cliente)\s*:?\s*(.*)$/i;
  let fin = lignes.length;
  for (let i = 0; i < lignes.length; i++) {
    const m = ETIQ.exec(lignes[i]);
    if (!m) continue;
    let nom = propre(m[1]);
    let suite = i + 1;
    if (!nom || /^n[°ºo]|^\d+$/i.test(nom)) { nom = lignes[i + 1] ?? ""; suite = i + 2; }
    if (nom.length >= 2 && /[A-Za-zÀ-ÿ]{2}/.test(nom) && !RUE.test(nom)) {
      r.client = { nom: nom.slice(0, 160) };
      const a = adresseApres(suite);
      if (a) r.client.adresse = a;
      fin = i;
    }
    break;
  }
  // Le vendeur : la première ligne de texte en haut, avant le client.
  const haut = lignes.slice(0, Math.min(6, fin));
  const i = haut.findIndex((l) => l.length >= 3 && /[A-Za-zÀ-ÿ]{3}/.test(l) && !MOTS_HAUT.test(l) && !RUE.test(l) && !VILLE.test(l) && (l.match(/\d/g) ?? []).length < l.length / 3);
  if (i >= 0) {
    r.vendeur = haut[i].slice(0, 120);
    const a = adresseApres(i + 1);
    if (a) r.adresse = a;
  }
  return r;
}

const TYPES_LUS: [RegExp, FactureLue["type"]][] = [
  [/P[EÉ]AGE|AUTOROUTE|\bAPRR\b|\bSANEF\b|\bCOFIROUTE\b|\bASF\b|T[EÉ]L[EÉ]P[EÉ]AGE|\bTOLL\b/i, "peage"],
  [/AD ?BLUE/i, "adblue"],
  [/PARKING|STATIONNEMENT|PARCMETRE|\bINDIGO\b|HORODATEUR/i, "parking"],
  [/GARAGE|VIDANGE|PNEU|R[EÉ]PARATION|MAIN.D.?.?(?:OEUVRE|ŒUVRE)|CARROSSERIE|CONTR[OÔ]LE TECHNIQUE|PLAQUETTES|FREIN|R[EÉ]VISION|WERKSTATT|OFFICINA|TALLER|OFICINA/i, "garage"],
  [/LAVAGE|CAR ?WASH|\bWASH\b/i, "lavage"],
];
const TAUX = [2.1, 2.6, 3, 3.8, 4, 5, 5.5, 6, 7, 8, 8.1, 9, 9.5, 10, 11, 12, 13, 13.5, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27];

/** Numéro, date, total TTC et TVA d'une facture. Le total et la TVA sont recoupés : une TVA impossible est laissée vide. */
export function analyserFacture(brut: string, plaques: string[] = []): FactureLue {
  const r: FactureLue = {};
  // « 1 234,56 », « 1.234,56 », « 1,234.56 » et « 1234.56 » deviennent 1234.56
  const texte = brut
    .replace(/[|]/g, " ")
    .replace(/(\d)\s*([.,])\s+(\d{2})(?!\d)/g, "$1$2$3")
    .replace(/(?<![\d.,])(\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+|\d+)[.,](\d{2})(?![\d.,]*\d)/g, (_, e: string, c: string) => `${e.replace(/\D/g, "")}.${c}`);
  const lignes = texte.split("\n");
  const montants = (l: string) => [...l.matchAll(/(?<![\d.])(\d{1,7}\.\d{2})(?!\d|\s*%)/g)].map((m) => Number(m[1]));
  /** Le dernier montant de la ligne nommée, ou de la ligne juste en dessous. */
  const apres = (motif: RegExp, sauf?: RegExp) => {
    for (let i = 0; i < lignes.length; i++) {
      const m = motif.exec(lignes[i]);
      if (!m || sauf?.test(lignes[i])) continue;
      const n = montants(lignes[i].slice(m.index)).at(-1) ?? (/\d/.test(lignes[i].slice(m.index + m[0].length)) ? undefined : montants(lignes[i + 1] ?? "").at(-1));
      if (n) return n;
    }
    return undefined;
  };
  const HT = /\bH\.?\s?T\b|HORS TAXE|\bNET(?:TO)?BETRAG|SUBTOTAL|SOUS.TOTAL|IMPONIBILE/i;
  let ttc = apres(/NET\s*[AÀ]\s*PAYER|TOTAL\s*[AÀ]\s*PAYER|(?:TOTAL|MONTANT|PRIX)\s*(?:NET\s*)?T\.?\s?T\.?\s?C|GESAMTBETRAG|GRAND TOTAL|TOTAL DUE|AMOUNT DUE|TOTALE? (?:FATTURA|FACTURA|DOCUMENTO)|TOTAL A PAGAR|TE BETALEN|DO ZAP[LŁ]ATY|TOTAL DE PLAT[AĂ]/i);
  const ht = apres(/(?:TOTAL|MONTANT)\s*(?:NET\s*)?H\.?\s?T\b|TOTAL HORS TAXE|SUBTOTAL|NETTOBETRAG|IMPONIBILE|BASE IMPONIBLE/i);
  const TVA = /\bT\.?V\.?A\.?|\bVAT\b|MWST|\bI\.?V\.?A\.?\b|\bBTW\b|\bKDV\b|\bPDV\b|\bDDV\b/i;
  const tvas = [apres(/(?:TOTAL|MONTANT)\s*(?:DE LA\s*)?(?:T\.?V\.?A|VAT|IVA|MWST)/i, /INTRACOM/i), ...lignes.filter((l) => TVA.test(l) && !/INTRACOM|N\s?[°ºo]\s*(?:DE\s*)?T\.?V\.?A|VAT (?:NO|REG|NUMBER)/i.test(l)).map((l) => montants(l.slice(TVA.exec(l)!.index)).at(-1))].filter((x): x is number => !!x);
  if (!ttc) ttc = apres(/\bTOTAL|TOTALE|SUMME|TOPLAM|TOTAAL|RAZEM|UKUPNO|SKUPAJ|SAMTALS|MONTANT|[AÀ] PAYER/i, new RegExp(`${HT.source}|${TVA.source}|REMISE|ACOMPTE`, "i"));
  if (!ttc) {
    // Sans le mot « total » : le seul montant, s'il n'y en a qu'un, ou celui suivi de la monnaie.
    const tous = [...new Set(montants(texte))];
    const signe = /(\d{1,7}\.\d{2})\s*(?:€|EUR\b)/i.exec(texte);
    ttc = tous.length === 1 ? tous[0] : signe ? Number(signe[1]) : undefined;
  }
  if (ttc && ht && ht > ttc) ttc = undefined; // l'un des deux est mal lu
  const possible = (t?: number) => {
    if (!t || !ttc || t >= ttc) return false;
    const pct = (t / (ttc - t)) * 100;
    return TAUX.some((x) => Math.abs(((ttc! - t) * x) / 100 - t) <= 0.03) || (ht !== undefined && Math.abs(ht + t - ttc) <= 0.02 && pct < 30);
  };
  const deduite = ttc && ht ? deux(ttc - ht) : undefined;
  const tva = possible(deduite) ? deduite : tvas.find(possible);
  if (ttc && ttc > 0) r.montant = ttc;
  if (tva) r.tva = tva;
  const numero = lireNumero(brut);
  if (numero) r.numero = numero;
  const quand = lireQuand(brut);
  if (quand) r.quand = quand;
  const type = TYPES_LUS.find(([m]) => m.test(brut))?.[1];
  if (type) r.type = type;
  const colle = brut.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const plaque = plaques.filter((p) => p.replace(/[^A-Za-z0-9]/g, "").length >= 5 && colle.includes(p.toUpperCase().replace(/[^A-Z0-9]/g, "")));
  if (plaque.length === 1) r.plaque = plaque[0];
  return { ...r, ...lireCoordonnees(brut) };
}

type Lecteur = { createWorker: (langue: string) => Promise<{ recognize: (image: string) => Promise<{ data: { text: string; words?: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }[] } }>; setParameters: (p: Record<string, string>) => Promise<unknown>; terminate: () => Promise<unknown> }> };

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

/** Mots de plusieurs images et leur place, lues l'une après l'autre avec le même lecteur. */
export async function lireMots(images: string[], avance: (n: number) => void): Promise<Mot[][]> {
  const w = await (await lecteur()).createWorker("fra");
  try {
    await w.setParameters({ tessedit_pageseg_mode: "6" }); // une seule zone : les lignes d'un tableau restent entières
    const pages: Mot[][] = [];
    for (const image of images) {
      avance(pages.length + 1);
      const { words } = (await w.recognize(image)).data;
      pages.push((words ?? []).map((m) => ({ texte: m.text, ...m.bbox })));
    }
    return pages;
  } finally {
    w.terminate().catch(() => {});
  }
}

/** Le texte d'une photo (data:image/jpeg). Échoue si le réseau manque ou si la lecture dure trop longtemps. */
async function lireTexte(image: string, bloc = false): Promise<string> {
  let fin: ReturnType<typeof setTimeout> | undefined;
  const travail = async () => {
    const w = await (await lecteur()).createWorker("fra");
    try {
      if (bloc) await w.setParameters({ tessedit_pageseg_mode: "6" }); // une seule zone : chaque ligne reste entière
      return (await w.recognize(image)).data.text;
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

/** Le kilométrage d'un compteur : le nombre de 3 à 7 chiffres le plus proche du dernier relevé, sans être en dessous. */
export function analyserCompteur(brut: string, dernier: number): number | undefined {
  const nombres = [...brut.replace(/[oO]/g, "0").replace(/[lI|]/g, "1").matchAll(/\d[\d .,']{2,9}\d/g)]
    .map((m) => Number(m[0].replace(/[^\d]/g, "")))
    .filter((n) => n >= 100 && n < 5_000_000);
  const possibles = nombres.filter((n) => n >= dernier && n <= dernier + 20_000).sort((a, b) => a - b);
  return possibles[0];
}

/** `image` : déjà nettoyée par preparerImage. */
export async function lireCompteur(image: string, dernier: number): Promise<number | undefined> {
  const w = await (await lecteur()).createWorker("fra");
  try {
    await w.setParameters({ tessedit_char_whitelist: "0123456789 .,", tessedit_pageseg_mode: "11" });
    return analyserCompteur((await w.recognize(image)).data.text, dernier);
  } finally {
    w.terminate().catch(() => {});
  }
}

export const lireTicket = async (image: string, devise = "EUR"): Promise<TicketLu> => analyserTicket(await lireTexte(image), devise);
/** `image` : déjà nettoyée par preparerImage. */
export const lireFacture = async (image: string, plaques: string[]): Promise<FactureLue> => analyserFacture(await lireTexte(image, true), plaques);
