// lib/dictee-devis.ts
// Une phrase dictée d'une traite devient l'objet du devis et ses lignes. Tout se fait ici, dans le téléphone :
// des règles simples, sans service payant. La personne vérifie toujours le résultat avant de l'ajouter.
// « Remplacement robinet salle de bain, main d'œuvre 80 euros, déplacement 30 euros, 3 joints à 5 euros, mitigeur 120 euros »

export interface LigneDictee { designation: string; quantite: number; unite: string; prix: number }
export interface Dictee { objet: string; lignes: LigneDictee[]; client?: { nom: string; adresse: string } }

const MONNAIE = "euros?|eur|€|dollars?|\\$|livres?|£|francs?|chf|zlotys?|złotych|zł|lei|leu|kr|krónur|krónu|lira|tl|kuna|dirhams?|dh|mad|dinars?|da"
const PRIX = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:${MONNAIE})(?:\\s+(\\d{1,2})(?!\\s*(?:${MONNAIE}|[a-zà-ÿ])))?`, "giu");

// « à 5 euros », « at 5 », « zu 5 », « pour 15 euros » (prix de l'ensemble)
const A = "à|a|at|zu|à|por|po|по|için|cu|na|á|bij|voor|al|à raison de";
const POUR = "pour|for|para|per|für|voor|für insgesamt|pentru|za|fyrir|için toplam|le tout|en tout|total";

const UNITES: [RegExp, string][] = [
  [/^(heures?|h|hours?|hrs?|stunden?|horas?|ore|uur|saat|godzin[ay]?|ore|sati|ur[ae]?|klst|tímar?)\b/iu, "h"],
  [/^(jours?|journées?|days?|tage?|días?|giorni|dias?|dagen|gün|dni|zile|dana|dni|dagar?)\b/iu, "jour"],
  [/^(m²|m2|mètres? carrés?|metres? carres?|square met(?:er|re)s?|quadratmeter|metros? cuadrados?)/iu, "m2"],
  [/^(m³|m3|mètres? cubes?)/iu, "m3"],
  [/^(mètres? linéaires?|ml|mètres?|metres?|meters?|meter)\b/iu, "ml"],
  [/^(kg|kilos?|kilogrammes?)\b/iu, "kg"],
  [/^(km|kilomètres?|kilometers?|kilometres?)\b/iu, "km"],
];
// Mots qui commencent souvent une ligne : utiles quand la reconnaissance vocale n'écrit aucune virgule.
const DEBUTS = /\b(main[- ]d[’']?(?:œ|oe)uvre|déplacement|deplacement|fournitures?|pose|dépose|forfait|labou?r|travel|call[- ]out|parts?|arbeitszeit|anfahrt|mano de obra|desplazamiento|manodopera|trasferta|mão de obra|deslocação|arbeidsloon|voorrijkosten|işçilik|robocizna|dojazd|manoperă|deplasare)\b/iu;
const FORFAIT = /\b(main[- ]d[’']?(?:œ|oe)uvre|labou?r|déplacement|deplacement|forfait|travel|call[- ]out|anfahrt|desplazamiento|trasferta|deslocação|voorrijkosten|dojazd|deplasare)\b/iu;

const MOTS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
  vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, mille: 1000,
  one: 1, two: 2, three: 3, four: 4, five: 5, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
};
/** Les petits nombres dits en lettres deviennent des chiffres : « trois joints » → « 3 joints ». */
function enChiffres(t: string) {
  return t
    .replace(/\b(dix|vingt|trente|quarante|cinquante|soixante)[- ](et[- ])?(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf)\b/giu, (_, d, __, u) => String(MOTS[d.toLowerCase()] + MOTS[u.toLowerCase()]))
    .replace(/\b(deux|trois|quatre|cinq|six|sept|huit|neuf)[- ]cents?\b/giu, (_, u) => String(MOTS[u.toLowerCase()] * 100))
    .replace(/\b([a-zéèê]+)\b/giu, (m) => (m.toLowerCase() in MOTS && !/^(une?|one)$/i.test(m) ? String(MOTS[m.toLowerCase()]) : m))
    .replace(/\b(une?|one)\s+(?=(heure|hour|journée|jour|day|m²|mètre|forfait)\b)/giu, "1 ");
}

const nombre = (s: string) => Number(s.replace(",", "."));
const majuscule = (s: string) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);
const nettoyer = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,;:.\-–—]+|[\s,;:.\-–—]+$/g, "").trim();

/** Coupe le texte en morceaux : aux virgules, aux « puis », et juste après chaque prix. */
function morceaux(texte: string): string[] {
  const parts = texte.split(/\s*(?:(?<!\d),|,(?!\d)|[;\n])\s*|\s+(?:puis|ensuite|then|and then|dann|luego|poi|depois|daarna|sonra|potem|apoi|zatim|nato|síðan)\s+/iu).filter((x) => x.trim());
  const out: string[] = [];
  for (const p of parts) {
    let reste = p;
    PRIX.lastIndex = 0;
    let m: RegExpExecArray | null;
    let dernier = 0;
    while ((m = PRIX.exec(p))) {
      const fin = m.index + m[0].length;
      out.push(p.slice(dernier, fin));
      dernier = fin;
      reste = p.slice(fin);
    }
    if (dernier === 0) out.push(p);
    else if (nettoyer(reste)) out.push(reste);
  }
  return out.map(nettoyer).filter(Boolean);
}

function ligne(morceau: string): LigneDictee | null {
  PRIX.lastIndex = 0;
  const trouves = [...morceau.matchAll(PRIX)];
  let prix: number | null = null;
  let texte = morceau;
  if (trouves.length) {
    const m = trouves[trouves.length - 1];
    prix = nombre(m[1]) + (m[2] ? Number(m[2]) / 100 : 0);
    texte = morceau.slice(0, m.index) + morceau.slice(m.index! + m[0].length);
  } else {
    // Un nombre seul en fin de morceau : c'est le prix (« mitigeur 120 »).
    const m = /(\d+(?:[.,]\d+)?)\s*$/u.exec(morceau);
    if (!m || /^\s*\d+(?:[.,]\d+)?\s*$/.test(morceau)) return null;
    prix = nombre(m[1]);
    texte = morceau.slice(0, m.index);
  }
  let total = false;
  texte = texte.replace(new RegExp(`\\s(?:${POUR})\\s*$`, "iu"), () => { total = true; return ""; });
  texte = texte.replace(new RegExp(`\\s(?:${A})\\s*$`, "iu"), "");
  texte = texte.replace(/\s(?:pièce|chacun|chacune|l[’']unité|each|apiece|stück|cada uno|ciascuno|cada|per stuk|tanesi|sztuka)\s*$/iu, "");
  let quantite = 1;
  let unite = FORFAIT.test(texte) ? "forfait" : "u";
  const q = /^\s*(\d+(?:[.,]\d+)?)\s+(.*)$/u.exec(texte);
  if (q) {
    quantite = nombre(q[1]);
    texte = q[2];
    for (const [re, u] of UNITES) {
      const m = re.exec(texte);
      if (m) { unite = u; texte = texte.slice(m[0].length).replace(/^\s*(de|d[’']|of|von|de la|du)\s*/iu, ""); break; }
    }
  } else {
    // « main d'œuvre 2 heures à 45 euros », « pose parquet 20 m² à 35 euros » : la quantité après le libellé.
    const h = /\s(\d+(?:[.,]\d+)?)\s*(\S+(?:\s(?:carrés?|cubes?|linéaires?))?)\s*$/iu.exec(texte);
    const u = h && UNITES.find(([re]) => re.test(h[2]));
    if (h && u) { quantite = nombre(h[1]); unite = u[1]; texte = texte.slice(0, h.index); }
  }
  const designation = majuscule(nettoyer(texte));
  if (!designation || !(quantite > 0) || !(prix! >= 0)) return null;
  return { designation, quantite, unite, prix: total && quantite > 1 ? Math.round((prix! / quantite) * 100) / 100 : prix! };
}

const CIVILITE = "monsieur|madame|mademoiselle|mme|mlle|m\\.|mr|mrs|ms|herr|frau|señor|señora|signor|signora|senhor|senhora|meneer|mevrouw|bay|bayan|pan|pani|domnul|doamna|gospodin|gospođa|gospa";
const VOIE = "rue|avenue|av\\.|boulevard|bd|chemin|allée|allee|place|impasse|route|quai|cours|square|lotissement|résidence|street|road|avenue|lane|straße|strasse|calle|via|rua|straat|caddesi|sokak|ulica|strada|cesta";
/** « pour Madame Dupont, 12 rue de la Paix 69002 Lyon » : le client et son adresse, retirés de la phrase. */
function client(texte: string): { reste: string; nom: string; adresse: string } {
  let reste = texte, nom = "", adresse = "";
  const a = new RegExp(`\\b(\\d{1,4}(?:\\s*(?:bis|ter))?\\s*,?\\s+(?:${VOIE})\\s+[^\\d,;]{2,60}?(?:\\s+\\d{4,5}\\s+[A-Za-zÀ-ÿ'’-]+(?:[ -][A-Za-zÀ-ÿ'’-]+)?)?)(?=\\s*(?:[,;]|$|\\s(?:main|déplacement|deplacement|pose|fournitures?|labou?r|travel|\\d)))`, "iu").exec(reste);
  if (a) { adresse = nettoyer(a[1]); reste = reste.slice(0, a.index) + " , " + reste.slice(a.index + a[0].length); }
  const n = new RegExp(`\\b(?:pour|client|cliente|chez|for|customer|für|kunde|para|cliente|per|voor|klant|için|dla|pentru|za|fyrir)\\s+((?:(?:${CIVILITE})\\s+)?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]+(?:\\s+[A-ZÀ-Ý][A-Za-zÀ-ÿ'’-]+)?)`, "iu").exec(reste);
  if (n && !/\\d/.test(n[1]) && !DEBUTS.test(n[1])) { nom = majuscule(nettoyer(n[1])); reste = reste.slice(0, n.index) + " , " + reste.slice(n.index + n[0].length); }
  return { reste, nom, adresse };
}

export function comprendre(phrase: string): Dictee {
  const c = client(enChiffres(phrase.replace(/(\d)\s*€/g, "$1 euros").replace(/\s+/g, " ").trim()));
  const texte = c.reste.replace(/\s*,\s*(,\s*)+/g, ", ").replace(/^\s*,\s*/, "").trim();
  const parts = morceaux(texte);
  let objet = "";
  const lignes: LigneDictee[] = [];
  parts.forEach((p, i) => {
    let morceau = p;
    // Au début, ce qui n'a pas de prix est l'objet du devis.
    if (i === 0 && lignes.length === 0) {
      PRIX.lastIndex = 0;
      const aPrix = PRIX.test(morceau) || /\d\s*$/.test(morceau);
      if (!aPrix && parts.length > 1) { objet = majuscule(morceau); return; }
      const d = DEBUTS.exec(morceau);
      if (aPrix && d && d.index > 3) {
        // « peinture chambre 2 heures de main d'œuvre » : la quantité dite juste avant reste sur la ligne.
        const avant = morceau.slice(0, d.index);
        const q = /\s(\d+(?:[.,]\d+)?)\s+\S+\s+(?:de\s+|d[’']\s*|of\s+)?$/iu.exec(avant);
        const coupe = q ? q.index : d.index;
        objet = majuscule(nettoyer(morceau.slice(0, coupe)));
        morceau = morceau.slice(coupe);
      }
    }
    const l = ligne(morceau);
    if (l) lignes.push(l);
    else if (!objet && lignes.length === 0) objet = majuscule(morceau);
  });
  return { objet, lignes, ...(c.nom || c.adresse ? { client: { nom: c.nom, adresse: c.adresse } } : {}) };
}
