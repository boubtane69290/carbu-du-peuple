// Chrome et Edge ne connaissent pas les dates en islandais (leurs données de langue sont allégées).
// On écrit donc la date en allemand, qui a le même ordre et les mêmes nombres, puis on traduit les noms.
const NOMS: Record<string, string> = {
  Montag: "mánudagur", Dienstag: "þriðjudagur", Mittwoch: "miðvikudagur", Donnerstag: "fimmtudagur", Freitag: "föstudagur", Samstag: "laugardagur", Sonntag: "sunnudagur",
  Januar: "janúar", Februar: "febrúar", März: "mars", April: "apríl", Mai: "maí", Juni: "júní", Juli: "júlí", August: "ágúst", September: "september", Oktober: "október", November: "nóvember", Dezember: "desember",
  "Jan.": "jan.", "Feb.": "feb.", "Apr.": "apr.", "Aug.": "ágú.", "Sept.": "sep.", "Okt.": "okt.", "Nov.": "nóv.", "Dez.": "des.",
  Mo: "mán.", Di: "þri.", Mi: "mið.", Do: "fim.", Fr: "fös.", Sa: "lau.", So: "sun.",
};

const connu = () => Intl.DateTimeFormat.supportedLocalesOf("is").length > 0;
export const localeIslandaise = () => (connu() ? "is-IS" : "de-DE");
export const enIslandais = (date: string) =>
  date.replace(/\p{L}+\.?/gu, (m) => NOMS[m] ?? (NOMS[m.replace(".", "")] ?? m)).replace(/\.\.(?=\s|,|$)/g, ".");

let pose = false;
/** À appeler quand l'islandais est choisi. `actif` dit si c'est toujours la langue affichée. */
export function preparerIslandais(actif: () => boolean) {
  if (pose || connu()) return;
  pose = true;
  for (const nom of ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"] as const) {
    const origine = Date.prototype[nom] as (l?: Intl.LocalesArgument, o?: Intl.DateTimeFormatOptions) => string;
    Date.prototype[nom] = function (this: Date, l?: Intl.LocalesArgument, o?: Intl.DateTimeFormatOptions) {
      const s = origine.call(this, l, o);
      return actif() && l === "de-DE" ? enIslandais(s) : s;
    } as never;
  }
}
