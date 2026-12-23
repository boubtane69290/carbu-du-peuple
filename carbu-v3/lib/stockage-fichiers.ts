"use client";
// Un seul passage pour les photos et les PDF. Aujourd'hui, tout est rangé dans la base Supabase.
// Le jour où les fichiers iront dans Cloudflare R2, seul ce fichier (et une route serveur) changera :
// les écrans appellent lireFichier / pourEnvoi, sans savoir où le fichier est rangé.
import { base } from "@/lib/pro";

/** Les trois familles de fichiers : papiers, photos d'état des lieux et pièces jointes ; photos de tickets ; photos de chantier. */
export type SorteFichier = "fichier" | "ticket" | "chantier";

/** Où vont les nouveaux fichiers. Seul « base » existe pour l'instant : R2 n'est pas activé. */
export const EMPLACEMENT_ACTIF: "base" | "r2" = "base";

/** Le chemin d'un fichier, le même que celui écrit par la base : identifiant_entreprise/annee/identifiant.ext. */
export function cheminFichier(structure: string, id: string, mime: "image/jpeg" | "application/pdf", quand: string | Date = new Date()): string {
  const annee = new Date(quand).getUTCFullYear();
  return `${structure}/${annee}/${id}.${mime === "application/pdf" ? "pdf" : "jpg"}`;
}

const LECTURE: Record<SorteFichier, (id: string) => Promise<string | null>> = {
  fichier: (id) => base<string>("fichier", { p_fichier: id }),
  ticket: (id) => base<string | null>("photo", { p_ticket: id }),
  chantier: (id) => base<string>("voir_photo_chantier", { p_id: id }),
};

/**
 * Le contenu d'un fichier, prêt pour une balise <img> ou un téléchargement.
 * Aujourd'hui : une adresse « data: » lue dans la base, après vérification des droits.
 * Avec R2 : une adresse temporaire (quelques minutes) donnée par une route serveur, après la même vérification.
 */
export async function lireFichier(sorte: SorteFichier, id: string): Promise<string | null> {
  return LECTURE[sorte](id);
}

/**
 * Ce qu'on envoie à la base pour un nouveau fichier (photo déjà réduite sur le téléphone, ou PDF).
 * Aujourd'hui : le fichier lui-même, en « data: ». Avec R2 : on l'enverra d'abord dans R2, puis on donnera sa clé.
 */
export async function pourEnvoi(donnees: string): Promise<string> {
  return donnees;
}
