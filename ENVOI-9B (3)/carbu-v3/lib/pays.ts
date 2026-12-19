import { prixOfficiel } from "@/lib/officiels";

// Pays dont le prix de chaque station est public. Utilisable côté serveur et côté téléphone.
export const PAYS = ["FR", "ES", "IT", "AT", "DE", "CA", "MX", "GB", "PT", "HR", "SI", "IS", "AU", "RO"] as const;
export type Pays = (typeof PAYS)[number];

type Boite = [s: number, n: number, o: number, e: number];

// Boîtes approximatives, un peu larges : près d'une frontière, on interroge les deux pays.
const BOITES: Record<Pays, Boite[]> = {
  FR: [[42.3, 51.2, -5.3, 8.3], [41.3, 43.1, 8.4, 9.7]],
  ES: [[35.8, 43.9, -9.5, -1.7], [35.8, 43.1, -1.7, 0.7], [36.5, 42.9, 0.7, 3.4], [38.5, 40.2, 1, 4.5], [27.5, 29.5, -18.3, -13.3]],
  IT: [[43.7, 46.6, 6.6, 9], [41, 47.1, 9, 14], [35.4, 43, 10, 18.7], [38.8, 41.3, 8, 9.9]],
  AT: [[46.3, 49.1, 9.5, 17.2]],
  DE: [[47.2, 55.1, 5.8, 15.1]],
  CA: [[44.9, 62, -79.9, -57]], // Québec seulement
  MX: [[14.4, 32.8, -118.5, -86.6]],
  GB: [[49.85, 50.9, -6.5, 0.4], [50.8, 51.1, -5, 1], [51, 61, -7.7, 1.45], [51.5, 53.1, 1.4, 1.8], [54, 55.4, -8.2, -5.4]],
  PT: [[36.9, 42.2, -9.6, -6.1]],
  HR: [[42.3, 46.6, 13.4, 19.5]],
  SI: [[45.4, 46.9, 13.35, 16.65]],
  RO: [[43.6, 48.3, 20.2, 29.8]],
  IS: [[63.2, 66.7, -24.7, -13.3]],
  AU: [[-35.3, -13.5, 112.5, 129.1]], // Australie-Occidentale seulement
};

/** Pays dont au moins une station peut se trouver à `km` kilomètres du point. */
export function paysAutour(lat: number, lng: number, km: number): Pays[] {
  const dLat = km / 111.195;
  const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return PAYS.filter((p) =>
    BOITES[p].some(([s, n, o, e]) => lat >= s - dLat && lat <= n + dLat && lng >= o - dLng && lng <= e + dLng),
  );
}

/** Pays d'une station d'après son identifiant ; les stations françaises n'ont pas de préfixe. */
export const paysDeId = (id: string): Pays => (/^[A-Z]{2}:/.test(id) ? (id.slice(0, 2) as Pays) : "FR");

/** Pays sans prix par station, mais avec un prix moyen officiel chaque semaine (bulletin européen et équivalents). */
export const PAYS_MOYENNE = "BE BG CY CZ DK EE FI GR HR HU IE LT LU LV MT NL PL PT RO SE SI SK CH GB NO US".split(" ");

/** Ce que l'application sait des prix d'un pays. */
export const statutPrix = (code: string): "stations" | "moyenne" | "fixe" | "rien" =>
  (PAYS as readonly string[]).includes(code) ? "stations" : PAYS_MOYENNE.includes(code) ? "moyenne" : prixOfficiel(code) ? "fixe" : "rien";

// Code du pays (ISO 3166) et sa monnaie (ISO 4217).
const MONNAIES =
  "AD EUR,AE AED,AF AFN,AG XCD,AL ALL,AM AMD,AO AOA,AR ARS,AT EUR,AU AUD,AZ AZN,BA BAM,BB BBD,BD BDT,BE EUR,BF XOF,BG EUR,BH BHD,BI BIF,BJ XOF,BN BND,BO BOB,BR BRL,BS BSD,BT BTN,BW BWP,BY BYN,BZ BZD,CA CAD,CD CDF,CF XAF,CG XAF,CH CHF,CI XOF,CL CLP,CM XAF,CN CNY,CO COP,CR CRC,CU CUP,CV CVE,CY EUR,CZ CZK,DE EUR,DJ DJF,DK DKK,DM XCD,DO DOP,DZ DZD,EC USD,EE EUR,EG EGP,ER ERN,ES EUR,ET ETB,FI EUR,FJ FJD,FM USD,FR EUR,GA XAF,GB GBP,GD XCD,GE GEL,GH GHS,GM GMD,GN GNF,GQ XAF,GR EUR,GT GTQ,GW XOF,GY GYD,HK HKD,HN HNL,HR EUR,HT HTG,HU HUF,ID IDR,IE EUR,IL ILS,IN INR,IQ IQD,IR IRR,IS ISK,IT EUR,JM JMD,JO JOD,JP JPY,KE KES,KG KGS,KH KHR,KI AUD,KM KMF,KN XCD,KP KPW,KR KRW,KW KWD,KZ KZT,LA LAK,LB LBP,LC XCD,LI CHF,LK LKR,LR LRD,LS LSL,LT EUR,LU EUR,LV EUR,LY LYD,MA MAD,MC EUR,MD MDL,ME EUR,MG MGA,MH USD,MK MKD,ML XOF,MM MMK,MN MNT,MR MRU,MT EUR,MU MUR,MV MVR,MW MWK,MX MXN,MY MYR,MZ MZN,NA NAD,NE XOF,NG NGN,NI NIO,NL EUR,NO NOK,NP NPR,NR AUD,NZ NZD,OM OMR,PA PAB,PE PEN,PG PGK,PH PHP,PK PKR,PL PLN,PR USD,PS ILS,PT EUR,PW USD,PY PYG,QA QAR,RO RON,RS RSD,RU RUB,RW RWF,SA SAR,SB SBD,SC SCR,SD SDG,SE SEK,SG SGD,SI EUR,SK EUR,SL SLE,SM EUR,SN XOF,SO SOS,SR SRD,SS SSP,ST STN,SV USD,SY SYP,SZ SZL,TD XAF,TG XOF,TH THB,TJ TJS,TL USD,TM TMT,TN TND,TO TOP,TR TRY,TT TTD,TV AUD,TW TWD,TZ TZS,UA UAH,UG UGX,US USD,UY UYU,UZ UZS,VC XCD,VE VES,VN VND,VU VUV,WS WST,XK EUR,YE YER,ZA ZAR,ZM ZMW,ZW USD"
    .split(",")
    .map((x) => x.split(" ") as [string, string]);
const parPays = new Map(MONNAIES);

export const PAYS_MONDE = MONNAIES.map(([code]) => code);
export const deviseDe = (code: string) => parPays.get(code) ?? "EUR";

/** "20137" -> "2A", "20200" -> "2B", "97110" -> "971", "35000" -> "35". */
export const departement = (cp: string) => (cp.startsWith("97") ? cp.slice(0, 3) : cp.startsWith("20") ? (Number(cp) < 20200 ? "2A" : "2B") : cp.slice(0, 2));
