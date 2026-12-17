"use client";
// Connexion à Supabase (comptes et base de l'Espace Pro), sans bibliothèque supplémentaire.
import config from "@/data/config.json";

// L'adresse et la clé publique peuvent venir de Vercel ou de data/config.json.
// Ces deux valeurs sont faites pour être visibles ; la clé secrète ne doit jamais apparaître ici.
const URL_BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL || config.supabaseUrl || "").trim().replace(/\/+$/, "");
const CLE = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  config.supabaseCle ||
  ""
).trim();

export const proConfigure = /^https?:\/\//.test(URL_BASE) && CLE !== "";

interface Session {
  acces: string;
  renouveler: string;
  expire: number; // ms
  email: string;
}
const STOCK = "pf:pro-session";
let session: Session | null | undefined;

function lireSession(): Session | null {
  if (session === undefined) {
    try {
      session = JSON.parse(localStorage.getItem(STOCK) ?? "null") as Session | null;
    } catch {
      session = null;
    }
  }
  return session;
}

function garder(s: Session | null) {
  session = s;
  try {
    if (s) localStorage.setItem(STOCK, JSON.stringify(s));
    else localStorage.removeItem(STOCK);
  } catch {
    // navigation privée : la session dure le temps de la visite
  }
}

export class ErreurPro extends Error {
  constructor(
    message: string,
    readonly deconnecte = false,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: "Email ou mot de passe incorrect.",
  user_already_exists: "Un compte existe déjà avec cet email. Connectez-vous.",
  email_exists: "Un compte existe déjà avec cet email. Connectez-vous.",
  weak_password: "Mot de passe trop simple. Utilisez au moins 8 caractères, avec des lettres et des chiffres.",
  same_password: "Choisissez un mot de passe différent de l'ancien.",
  email_not_confirmed: "Ouvrez d'abord le lien reçu par email pour confirmer votre adresse.",
  email_address_invalid: "Cette adresse email n'est pas valable.",
  validation_failed: "Cette adresse email n'est pas valable.",
  signup_disabled: "Les inscriptions sont fermées pour le moment.",
  email_address_not_authorized: "L'envoi d'emails n'est pas encore activé sur cette application.",
  over_email_send_rate_limit: "Trop d'emails envoyés. Réessayez dans une heure.",
  over_request_rate_limit: "Trop d'essais. Réessayez dans quelques minutes.",
};

async function appeler(chemin: string, corps: unknown, jeton?: string, method = "POST") {
  let rep: Response;
  try {
    rep = await fetch(URL_BASE + chemin, {
      method,
      headers: {
        apikey: CLE,
        "Content-Type": "application/json",
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      },
      body: JSON.stringify(corps),
    });
  } catch {
    throw new ErreurPro("Pas de connexion internet. Vérifiez votre réseau, puis réessayez.");
  }
  const texte = await rep.text();
  let donnees: any = null;
  try {
    donnees = texte ? JSON.parse(texte) : null;
  } catch {
    // réponse illisible, traitée ci-dessous
  }
  return { ok: rep.ok, statut: rep.status, donnees };
}

function ouvrir(d: any): Session | null {
  if (!d?.access_token) return null;
  const s = {
    acces: d.access_token as string,
    renouveler: d.refresh_token as string,
    expire: Date.now() + Number(d.expires_in ?? 3600) * 1000,
    email: (d.user?.email ?? lireSession()?.email ?? "") as string,
  };
  garder(s);
  return s;
}

async function auth(chemin: string, corps: unknown, jeton?: string, method?: string) {
  const r = await appeler(`/auth/v1/${chemin}`, corps, jeton, method);
  if (!r.ok) {
    throw new ErreurPro(MESSAGES[r.donnees?.error_code] ?? "La connexion a échoué. Réessayez dans une minute.");
  }
  return r.donnees;
}

const retour = () => encodeURIComponent(`${location.origin}/pro`);

/** Renvoie true si la personne est connectée, false si elle doit d'abord confirmer son email. */
export async function inscrire(email: string, motDePasse: string): Promise<boolean> {
  return ouvrir(await auth(`signup?redirect_to=${retour()}`, { email, password: motDePasse })) !== null;
}

export async function connecter(email: string, motDePasse: string) {
  ouvrir(await auth("token?grant_type=password", { email, password: motDePasse }));
}

export const motDePasseOublie = (email: string) => auth(`recover?redirect_to=${retour()}`, { email });

export async function changerMotDePasse(motDePasse: string) {
  await auth("user", { password: motDePasse }, await jeton(), "PUT");
}

export function deconnecter() {
  const s = lireSession();
  garder(null);
  if (s) appeler("/auth/v1/logout?scope=local", {}, s.acces).catch(() => {});
}

export const estConnecte = () => lireSession() !== null;
export const emailConnecte = () => lireSession()?.email ?? "";

/** Lien reçu par email (confirmation ou mot de passe oublié) : la session est dans l'adresse. */
export function lireLienEmail(): "recovery" | "autre" | "erreur" | null {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.get("access_token") && !p.get("error")) return null;
  history.replaceState(null, "", location.pathname + location.search);
  if (p.get("error")) return "erreur";
  ouvrir(Object.fromEntries(p));
  return p.get("type") === "recovery" ? "recovery" : "autre";
}

/** Fonction ouverte à tous, sans compte (signalements). */
export async function appelPublic<T>(fonction: string, args: Record<string, unknown>): Promise<T> {
  const r = await appeler(`/rest/v1/rpc/${fonction}`, args);
  // P0001 : refus expliqué par nos propres fonctions ; le reste est technique.
  if (!r.ok) throw new Error(r.donnees?.code === "P0001" ? r.donnees.message : "Le service ne répond pas. Réessayez dans une minute.");
  return r.donnees as T;
}

let renouvellement: Promise<string> | null = null;

async function jeton(): Promise<string> {
  const s = lireSession();
  if (!s) throw new ErreurPro("Connectez-vous.", true);
  if (s.expire - Date.now() > 60_000) return s.acces;
  // Un seul renouvellement à la fois : le jeton ne peut servir qu'une fois.
  renouvellement ??= (async () => {
    const r = await appeler("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.renouveler });
    const nouvelle = r.ok ? ouvrir(r.donnees) : null;
    if (nouvelle) return nouvelle.acces;
    if (r.statut >= 500 || r.statut === 429) throw new ErreurPro("Le service ne répond pas. Réessayez dans une minute.");
    garder(null);
    throw new ErreurPro("Votre session a expiré. Reconnectez-vous.", true);
  })().finally(() => {
    renouvellement = null;
  });
  return renouvellement;
}

/** Appelle une fonction de la base. Les droits sont vérifiés par la base, pas ici. */
export async function base<T = unknown>(fonction: string, args: Record<string, unknown> = {}, anonyme = false): Promise<T> {
  const r = await appeler(`/rest/v1/rpc/pro_${fonction}`, args, anonyme ? undefined : await jeton());
  if (r.ok) return r.donnees as T;
  if (r.statut === 401) {
    garder(null);
    throw new ErreurPro("Votre session a expiré. Reconnectez-vous.", true);
  }
  // P0001 : message écrit pour l'utilisateur dans base-de-donnees.sql
  if (r.donnees?.code === "P0001") throw new ErreurPro(r.donnees.message);
  if (r.donnees?.code === "PGRST202") throw new ErreurPro("La base de données n'est pas encore installée (fichier base-de-donnees.sql).");
  console.error("[pro]", fonction, r.statut, r.donnees);
  throw new ErreurPro("L'action n'a pas abouti. Vérifiez les champs, puis réessayez.");
}

/* ------------------------------ Types ------------------------------ */

export type Droit = "equipe" | "trajets" | "entretien" | "comptabilite";
export type Role = "patron" | "chef" | "mecanicien" | "comptable" | "conducteur";

export interface TrajetPro {
  id?: string;
  membre: string | null;
  nom?: string;
  debut?: string;
  pause?: boolean;
  km?: number;
  demande?: string | null;
  motif?: string | null;
}
export interface Vehicule {
  id: string;
  plaque: string;
  nom: string;
  type: string;
  carburant: string;
  reservoir: number;
  hauteur: number | null;
  tva: number;
  km: number;
  trajet: TrajetPro | null;
}
export interface Depot {
  id: string;
  nom: string;
  adresse: string;
  lat: number;
  lng: number;
  rayon: number;
}
export interface Membre {
  id: string;
  nom: string;
  role: Role;
  domicile: boolean;
  permissions: Droit[];
  inscrit: boolean;
  code: string | null;
}
export interface MessagePro {
  id: string;
  type: "consigne" | "probleme";
  de: string;
  a: string | null;
  pour_moi: boolean | null;
  de_moi: boolean;
  vehicule: string | null;
  plaque: string | null;
  texte: string;
  quand: string;
  lu: string | null;
  regle: string | null;
}
export interface Entretien {
  id: string;
  vehicule: string;
  libelle: string;
  km: number | null;
  le: string | null;
}
export interface Ticket {
  id: string;
  quand: string;
  plaque: string;
  nom: string;
  station: string;
  carburant: string;
  litres: number;
  montant: number;
  km: number | null;
  tva_pct: number;
  photo: boolean;
  a_verifier: string[];
}
export interface Tableau {
  structure: { id: string; nom: string; secteur: string };
  moi: { id: string; nom: string; role: Role; domicile: boolean; permissions: Droit[] };
  vehicules: Vehicule[];
  depots: Depot[];
  membres: Membre[];
  messages: MessagePro[];
  entretiens: Entretien[];
  tickets: Ticket[];
}

export const ROLES: Record<Role, string> = {
  patron: "Responsable",
  chef: "Chef d'équipe",
  mecanicien: "Mécanicien",
  comptable: "Comptable",
  conducteur: "Conducteur",
};
export const DROITS: Record<Droit, string> = {
  trajets: "Voir et gérer les trajets",
  entretien: "Pannes et entretien",
  comptabilite: "Tickets et TVA",
  equipe: "Équipe, véhicules et dépôts",
};
export const DROITS_PAR_ROLE: Record<Role, Droit[]> = {
  patron: ["trajets", "entretien", "comptabilite", "equipe"],
  chef: ["trajets"],
  mecanicien: ["entretien"],
  comptable: ["comptabilite"],
  conducteur: [],
};
export const SECTEURS = [
  "Entreprise ou livraison en utilitaire",
  "Transport poids lourd",
  "Livraison en scooter ou 2-roues",
  "Agence de location",
  "Artisan ou BTP",
  "Auto-école",
  "VTC ou taxi",
  "Association ou sécurité",
];
export const TYPES: Record<string, string> = {
  voiture: "Voiture",
  utilitaire: "Utilitaire",
  poids_lourd: "Poids lourd",
  deux_roues: "Scooter ou moto",
  engin: "Engin de chantier",
};
export const CARBURANTS_PRO = ["Gazole", "SP95-E10", "SP95-E5", "SP98", "E85", "GPL", "GNR", "Électrique"];

/** Ce que chaque écran reçoit. `faire` exécute une action, recharge tout et renvoie true si elle a réussi. */
export interface PropsPro {
  t: Tableau;
  droit: (d: Droit) => boolean;
  faire: (fonction: string, args: Record<string, unknown>, succes?: string) => Promise<boolean>;
}
