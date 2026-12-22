// Location de véhicules : les mêmes calculs que la base (carbu.frais_location), pour montrer les frais avant de valider.
import type { FraisLocation, LocationPro } from "@/lib/pro";

const cent = (n: number) => Math.round(Number((n * 100).toFixed(6))) / 100;

export type EtatLocation = "a_venir" | "en_cours" | "retard" | "rendu";
export function etatLocation(l: Pick<LocationPro, "parti" | "rendu" | "fin">, maintenant = Date.now()): EtatLocation {
  if (l.rendu) return "rendu";
  if (!l.parti) return "a_venir";
  return Date.parse(l.fin) < maintenant ? "retard" : "en_cours";
}

/** Kilomètres en trop, carburant manquant (niveau sur 8), retard : 1 heure de tolérance, puis chaque jour commencé. */
export function fraisAuto(
  l: Pick<LocationPro, "km_inclus" | "prix_km" | "prix_litre" | "prix_retard" | "km_depart" | "niveau_depart" | "fin">,
  km: number,
  niveau: number,
  rendu: number,
  reservoir: number | null,
): FraisLocation[] {
  const r: FraisLocation[] = [];
  if (l.km_inclus !== null && (l.prix_km ?? 0) > 0) {
    const n = km - (l.km_depart ?? 0) - l.km_inclus;
    if (n > 0) r.push({ type: "km", quantite: n, montant: cent(n * l.prix_km!) });
  }
  if ((l.prix_litre ?? 0) > 0 && (reservoir ?? 0) > 0 && niveau < (l.niveau_depart ?? 0)) {
    const n = Math.round((((l.niveau_depart ?? 0) - niveau) * reservoir!) / 8 * 10) / 10;
    r.push({ type: "carburant", quantite: n, montant: cent(n * l.prix_litre!) });
  }
  const fin = Date.parse(l.fin);
  if ((l.prix_retard ?? 0) > 0 && rendu > fin + 3_600_000) {
    const n = Math.ceil((rendu - fin) / 86_400_000);
    r.push({ type: "retard", quantite: n, montant: cent(n * l.prix_retard!) });
  }
  return r;
}

export const total = (f: FraisLocation[]) => cent(f.reduce((s, x) => s + x.montant, 0));

/** Nombre de jours facturés, au moins 1. */
export const jours = (debut: string, fin: string) => Math.max(1, Math.ceil((Date.parse(fin) - Date.parse(debut) - 3_600_000) / 86_400_000));
