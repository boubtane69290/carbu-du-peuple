// Relevé de carte carburant (TotalEnergies, DKV, AS 24, UTA, Shell…) comparé aux tickets de l'équipe.
// Tout se passe dans le navigateur : le relevé n'est ni envoyé ni gardé, et les numéros de carte ne sont pas lus.
import { procheEuro } from "@/lib/format";
import { monnaie } from "@/lib/monnaie-pro";
import type { Ticket } from "@/lib/pro";

export interface Paiement {
  ligne: number; // dans le fichier, pour le retrouver
  jour: string; // AAAA-MM-JJ
  heure: string | null;
  plaque: string; // vide si le relevé ne la donne pas
  litres: number;
  montant: number | null;
  station: string;
}

const simple = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
export const plaqueNue = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Du plus précis au plus vague : le premier motif trouvé gagne. */
const COLONNES = {
  date: [/^date (de |d |du |de la )?(transaction|operation|achat|livraison|prise|plein)/, /^(transaction|delivery) date/, /^date( heure)?$/, /^date(?!.*factur)/],
  heure: [/^heure/, /^time/],
  plaque: [/immat/, /plaque/, /registration|licen[cs]e plate|kennzeichen/, /^vehicule|^vehicle/],
  litres: [/^(quantite|qte|volume|litres?|nb litres|quantity|menge)\b/, /litres?\b|volume/],
  montant: [/(montant|total|prix).*ttc/, /(amount|gross).*(incl|gross)|gross amount/, /^(montant|total|amount)( [a-z]{3})?$/],
  station: [/station|site|point de vente|lieu|ville/],
} as const;

function decouper(texte: string): string[][] {
  const t = texte.replace(/^\ufeff/, "");
  const debut = t.split(/\r?\n/).slice(0, 15).join("\n");
  const sep = [";", "\t", ",", "|"].map((s) => [s, debut.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const lignes: string[][] = [[""]];
  let guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    const l = lignes[lignes.length - 1];
    if (c === '"') {
      if (guillemets && t[i + 1] === '"') l[l.length - 1] += t[++i];
      else guillemets = !guillemets;
    } else if (!guillemets && c === sep) l.push("");
    else if (!guillemets && c === "\n") lignes.push([""]);
    else if (c !== "\r") l[l.length - 1] += c;
  }
  return lignes.map((l) => l.map((c) => c.trim()));
}

/** « 1 234,56 », « 1.234,56 », « 1,234.56 » ou « 12.5 ». */
export function lireMontant(s: string | undefined): number | null {
  let x = (s ?? "").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(x)) return null;
  const virgule = x.lastIndexOf(",");
  const point = x.lastIndexOf(".");
  if (virgule >= 0 && point >= 0) x = virgule > point ? x.replace(/\./g, "").replace(",", ".") : x.replace(/,/g, "");
  else x = x.replace(",", ".");
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

/** Excel compte les jours depuis le 30 décembre 1899 ; la partie décimale est l'heure. */
function dateExcel(n: number) {
  const iso = new Date(Math.round((n - 25569) * 86_400) * 1000).toISOString();
  return { jour: iso.slice(0, 10), heure: n % 1 ? iso.slice(11, 16) : null };
}

function lireDate(s: string): { jour: string; heure: string | null } | null {
  if (/^[345]\d{4}(\.\d+)?$/.test(s)) return dateExcel(Number(s));
  const fr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(s);
  const iso = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(s);
  const [a, m, j] = fr ? [fr[3].length === 2 ? `20${fr[3]}` : fr[3], fr[2], fr[1]] : iso ? [iso[1], iso[2], iso[3]] : [];
  if (!a || Number(m) < 1 || Number(m) > 12 || Number(j) < 1 || Number(j) > 31) return null;
  const h = /(?:^|[ T])(\d{1,2})[:hH](\d{2})/.exec(s.slice(8));
  return { jour: `${a}-${m!.padStart(2, "0")}-${j!.padStart(2, "0")}`, heure: h ? `${h[1].padStart(2, "0")}:${h[2]}` : null };
}

// Péage, lavage, boutique… : ce ne sont pas des pleins.
const PAS_UN_PLEIN = /peage|toll|lavage|wash|boutique|shop|parking|frais|abonnement|cotisation|adblue|ad blue|huile|lubrifiant/;

export const lireReleve = (csv: string) => lireTableau(decouper(csv));

/** Un tableau avec une ligne de titres, venu d'un CSV ou d'Excel. */
export function lireTableau(lignes: string[][]): Paiement[] {
  for (let n = 0; n < Math.min(lignes.length, 30); n++) {
    const entete = lignes[n].map(simple);
    const trouver = (motifs: readonly RegExp[]) => {
      for (const m of motifs) {
        const i = entete.findIndex((e) => m.test(e));
        if (i >= 0) return i;
      }
      return -1;
    };
    const col = Object.fromEntries(Object.entries(COLONNES).map(([k, m]) => [k, trouver(m)])) as Record<keyof typeof COLONNES, number>;
    if (col.date < 0 || col.litres < 0) continue;
    const produit = trouver([/produit|product|carburant|article|designation|libelle/]);
    return lignes.slice(n + 1).flatMap((l, i): Paiement[] => {
      const d = lireDate(l[col.date] ?? "");
      const litres = lireMontant(l[col.litres]);
      if (!d || !litres || litres <= 0 || (produit >= 0 && PAS_UN_PLEIN.test(simple(l[produit] ?? "")))) return [];
      const h = col.heure >= 0 ? (l[col.heure] ?? "") : "";
      const heure = /^(\d{1,2})[:hH]?(\d{2})/.exec(/^0?\.\d+$/.test(h) ? dateExcel(Number(h) + 1).heure! : h);
      return [{
        ligne: n + i + 2,
        jour: d.jour,
        heure: heure ? `${heure[1].padStart(2, "0")}:${heure[2]}` : d.heure,
        plaque: col.plaque >= 0 ? (l[col.plaque] ?? "") : "",
        litres,
        montant: col.montant >= 0 ? lireMontant(l[col.montant]) : null,
        station: col.station >= 0 ? (l[col.station] ?? "") : "",
      }];
    });
  }
  throw new Error("Les colonnes « Date » et « Quantité » ou « Litres » n'ont pas été trouvées dans ce fichier.");
}

/* ------------------------------------ Excel --------------------------------- */

const xml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
const textes = (s: string) => [...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => xml(m[1])).join("");

/** Feuilles d'un fichier .xlsx, en lignes de texte. `ouvrir` lit un fichier de l'archive. */
export async function lireXlsx(noms: string[], ouvrir: (nom: string) => Promise<string>): Promise<string[][][]> {
  const partages = noms.includes("xl/sharedStrings.xml") ? [...(await ouvrir("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textes(m[1])) : [];
  const feuilles: string[][][] = [];
  for (const nom of noms.filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()) {
    const lignes: string[][] = [];
    for (const r of (await ouvrir(nom)).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const ligne: string[] = [];
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const lettres = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1];
        const i = lettres ? [...lettres].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : ligne.length;
        const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1] ?? "";
        while (ligne.length < i) ligne.push("");
        ligne[i] = (/\bt="s"/.test(c[1]) ? partages[Number(v)] ?? "" : /\bt="inlineStr"/.test(c[1]) ? textes(c[2] ?? "") : xml(v)).trim();
      }
      lignes.push(ligne);
    }
    feuilles.push(lignes);
  }
  return feuilles;
}

/** Tableaux d'une page web (beaucoup de « .xls » en sont) ou d'un document Word : une liste de lignes. */
export function lireBalises(s: string, word: boolean): string[][] {
  const [ligne, case_] = word ? [/<w:tr\b[\s\S]*?<\/w:tr>/g, /<w:tc\b[\s\S]*?<\/w:tc>/g] : [/<tr\b[\s\S]*?(?=<tr\b|<\/table|$)/gi, /<t[dh]\b[^>]*>[\s\S]*?(?=<t[dh]\b|<\/tr|$)/gi];
  return [...s.matchAll(ligne)].map((l) => [...l[0].matchAll(case_)].map((c) => xml(c[0].replace(/<[^>]*>/g, word ? "" : " ").replace(/&nbsp;/g, " ")).replace(/\s+/g, " ").trim()));
}

/* ------------------------------------- PDF ---------------------------------- */

/** Un morceau de texte et sa place sur la page. */
export interface Morceau {
  texte: string;
  x0: number;
  x1: number;
}
export interface LuPdf {
  paiements: Paiement[];
  incompris: string[]; // lignes datées avec des nombres, dont les litres n'ont pas pu être trouvés
}

const NOMBRE = /(?<![\d,.])(\d{1,3}(?:[ .\u00a0\u202f]\d{3})+|\d+)[,.](\d{2,4})(?![\d,.%]|\s?%)/g;
/** Un « 7 045,20 » peut être 7 045,20 ou un 7 suivi de 45,20 : on garde les deux lectures. */
const nombres = (s: string) =>
  [...s.matchAll(NOMBRE)].flatMap((m) => {
    const n = Number(`${m[1].replace(/\D/g, "")}.${m[2]}`);
    const court = / /.test(m[1]) ? Number(`${/\d+$/.exec(m[1])![0]}.${m[2]}`) : null;
    return court === null ? [n] : [n, court];
  });

const PLAQUE_FR = /(?<![A-Z0-9])[A-HJ-NP-TV-Z]{2}[- ]?\d{3}[- ]?[A-HJ-NP-TV-Z]{2}(?![A-Z0-9])/;
const DATE = /(?<!\d)(\d{1,2}[/.-]\d{1,2}[/.-](?:20\d{2}|\d{2})|20\d{2}-\d{2}-\d{2})(?!\d)/;

/** Sur une photo, la virgule disparaît souvent : « 5500 » peut être 55,00 ou 5,500. Le calcul dira si c'est juste. */
const sansVirgule = (s: string) => [...s.matchAll(/(?<![\d,./:-])\d{3,6}(?![\d,./:-])/g)].flatMap((m) => [Number(m[0]) / 100, ...(m[0].length === 4 ? [Number(m[0]) / 1000] : [])]);

/** « O4/1212026 » -> « 04/12/2026 » : les barres et les zéros d'une date sont souvent mal lus. */
const reparerDate = (s: string) => {
  const c = s.replace(/[oOQ]/g, "0").replace(/[lI|!]/g, "1");
  const m = /^\D?([0-3]\d)[/1.-]?([01]\d)[/1.-]?(20\d{2})\D?$/.exec(c);
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 1 && Number(m[1]) <= 31 ? `${m[1]}/${m[2]}/${m[3]}` : s;
};

/** Litres et montant TTC : trois nombres de la ligne dont l'un est le produit des deux autres. */
function parCalcul(n: number[], marge = 0.0006): { litres: number; montant: number } | null {
  if (!procheEuro(monnaie())) return null; // le prix au litre ressemble aux litres : on lira les colonnes
  let mieux: { litres: number; montant: number } | null = null;
  for (const p of n.filter((x) => x >= 0.4 && x <= 4))
    for (const l of n.filter((x) => x >= 1 && x <= 1500 && x !== p))
      for (const m of n)
        if (m !== l && m !== p && Math.abs(l * p - m) <= Math.max(0.03, l * marge) && (!mieux || m > mieux.montant)) mieux = { litres: l, montant: m };
  if (!mieux) return null;
  // Le calcul est parfois fait hors taxes : le montant TTC est alors 20 % plus haut, s'il est sur la ligne.
  const ht = mieux.montant;
  return { litres: mieux.litres, montant: n.find((x) => Math.abs(x - ht * 1.2) <= 0.02) ?? ht };
}

/** Image floue : un chiffre faux dans le prix ou le montant. Le calcul tombe presque juste : les litres sont retenus, pas le montant. */
function presque(n: number[]): { litres: number; montant: number | null } | null {
  const c = parCalcul([...n, ...n.map((x) => x * 1.2)], 0.01);
  return c && n.includes(c.litres) && c.litres >= 5 && c.litres <= 1200 ? { litres: c.litres, montant: null } : null;
}

/** Relevé sans tableau exploitable (PDF, photo) : une ligne par plein. `plaques` : celles de la flotte. */
export function lireLignes(lignes: Morceau[][], plaques: string[] = [], photo = false): LuPdf {
  const connues = plaques.filter((p) => plaqueNue(p).length >= 4);
  const r: LuPdf = { paiements: [], incompris: [] };
  let titre = ""; // plaque écrite au-dessus d'un groupe de lignes
  let colonne: { litres: Morceau; montant: Morceau | null } | null = null;
  lignes.forEach((l, i) => {
    const texte = l.map((m) => m.texte).join("  ");
    const bas = simple(texte);
    const nue = plaqueNue(texte);
    const plaque = connues.find((p) => nue.includes(plaqueNue(p))) ?? PLAQUE_FR.exec(texte.toUpperCase())?.[0] ?? "";
    const date = DATE.exec(texte);
    if (!date) {
      const q = l.find((m) => /^(quantite|qte|volume|litres?|quantity|menge)\b/.test(simple(m.texte)));
      if (q && l.length >= 3) colonne = { litres: q, montant: l.find((m) => /ttc/.test(simple(m.texte))) ?? null };
      if (/^(sous )?total\b/.test(bas)) titre = "";
      else if (photo && plaque && nombres(texte).length >= 2) r.incompris.push(texte.trim()); // un plein dont la date est illisible
      else if (plaque) titre = plaque;
      else if (/\b(carte|card|vehicule|immatriculation)\b/.test(bas) && /\d{4}/.test(bas)) titre = "";
      return;
    }
    if (PAS_UN_PLEIN.test(bas) || /^(sous )?total\b(?!energies)/.test(bas.replace(/^total (access|station|relais)/, "")) && l.length < 4) return;
    const reste = texte.replace(new RegExp(DATE.source, "g"), " ; ");
    const n = nombres(reste);
    if (n.length === 0 && !(photo && sansVirgule(reste).length > 1)) return;
    let trouve: { litres: number; montant: number | null } | null = parCalcul(n) ?? (photo ? (parCalcul([...n, ...sansVirgule(reste)]) ?? presque(n)) : null);
    if (!trouve) {
      const dit = /(?<![\d,.])(\d{1,4}[,.]\d{1,3})\s?(?:L|LITRES?|LTR)(?![A-Za-z0-9/])/i.exec(reste);
      if (dit) trouve = { litres: Number(dit[1].replace(",", ".")), montant: null };
    }
    if (!trouve && colonne) {
      // Sinon, le nombre placé sous le titre « Quantité ».
      const sous = (t: Morceau | null) => {
        if (!t) return null;
        const ecart = (m: Morceau) => Math.min(Math.abs(m.x1 - t.x1), Math.abs(m.x0 - t.x0), Math.abs(m.x0 + m.x1 - t.x0 - t.x1) / 2);
        const m = l.filter((x) => /^[\d .,\u00a0\u202f]+(L|€|[A-Z]{3})?$/i.test(x.texte.trim())).sort((a, b) => ecart(a) - ecart(b))[0];
        return m && ecart(m) <= 15 ? lireMontant(m.texte) : null;
      };
      const litres = sous(colonne.litres);
      if (litres && litres >= 1 && litres <= 1500) {
        const m = sous(colonne.montant);
        trouve = { litres, montant: m && (!procheEuro(monnaie()) || (m / litres >= 0.4 && m / litres <= 4)) ? m : null };
      }
    }
    const d = lireDate(date[0]);
    if (!trouve || !d) return void r.incompris.push(texte.trim());
    const h = /(?<![\d:,.])([01]?\d|2[0-3])[:hH]([0-5]\d)(?!\d)/.exec(texte);
    r.paiements.push({ ligne: i + 1, jour: d.jour, heure: h ? `${h[1].padStart(2, "0")}:${h[2]}` : null, plaque: plaque || titre, litres: trouve.litres, montant: trouve.montant, station: "" });
  });
  if (photo) {
    // Un plein ne peut pas être dans le futur : 2086 est un 2026 mal lu.
    const demain = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const an = Number(demain.slice(0, 4));
    for (const p of r.paiements) if (p.jour > demain) p.jour = (`${an}${p.jour.slice(4)}` > demain ? an - 1 : an) + p.jour.slice(4);
  }
  if (photo && r.paiements.length > 2) {
    // Une année mal lue (2006 pour 2026) est remplacée par celle des autres lignes.
    const annees = r.paiements.map((p) => p.jour.slice(0, 4));
    const courante = [...new Set(annees)].sort((a, b) => annees.filter((x) => x === b).length - annees.filter((x) => x === a).length)[0];
    for (const p of r.paiements) if (Math.abs(Number(p.jour.slice(0, 4)) - Number(courante)) > 1) p.jour = courante + p.jour.slice(4);
  }
  return r;
}

/** Range les morceaux d'une page en lignes, de haut en bas puis de gauche à droite. */
export function enLignes(page: { str: string; transform: number[]; width: number }[]): Morceau[][] {
  const lignes: { y: number; m: Morceau[] }[] = [];
  for (const { str, transform, width } of page) {
    if (!str.trim()) continue;
    const [x, y, h] = [transform[4], transform[5], Math.abs(transform[3]) || 8];
    let l = lignes.find((o) => Math.abs(o.y - y) <= h * 0.4);
    if (!l) lignes.push((l = { y, m: [] }));
    l.m.push({ texte: str, x0: x, x1: x + width });
  }
  return lignes
    .sort((a, b) => b.y - a.y)
    .map(({ m }) => {
      const sortie: Morceau[] = [];
      for (const c of m.sort((a, b) => a.x0 - b.x0)) {
        const avant = sortie[sortie.length - 1];
        // Un mot coupé en plusieurs morceaux est recollé.
        if (avant && c.x0 - avant.x1 < 3.5) {
          avant.texte += (c.x0 - avant.x1 > 0.8 && !/\s$/.test(avant.texte) ? " " : "") + c.texte;
          avant.x1 = c.x1;
        } else sortie.push({ ...c });
      }
      return sortie;
    });
}

/** Mots lus sur une image, avec leur cadre en pixels. */
export interface Mot {
  texte: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Les mots d'une image, mis à l'échelle d'une page imprimée, puis rangés en lignes. Les traits du tableau sont retirés. */
export function deMots(mots: Mot[]): Morceau[][] {
  const utiles = mots.map((m) => ({ ...m, texte: m.texte.replace(/[|[\]{}]/g, "").replace(/(\d),$/, "$1") }))
    .map((m) => ({ ...m, texte: reparerDate(m.texte) }))
    .filter((m) => /[\p{L}\d]/u.test(m.texte));
  const hauteurs = utiles.filter((m) => /\d/.test(m.texte)).map((m) => m.y1 - m.y0).sort((a, b) => a - b);
  const k = 7 / (hauteurs[hauteurs.length >> 1] || 20);
  const points = utiles.map((m) => ({ m, x: ((m.x0 + m.x1) / 2) * k, y: ((m.y0 + m.y1) / 2) * k }));
  // Photo un peu penchée : on garde l'angle qui aligne le mieux les mots.
  let pente = 0;
  let mieux = -1;
  for (let i = 0; i <= 120; i++) {
    const p = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.001; // de 0 à 3,4 degrés, en partant du droit
    const cases = new Map<number, number>();
    for (const o of points) {
      const y = Math.round((o.y - o.x * p) / 2);
      cases.set(y, (cases.get(y) ?? 0) + 1);
    }
    const note = [...cases.values()].reduce((t, n) => t + n * n, 0);
    if (note > mieux * 1.02) [mieux, pente] = [note, p];
  }
  return enLignes(points.map(({ m, x, y }) => ({ str: m.texte, transform: [0, 0, 0, 12, m.x0 * k, -(y - x * pente)], width: (m.x1 - m.x0) * k })));
}

export interface Comparaison {
  du: string;
  au: string;
  bons: number;
  sansTicket: Paiement[]; // payé avec la carte, aucun ticket
  ecarts: { paiement: Paiement; ticket: Ticket; litres: number }[]; // litres payés moins litres notés
  sansPaiement: Ticket[]; // ticket noté, absent du relevé
  ignores: number; // plus anciens que les tickets chargés
}

const jourDe = (iso: string) => new Date(iso).toLocaleDateString("sv-SE");
const ecartJours = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/**
 * Associe chaque paiement au ticket le plus proche : même véhicule, un jour d'écart au plus, puis les litres.
 * `complets` : false si seuls les derniers tickets sont chargés ; on ne juge alors pas les paiements plus anciens.
 */
export function comparer(tous: Paiement[], tickets: Ticket[], complets = true): Comparaison {
  const notes = tickets.filter((t) => t.carburant !== "Électrique").map((t) => ({ t, jour: jourDe(t.quand) }));
  const premier = notes.map((x) => x.jour).sort()[0] ?? "";
  const paiements = complets ? tous : tous.filter((p) => p.jour > premier);
  const jours = paiements.map((p) => p.jour).sort();
  const [du, au] = [jours[0] ?? "", jours[jours.length - 1] ?? ""];
  const paires = paiements
    .flatMap((p) =>
      notes.flatMap(({ t, jour }) => {
        const j = ecartJours(p.jour, jour);
        const memePlaque = p.plaque && plaqueNue(p.plaque) === plaqueNue(t.plaque);
        const dl = Math.abs(p.litres - t.litres);
        // Sans plaque sur le relevé, seuls des litres presque identiques permettent de conclure.
        if (j > 1 || (p.plaque ? !memePlaque : dl > 1)) return [];
        return [{ p, t, note: j * 20 + dl }];
      }),
    )
    .sort((a, b) => a.note - b.note);
  const pris = new Map<Paiement, Ticket>();
  const vus = new Set<Ticket>();
  for (const { p, t } of paires) {
    if (pris.has(p) || vus.has(t)) continue;
    pris.set(p, t);
    vus.add(t);
  }
  const ecarts = [...pris].map(([paiement, ticket]) => ({ paiement, ticket, litres: Math.round((paiement.litres - ticket.litres) * 100) / 100 })).filter((e) => Math.abs(e.litres) > 1);
  return {
    du,
    au,
    bons: pris.size - ecarts.length,
    sansTicket: paiements.filter((p) => !pris.has(p)),
    ecarts: ecarts.sort((a, b) => Math.abs(b.litres) - Math.abs(a.litres)),
    sansPaiement: notes.filter((x) => !vus.has(x.t) && x.jour >= du && x.jour <= au).map((x) => x.t),
    ignores: tous.length - paiements.length,
  };
}
