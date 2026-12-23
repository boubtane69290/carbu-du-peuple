"use client";
// Sans réseau : les pleins, frais et trajets notés restent sur le téléphone, puis partent dès que le réseau revient.
import { base } from "@/lib/pro";

/** Ce qui peut attendre sans risque : une seule ligne ajoutée, rien n'est modifié ni supprimé. */
// Le pointage garde l'heure du clic ; une photo de chantier attend aussi, tant qu'il reste de la place.
export const PEUT_ATTENDRE = new Set(["ticket", "frais", "ik", "recharge", "element", "element_etat", "pointer", "changer_chantier", "photo_chantier"]);
const CLE = "fullx-attente";
const HORS_LIGNE = "Pas de connexion internet. Vérifiez votre réseau, puis réessayez.";

export interface EnAttente {
  id: string;
  espace: string;
  fonction: string;
  args: Record<string, unknown>;
  le: string;
}

export function enAttente(espace?: string): EnAttente[] {
  try {
    const l = JSON.parse(localStorage.getItem(CLE) ?? "[]") as EnAttente[];
    return espace ? l.filter((x) => x.espace === espace) : l;
  } catch {
    return [];
  }
}
const ecrire = (l: EnAttente[]) => localStorage.setItem(CLE, JSON.stringify(l));

export const sansReseau = (e: unknown) => (typeof navigator !== "undefined" && !navigator.onLine) || (e instanceof Error && e.message === HORS_LIGNE);

/** Garde l'envoi sur le téléphone. Faux s'il n'y a plus de place. */
export function mettreEnAttente(espace: string, fonction: string, args: Record<string, unknown>): boolean {
  try {
    const l = [...enAttente(), { id: crypto.randomUUID(), espace, fonction, args, le: new Date().toISOString() }];
    // Les photos prennent de la place : au-delà de 4 Mo en attente, on refuse plutôt que de tout perdre.
    if (JSON.stringify(l).length > 4_000_000) return false;
    ecrire(l);
    return true;
  } catch {
    return false;
  }
}

let enCours = false;
/** Envoie ce qui attend, dans l'ordre. S'arrête au premier souci de réseau ; un refus de la base est rendu, puis retiré. */
export async function envoyerAttente(): Promise<{ envoyes: number; refus: string[] }> {
  const r = { envoyes: 0, refus: [] as string[] };
  if (enCours) return r;
  enCours = true;
  try {
    for (const x of enAttente()) {
      try {
        await base(x.fonction, x.args);
        r.envoyes++;
      } catch (e) {
        if (sansReseau(e) || (e as { deconnecte?: boolean }).deconnecte) break;
        r.refus.push((e as Error).message);
      }
      ecrire(enAttente().filter((y) => y.id !== x.id));
    }
  } finally {
    enCours = false;
  }
  return r;
}
