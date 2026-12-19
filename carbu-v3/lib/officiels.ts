// Pays où l'État fixe le prix du carburant. Les chiffres sont dans data/prix-officiels.json, relevés à la main.
import donnees from "@/data/prix-officiels.json";

export interface Officiel { essence: number; gazole: number; depuis: string; verifie: string }
const JOURS_MAX = 120; // au-delà, le prix a pu changer sans que personne ne le corrige

const liste = donnees as unknown as Record<string, Officiel | string>;

export function prixOfficiel(pays: string, maintenant = Date.now()): Officiel | null {
  const o = Object.hasOwn(liste, pays) ? liste[pays] : null;
  return o && typeof o === "object" && maintenant - Date.parse(o.verifie) < JOURS_MAX * 86_400_000 ? o : null;
}
