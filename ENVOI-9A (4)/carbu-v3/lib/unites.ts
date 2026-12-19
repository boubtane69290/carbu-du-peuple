// Miles et gallons, là où les compteurs et les pompes les utilisent.
// Tout reste calculé et gardé en kilomètres et en litres : seul l'affichage et la saisie changent.
import { t } from "@/lib/langue";

const MILES = ["US", "GB"];
const GALLONS = ["US", "CO", "EC", "GT", "SV", "DO", "HT"];
const MI = 1.609344;
const GAL = 3.785411784; // gallon américain

let pays = "FR";
/** Appelé par usePays à chaque affichage. */
export const reglerUnites = (p: string) => void (pays = p);

export const enMiles = () => MILES.includes(pays);
export const auGallon = (p = pays) => GALLONS.includes(p);

/** Distance à afficher, et distance lue, dans l'unité du pays. */
export const deKm = (km: number) => (enMiles() ? km / MI : km);
export const versKm = (n: number) => (enMiles() ? n * MI : n);
/** Nombre rond pour un choix de rayon : « 0,6 », « 1,2 », « 3 », « 6 ». */
export const rondKm = (km: number) => (!enMiles() ? km : deKm(km) < 2 ? Math.round(deKm(km) * 10) / 10 : Math.round(deKm(km)));

/** Comme t(), avec « mi » à la place de « km » s'il le faut. Les nombres sont à convertir avant. */
export const tk = (fr: string, v: Record<string, string | number> = {}) => (enMiles() ? t(fr, v).replace(/\bkm\b/g, "mi").replace(/كم/g, "ميل") : t(fr, v));

export const deLitres = (l: number) => (auGallon() ? l / GAL : l);
export const versLitres = (n: number) => (auGallon() ? n * GAL : n);
/** Un prix au litre devient un prix au gallon, et inversement. */
export const dePrixLitre = (p: number) => (auGallon() ? p * GAL : p);
export const versPrixLitre = (p: number) => (auGallon() ? p / GAL : p);

/** L/100 km, ou miles par gallon : le gallon britannique est plus grand. La formule est la même dans les deux sens. */
const MPG: Record<string, number> = { US: 235.214583, GB: 282.480936 };
export const convertirConso = (n: number) => (MPG[pays] ? MPG[pays] / n : n);
export const uniteConso = () => (MPG[pays] ? "mpg" : t("L/100 km"));
/** kWh aux 100 km ou aux 100 miles. */
export const deKwh = (n: number) => (enMiles() ? n * MI : n);
export const versKwh = (n: number) => (enMiles() ? n / MI : n);
