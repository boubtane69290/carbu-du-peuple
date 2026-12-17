// « Vous avez économisé X € » : calcul simple, montré en entier à la personne.
import type { Plein } from "@/components/Carnet";

/** Ce qu'on savait au moment de choisir la station. */
export interface Reference {
  moyenne: number; // prix moyen au litre des stations proches, hors autoroute
  stations: number; // nombre de stations comptées
  detourKm: number; // km en plus, aller-retour, par rapport à la plus proche
  conso: number; // L/100 km
}

export interface Calcul {
  plein: Plein;
  gain: number; // avant le détour
  detour: number; // coût du détour
  net: number;
}

/** null si le plein n'a pas été noté depuis une station : on ne devine rien. */
export function calculer(p: Plein): Calcul | null {
  const r = p.ref;
  if (!r || !(r.moyenne > 0) || !(r.stations >= 2)) return null;
  const gain = (r.moyenne - p.prix) * p.litres;
  const detour = (r.detourKm * r.conso * p.prix) / 100;
  return { plein: p, gain, detour, net: gain - detour };
}

/** Pleins de l'année, dans une seule monnaie. Les pleins perdants sont comptés aussi. */
export function bilan(pleins: Plein[], annee: string, devise: string): { total: number; calculs: Calcul[] } {
  const calculs = pleins.filter((p) => p.date.startsWith(annee) && (p.devise ?? "EUR") === devise).flatMap((p) => calculer(p) ?? []);
  return { total: calculs.reduce((s, c) => s + c.net, 0), calculs };
}
