// Services des stations françaises. L'ordre est celui de l'affichage.
// Le motif reconnaît le service dans le fichier de l'État ; AdBlue vient d'OpenStreetMap (lib/osm.ts).
export const SERVICES = {
  adblue: ["AdBlue à la pompe", /adblue/i],
  lavage: ["Lavage", /lavage/i],
  gonflage: ["Gonflage des pneus", /gonflage/i],
  toilettes: ["Toilettes", /toilettes/i],
  boutique: ["Boutique", /boutique/i],
  repas: ["Repas", /restauration|\bbar\b/i],
  douches: ["Douches", /douche/i],
  gaz: ["Bouteilles de gaz", /gaz domestique|butane/i],
  colis: ["Relais colis", /relais colis/i],
  reparation: ["Réparation", /r[ée]paration|entretien/i],
  camping: ["Camping-cars", /camping/i],
  bebe: ["Espace bébé", /b[ée]b[ée]/i],
  argent: ["Distributeur de billets", /distributeur automatique de billets|\bDAB\b/i],
  laverie: ["Laverie", /laverie/i],
  location: ["Location de véhicule", /location de v[ée]hicule/i],
  gnv: ["Gaz naturel (GNV)", /\bGNV\b/i],
  wifi: ["Wifi", /wi-?fi/i],
} as const satisfies Record<string, readonly [string, RegExp]>;

export type Service = keyof typeof SERVICES;
export const CODES = Object.keys(SERVICES) as Service[];
export const estService = (s: string | null): s is Service => s !== null && (CODES as string[]).includes(s);
export const codeService = (texte: string) => CODES.find((c) => SERVICES[c][1].test(texte));

/** Moyens de paiement utiles aux professionnels : nom affiché et étiquettes d'OpenStreetMap. */
export const CARTES = {
  dkv: ["DKV", ["payment:dkv"]],
  uta: ["UTA", ["payment:uta"]],
  total: ["TotalEnergies", ["payment:total_card", "payment:total", "payment:gr"]],
  esso: ["Esso", ["payment:esso_card", "payment:esso"]],
  shell: ["Shell", ["payment:euroshell", "payment:shell"]],
  routex: ["BP, Routex", ["payment:routex", "payment:bp_card"]],
  eurowag: ["Eurowag", ["payment:eurowag"]],
  as24: ["AS 24", ["payment:as24", "payment:as_24"]],
  especes: ["Espèces", ["payment:cash", "payment:coins", "payment:notes"]],
} as const satisfies Record<string, readonly [string, readonly string[]]>;

export type Carte = keyof typeof CARTES;
export const CODES_CARTES = Object.keys(CARTES) as Carte[];
export const estCarte = (s: string | null): s is Carte => s !== null && (CODES_CARTES as string[]).includes(s);
