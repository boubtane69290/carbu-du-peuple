// Numéros d'urgence. Une erreur ici peut coûter cher : ne rien ajouter sans source officielle.
// Vérifiés le 17 décembre 2026 : service-public.gouv.fr, gov.uk, voyage.gc.ca, diplomatie.gouv.fr, osac.gov, liste de Wikipédia.

export interface Numero {
  nom: string; // clé de traduction
  tel: string;
  sms?: boolean;
}

const UNION = "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK IS LI NO";
const TOUS = "Toutes les urgences";
const POLICE = "Police";
const GENDARMES = "Gendarmerie (hors des villes)";
const MEDICAL = "Urgence médicale";
const POMPIERS = "Pompiers";
const POMPIERS_SECOURS = "Pompiers et secours";
const n = (nom: string, tel: string): Numero => ({ nom, tel });

const PAR_PAYS: Record<string, Numero[]> = {
  FR: [n(TOUS, "112"), n(MEDICAL, "15"), n("Police ou gendarmerie", "17"), n(POMPIERS, "18"), { nom: "Sourds et malentendants, par SMS", tel: "114", sms: true }],
  BE: [n(TOUS, "112"), n(POLICE, "101")],
  DE: [n(TOUS, "112"), n(POLICE, "110")],
  // Les sources officielles ne donnent pas toutes les mêmes numéros au Maroc : on affiche les deux séries.
  MA: [n(POLICE, "19"), n(GENDARMES, "177"), n(POMPIERS_SECOURS, "15"), n("Police, autre numéro", "190"), n("Pompiers et ambulance, autre numéro", "150")],
  DZ: [n(POLICE, "1548"), n(GENDARMES, "1055"), n(POMPIERS_SECOURS, "14"), n("Police, autre numéro", "17"), n("Pompiers et secours, autre numéro", "1021")],
  TN: [n(POLICE, "197"), n("Garde nationale (hors des villes)", "193"), n(MEDICAL, "190"), n(POMPIERS_SECOURS, "198")],
  CH: [n(TOUS, "112"), n(POLICE, "117"), n(MEDICAL, "144"), n(POMPIERS, "118")],
  GB: [n(TOUS, "999"), n(TOUS, "112")],
  NO: [n(POLICE, "112"), n(MEDICAL, "113"), n(POMPIERS, "110")],
  TR: [n(TOUS, "112")],
  SN: [n(POLICE, "17"), n(POMPIERS, "18"), n(MEDICAL, "1515")],
  CI: [n(POLICE, "110"), n(MEDICAL, "185"), n(POMPIERS, "180")],
  EG: [n(POLICE, "122"), n(MEDICAL, "123"), n(POMPIERS, "180")],
  AE: [n(POLICE, "999"), n(MEDICAL, "998"), n(POMPIERS, "997")],
  US: [n(TOUS, "911")],
  CA: [n(TOUS, "911")],
  MX: [n(TOUS, "911")],
  BR: [n(POLICE, "190"), n(MEDICAL, "192"), n(POMPIERS, "193")],
  AR: [n(TOUS, "911"), n(MEDICAL, "107"), n(POMPIERS, "100")],
  CN: [n(POLICE, "110"), n(MEDICAL, "120"), n(POMPIERS, "119")],
  IN: [n(TOUS, "112")],
  JP: [n(POLICE, "110"), n("Pompiers et ambulance", "119")],
  KR: [n(POLICE, "112"), n("Pompiers et ambulance", "119")],
  AU: [n(TOUS, "000")],
  NZ: [n(TOUS, "111")],
};

/** `sur` est faux quand les numéros du pays ne sont pas vérifiés : seul le 112 est alors proposé, avec un avertissement. */
export function urgencesDe(pays: string): { numeros: Numero[]; sur: boolean } {
  const connus = PAR_PAYS[pays];
  if (connus) return { numeros: connus, sur: true };
  return { numeros: [n(TOUS, "112")], sur: UNION.split(" ").includes(pays) };
}
