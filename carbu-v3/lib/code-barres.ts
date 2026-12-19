// Codes-barres des cartes de fidélité, dessinés sur le téléphone : EAN-13 et Code 128.
// Un dessin est une suite de largeurs : barre, espace, barre, espace…

// prettier-ignore
const CODE128 = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232".split(" ");
const DEPART_B = 104;
const DEPART_C = 105;
const VERS_C = 99;
const VERS_B = 100;

/** Code 128, en jeu C (deux chiffres par signe) pour les longues suites de chiffres. null si un caractère n'est pas permis. */
export function code128(texte: string): number[] | null {
  if (!/^[\x20-\x7e]{1,40}$/.test(texte)) return null;
  const signes: number[] = [];
  let jeu: "B" | "C" | null = null;
  for (let i = 0; i < texte.length; ) {
    const chiffres = /^\d*/.exec(texte.slice(i))![0].length;
    // On passe en C pour 4 chiffres ou plus, sur un nombre pair ; un chiffre seul reste en B.
    const enC = jeu === "C" ? chiffres >= 2 : chiffres >= 4 && chiffres % 2 === 0;
    if (enC) {
      if (jeu !== "C") signes.push(jeu ? VERS_C : DEPART_C);
      jeu = "C";
      signes.push(Number(texte.slice(i, i + 2)));
      i += 2;
    } else {
      if (jeu !== "B") signes.push(jeu ? VERS_B : DEPART_B);
      jeu = "B";
      signes.push(texte.charCodeAt(i) - 32);
      i += 1;
    }
  }
  const cle = signes.reduce((s, v, i) => s + v * Math.max(1, i), 0) % 103;
  return [...signes, cle].flatMap((v) => [...CODE128[v]].map(Number)).concat([2, 3, 3, 1, 1, 1, 2]);
}

const G = ["3211", "2221", "2122", "1411", "1132", "1231", "1114", "1312", "1213", "3112"];
const PARITES = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

export const estEan13 = (s: string) => /^\d{13}$/.test(s) && [...s].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;

export function ean13(s: string): number[] | null {
  if (!estEan13(s)) return null;
  const chiffre = (c: string, sens: string) => [...(sens === "G" ? [...G[Number(c)]].reverse() : G[Number(c)])].map(Number);
  return [
    1, 1, 1,
    ...[...s.slice(1, 7)].flatMap((c, i) => chiffre(c, PARITES[Number(s[0])][i])),
    1, 1, 1, 1, 1,
    ...[...s.slice(7)].flatMap((c) => chiffre(c, "L")),
    1, 1, 1,
  ];
}

const luhn = (s: string) => [...s].reverse().reduce((t, c, i) => t + (i % 2 ? [0, 2, 4, 6, 8, 1, 3, 5, 7, 9][Number(c)] : Number(c)), 0) % 10 === 0;
/** Carte bancaire (Visa, Mastercard, American Express) ou carte carburant de paiement (70…) : jamais enregistrée. */
export const ressembleAPaiement = (texte: string) => {
  const s = texte.replace(/[\s-]/g, "");
  return /^(4\d{15}|5[1-5]\d{14}|2(2[2-9]|[3-6]\d|7[01])\d{13}|3[47]\d{13}|70\d{14,17})$/.test(s) && luhn(s);
};
