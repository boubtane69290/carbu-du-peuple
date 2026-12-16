const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const un = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const enEuros = (n: number) => euros.format(n);
export const enDecimal = (n: number) => un.format(n);
export const enKm = (n: number) => (n < 1 ? `${Math.round(n * 100) * 10} m` : `${un.format(n)} km`);

/** "6,5" ou "6.5" -> 6.5 ; NaN si ce n'est pas un nombre. */
export const lireNombre = (s: string) =>
  s.trim() === "" ? NaN : Number(s.trim().replace(/\s/g, "").replace(",", "."));

/** 1.649 -> ["1,64", "9"], comme sur le totem d'une station. */
export function prixTotem(prix: number): [string, string] {
  const s = prix.toFixed(3).replace(".", ",");
  return [s.slice(0, -1), s.slice(-1)];
}

export function ilYA(iso: string | null): string {
  if (!iso) return "date inconnue";
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 60) return `il y a ${minutes} min`;
  const heures = Math.round(minutes / 60);
  if (heures < 24) return `il y a ${heures} h`;
  const jours = Math.round(heures / 24);
  return jours === 1 ? "hier" : `il y a ${jours} jours`;
}

const PETITS_MOTS = /^(de|du|des|d|l|le|la|les|lès|sur|sous|en|et|aux?)$/;

/** "AVENUE DE LA SOURCE" -> "Avenue de la Source", "RN 20" inchangé. Ne touche pas au texte déjà mixte. */
export const joliNom = (s: string) =>
  /[a-z]/.test(s) // sans tenir compte des accents : le flux contient « LE PéAGE »
    ? s
    : s.replace(/[\p{L}\d]+/gu, (mot, position: number) => {
        const bas = mot.toLowerCase();
        if (position > 0 && PETITS_MOTS.test(bas)) return bas;
        if (/\d/.test(mot) || /^(RN|RD|ZA|ZI|ZAC|CD|CC)$/.test(mot)) return mot;
        return bas.charAt(0).toUpperCase() + bas.slice(1);
      });

/** "de Tours", "d'Orléans", "du Mans", "des Ulis". */
export const deVille = (v: string) =>
  /^le /i.test(v)
    ? `du ${v.slice(3)}`
    : /^les /i.test(v)
      ? `des ${v.slice(4)}`
      : /^[aeiouyàâéèêëîïôœæ]/i.test(v)
        ? `d'${v}`
        : `de ${v}`;
