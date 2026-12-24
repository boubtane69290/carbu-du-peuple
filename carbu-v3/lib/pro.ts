"use client";
// Connexion à Supabase (comptes et base de l'Espace Pro), sans bibliothèque supplémentaire.
import config from "@/data/config.json";
import { traduits } from "@/lib/langue";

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

// Le lien reçu par email ouvre toujours /pro, qui renvoie ensuite les particuliers vers leur écran.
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

export async function jeton(): Promise<string> {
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
  projet?: string | null;
  photos?: boolean; // photos de prise déjà faites
}
export interface Vehicule {
  id: string;
  plaque: string;
  nom: string;
  type: string;
  carburant: string;
  carburant2?: string | null; // deuxième énergie : hybride rechargeable, GPL…
  reservoir: number | null;
  hauteur: number | null;
  tva: number;
  km: number;
  trajet: TrajetPro | null;
  etat: "non" | "proposees" | "obligatoires"; // photos d'état des lieux
  lieu: string | null; // où il a été rendu la dernière fois
  lieu_le: string | null;
  expire: string[]; // échéances légales dépassées
  statut: "ok" | "panne" | "revision" | "hors_service";
  conso?: number | null; // notée par l'entreprise, aux 100 km
  hs?: { texte: string; de: string; quand: string } | null; // pourquoi il est hors service
  depot: string | null;
  equipements: string[];
  note: string;
  contrat: Contrat | null;
  km_le?: string | null; // date du dernier relevé de kilométrage
  propre: boolean | null; // au dernier retour
  niveaux: string[] | null; // à refaire, au dernier retour
  documents: DocumentPro[]; // vide si la personne n'a pas le droit de les voir
  critair?: string | null; // "0" (électrique) à "5", ou "aucune"
  pneus?: "ete" | "hiver" | "quatre_saisons" | null;
  cles?: string; // où sont les clés
  cles_le?: string | null;
  loue?: { id: string; numero: number; fin: string; type: "location" | "pret"; client: string | null } | null; // chez un client
}
export interface Contrat {
  debut: string;
  fin: string;
  loyer?: number | null;
  km_debut: number;
  km: number; // compris dans le contrat, au total
}
export interface Fournisseur {
  id: string;
  type: string;
  nom: string;
  telephone: string;
  email: string;
}
export interface Sinistre {
  id: string;
  vehicule: string;
  le: string;
  detail: string;
  cout: number;
  franchise: number;
  clos: boolean;
}
export interface Avance {
  id: string;
  membre: string;
  nom: string;
  le: string;
  montant: number;
  detail: string;
}
export interface Pointage {
  id: string;
  membre: string;
  nom: string;
  debut: string;
  fin: string | null;
  pause: number;
  corrige: boolean;
  projet?: string | null;
}
export interface Rapport {
  id: string;
  projet: string | null;
  sorte: "bon" | "pv";
  contenu: { date?: string; travaux?: string; heures?: string; materiel?: string; reserves?: string; sans_reserve?: boolean; adresse?: string; client?: string; arrivee?: string; depart?: string; panne?: string; satisfaction?: number; genre?: "livraison" | "mes"; articles?: string; photo?: string; recu_par?: string; client_id?: string; tests?: { nom: string; serie: string; ok: boolean }[]; video?: string[] };
  signe: boolean;
  signe_nom: string;
  par: string | null;
  cree: string;
}
export interface PhotoChantier {
  id: string;
  projet: string;
  moment: "avant" | "pendant" | "apres";
  legende: string;
  par: string | null;
  membre: string | null;
  cree: string;
}
export interface Absence {
  id: string;
  membre: string;
  du: string;
  au: string;
  statut?: "demandee" | "acceptee" | "refusee";
}
/** Les absences qui comptent : celles notées par le responsable et les congés acceptés. */
/** Les absences acceptées qui ne sont pas encore finies (le tableau garde aussi celles du mois, pour le calendrier). */
export const absencesValides = (l: Absence[]) => { const auj = new Date().toLocaleDateString("sv-SE"); return l.filter((a) => (a.statut ?? "acceptee") === "acceptee" && a.au >= auj); };
export interface DocumentPro {
  id: string;
  type: string;
  nom: string;
  pdf: boolean;
}
export interface Projet {
  id: string;
  nom: string;
  actif: boolean;
  cree?: string;
  affectes?: string[]; // équipe du chantier ; vide : tout le monde
  client_pref?: string | null;
  prevu?: number | null; // heures prévues
  passe_min?: number | null; // temps pointé sur ce chantier
  adresse?: string;
  client?: string | null;
  client_nom?: string | null;
  client_telephone?: string | null;
  lien?: string | null; // accès du sous-traitant
  lien_nom?: string | null;
  note?: string;
  /** Accès : entrée (digicode, portail), clés, stationnement, étage, animal, disponibilités, consignes. */
  acces?: Partial<Record<"entree" | "cles" | "stationnement" | "etage" | "animal" | "dispo" | "consignes", string>>;
}
/** Clés confiées par un client : qui les a, depuis quand. */
export interface Cle {
  id: string;
  projet: string | null;
  libelle: string;
  membre: string | null;
  nom: string | null;
  depuis: string;
  rendue: string | null;
  historique: { quand: string; par: string; vers: string }[];
}
export type Sorte = "tache" | "materiau" | "course" | "bord" | "stock" | "outil";
/** Une ligne de liste : tâche, matériau, course, contenu d'un véhicule, stock, outil. */
export interface Element {
  id: string;
  sorte: Sorte;
  projet: string | null;
  vehicule: string | null;
  libelle: string;
  quantite: number | null;
  unite: string;
  prix_ht: number | null;
  seuil: number | null;
  etat: "a_faire" | "fait" | "achete" | "pose";
  membre: string | null;
  nom: string | null;
  depuis: string | null;
  fait_par: string | null;
  fait_le: string | null;
  cree_par: string | null;
  chez?: string | null; // outil : chantier où il se trouve
  controle?: string;
  controle_le?: string | null;
  etat_outil?: "ok" | "casse" | "manquant";
}
export interface Reservation {
  id: string;
  vehicule: string;
  debut: string;
  fin: string;
  pour_moi: boolean;
  nom: string | null;
  statut?: "demandee" | "acceptee"; // un salarié demande, le responsable accepte
  motif?: string | null;
}
export const reservee = (r: { statut?: string }) => r.statut !== "demandee";
export interface Habilitation {
  membre: string;
  nom: string;
  type: string;
  le: string;
}
export interface Materiel {
  id: string;
  membre: string;
  nom: string;
  parti: boolean;
  type: string;
  libelle: string;
  fin: string;
  remis: string;
  a_desactiver: string | null;
  desactive: string | null;
}
export interface Conso {
  vehicule: string;
  n: number;
  moyenne: number;
  recente: number | null; // 3 derniers intervalles, à partir de 6
  habituelle: number | null;
  alerte: boolean;
}
export interface Frais {
  id: string;
  quand: string;
  plaque: string;
  nom: string;
  type: string;
  montant: number;
  tva: number | null;
  numero?: string; // de la facture
  detail: string;
  projet: string | null;
  photo: string | null;
  /** Repas : pour qui (« Toute l'équipe », « Paul, Léa »). */
  convives?: string;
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
  plafond?: number | null; // carburant et frais par mois
  masquer?: string[];
}
export interface MessagePro {
  id: string;
  type: "consigne" | "probleme";
  hs?: boolean; // le véhicule ne peut plus rouler
  de: string;
  de_id?: string;
  fichier?: { id: string; nom: string; pdf: boolean } | null;
  a: string | null;
  pour_moi: boolean | null;
  de_moi: boolean;
  vehicule: string | null;
  plaque: string | null;
  texte: string;
  categorie: string;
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
  type: string;
  cout: number | null; // prévu
  mois: number | null; // se répète tous les … mois
  jours?: number | null; // ou tous les … jours
  tous_km?: number | null; // ou tous les … km (vidange)
}
export interface Ticket {
  id: string;
  quand: string;
  plaque: string;
  nom: string;
  station: string;
  numero?: string; // du ticket ou de la facture
  carburant: string;
  litres: number;
  montant: number;
  km: number | null;
  membre?: string | null;
  prix_min?: number | null; // prix le plus bas à 5 km au moment du plein
  tva_pct: number; // part récupérable
  taux?: number; // taux de TVA le jour du ticket
  photo: boolean;
  projet: string | null;
  pays: string;
  corrections: { par: string; quand: string; litres: number; montant: number; km: number | null }[];
  a_verifier: string[];
}
/** Voiture d'un client, à vendre ou à livrer. Chaque champ peut manquer. */
export type FicheAtelier = Partial<Record<string, string>>;
export interface VoitureAtelier {
  id: string;
  statut: string;
  fiche: FicheAtelier;
  cree: string;
  maj: string;
  par: string | null;
}
export const GARAGE = "Garage ou mécanicien";
export const STATUTS_ATELIER: Record<string, string> = traduits({
  a_voir: "À regarder",
  panne: "En panne",
  devis: "Devis à accepter",
  pieces: "Attend une pièce",
  reparation: "En réparation",
  prete: "Prête, à rendre",
  a_vendre: "À vendre",
  vendue: "Vendue",
  a_livrer: "À livrer",
  livree: "Livrée ou rendue",
});
export interface Mission {
  id: string;
  jour: string; // AAAA-MM-JJ
  ordre: number;
  membre: string | null;
  nom: string | null;
  vehicule: string | null;
  titre: string;
  adresse: string;
  detail: string;
  heure: string;
  fait: string | null;
  note: string;
  client?: string | null;
  client_pref?: string | null;
}
export interface ClientPro {
  id: string;
  nom: string;
  telephone: string;
  email: string;
  adresse: string;
  note: string;
  permis?: string;
  permis_le?: string | null;
  rappels?: boolean; // accepte les rappels (CT, entretien)
  preferences?: string; // montré à l'équipe avant l'intervention
  remise?: number | null; // client fidèle, en %
}
export interface VoitureClient {
  id: string;
  client: string;
  plaque: string;
  nom: string;
  ct_le: string | null;
  entretien_le: string | null;
  entretien_km: number | null;
  note: string;
  relance_le: string | null;
}
export interface RendezVous {
  id: string;
  client: string | null;
  voiture_id: string | null;
  jour: string;
  heure: string;
  nom: string;
  telephone: string;
  voiture: string;
  plaque: string;
  travaux: string;
  statut: "prevu" | "arrive" | "annule";
}
export interface FraisLocation {
  type: "km" | "carburant" | "retard" | "degats" | "nettoyage" | "autre";
  quantite?: number;
  libelle?: string;
  montant: number;
}
export interface LocationPro {
  id: string;
  numero: number;
  type: "location" | "pret";
  vehicule: string;
  client_id: string | null;
  client: { nom: string; telephone: string; email: string; adresse: string; permis?: string; permis_le?: string | null };
  debut: string;
  fin: string;
  prix: number | null;
  caution: number | null;
  km_inclus: number | null;
  prix_km: number | null;
  prix_retard: number | null;
  prix_litre: number | null;
  conditions: string;
  parti: string | null;
  km_depart: number | null;
  niveau_depart: number | null;
  permis: boolean;
  note_depart: string;
  rendu: string | null;
  km_retour: number | null;
  niveau_retour: number | null;
  note_retour: string;
  frais: FraisLocation[];
  total_frais: number;
  caution_statut: "aucune" | "prise" | "rendue" | "retenue";
  caution_retenue: number | null;
  litige: boolean;
  signe_retour: boolean;
}
export interface LigneVente {
  designation: string;
  quantite: number;
  unite: string;
  prix_ht: number;
  tva: number;
  total_ht?: number;
  /** Remise en % sur cette ligne. */
  remise?: number;
  /** Prix d'achat HT : pour la marge, jamais imprimé ni montré au client. */
  achat?: number | null;
  /** Titre de partie (« Salle de bain ») : aucun montant. */
  titre?: boolean;
}
export interface Vente {
  id: string;
  type: "devis" | "facture" | "avoir";
  numero: string | null;
  statut: "brouillon" | "emis" | "accepte" | "refuse";
  emis: string | null;
  date_prestation: string | null;
  echeance: string | null;
  valable: string | null;
  client_id: string | null;
  client: { nom?: string; adresse?: string; email?: string; telephone?: string; siren?: string; tva_intra?: string; livraison?: string; pro?: string };
  categorie: "PS" | "LB" | "LBPS";
  lignes: LigneVente[];
  /** Le chantier créé depuis ce devis. */
  projet?: string | null;
  ht: number;
  tva: number;
  ttc: number;
  details: Record<string, string>;
  objet: string;
  notes: string;
  vendeur: Record<string, string> | null;
  source: string | null;
  location: string | null;
  accepte: string | null;
  signe: boolean;
  cree: string;
  conditions?: { acompte?: string; situation?: number; retenue?: number; autoliquidation?: string; tva_reduite?: string; debut?: string; duree?: string };
  lien?: string | null; // signature à distance
  reponse_nom?: string | null;
}
export interface PrixPro {
  id: string;
  designation: string;
  unite: string;
  prix_ht: number;
  tva: number;
}
/** Paquet 23 : stock par lieu (entrepôt, agence, véhicule), commandes et préparations. */
export interface LieuStock { id: string; nom: string; type: "entrepot" | "agence" | "vehicule"; vehicule: string | null; actif: boolean }
export interface Article {
  id: string; nom: string; reference: string; code: string; unite: string; achat: number | null; fournisseur: string | null; ref_fournisseur: string;
  delai: number | null; seuil_commande: number | null; seuil_rupture: number | null; stocks: { lieu: string; q: number; ou: string }[];
}
export interface Mouvement { id: string; article: string; lieu: string; vers: string | null; projet: string | null; motif: string; delta: number; apres: number; nom: string | null; note: string; le: string }
export interface Commande { id: string; fournisseur: string | null; statut: "a_envoyer" | "envoyee" | "recue" | "annulee"; lignes: { article: string; quantite: number }[]; suivi: string; cree_le: string; maj_le: string }
export interface Preparation {
  id: string; nom: string; projet: string | null; lieu: string; vers: string | null; statut: "en_preparation" | "prete" | "expediee" | "livree";
  lignes: { article: string; quantite: number; fait: boolean }[]; suivi: string; sortie_faite: boolean; maj_le: string;
}
export interface Logistique { lieux: LieuStock[]; articles: Article[]; mouvements: Mouvement[]; commandes: Commande[]; preparations: Preparation[] }
export const totalArticle = (a: Article) => a.stocks.reduce((s, x) => s + Number(x.q), 0);
/** « rupture » sous le seuil de rupture, « commander » sous le seuil de commande. */
export function niveauStock(a: Article): "rupture" | "commander" | null {
  const q = totalArticle(a);
  if (a.seuil_rupture !== null && q <= Number(a.seuil_rupture)) return "rupture";
  if (a.seuil_commande !== null && q <= Number(a.seuil_commande)) return "commander";
  return null;
}

export interface Tableau {
  structure: { id: string; nom: string; secteur: string; regles: string; budget: number | null; pays: string[]; devise?: string; tva?: number; devise_fixe?: boolean; controle?: string[]; modules?: Partial<Record<Module, boolean>>; releve_km?: boolean };
  missions?: Mission[];
  locations?: LocationPro[]; // absent tant que la base n'est pas à jour
  clients?: ClientPro[];
  voitures_clients?: VoitureClient[];
  ventes?: Vente[];
  prix?: PrixPro[];
  elements?: Element[];
  modeles?: { id: string; nom: string; lignes: LigneVente[] }[];
  pointages?: Pointage[];
  phrases?: { id: string; texte: string; par: string | null }[];
  logistique?: Logistique;
  annuaire?: { id: string; nom: string; role: string; tel: string }[];
  conges?: { membre: string; an: number | null; debut: string; pris: number }[];
  heures_semaine?: number;
  fil?: { id: string; projet: string; de: string; de_id: string; texte: string; urgent: boolean; mentions: string[]; quand: string; piece: string | null }[];
  fil_lus?: { membre: string; projet: string; lu: string }[];
  contrats_entretien?: { id: string; client: string; type: string; libelle: string; prochain: string; mois: number; fait: string | null }[];
  tournees?: { id: string; nom: string; jours: number[]; client: string | null; client_nom: string | null; client_pref: string | null; adresse: string; membre: string | null; taches: string[] }[];
  passages?: { tournee: string; jour: string; coches: number[]; fini: string | null; par: string | null; note: string }[];
  creneaux?: { id: string; jour: string; heure: string; duree: number; client: string | null; nom: string | null; motif: string; pris: string | null; confirme: string | null; mission: string | null }[];
  equipements?: { id: string; client: string; type: string; modele: string; serie: string; emplacement: string; pose: string | null; garantie: string | null; genre?: string }[];
  outil_histo?: { element: string; quand: string; quoi: string; detail: string; par: string }[];
  demandes_client?: { id: string; client: string; nom: string; vente: string | null; texte: string; photo: boolean; reponse: string | null; repondu_le: string | null; traitee: boolean; cree_le: string; panne?: boolean }[] | null;
  rapports?: Rapport[];
  cles?: Cle[];
  photos_chantier?: PhotoChantier[];
  facturation?: Record<string, string> | null;
  rendez_vous?: RendezVous[];
  moi: { id: string; nom: string; role: Role; domicile: boolean; permissions: Droit[]; masquer?: string[]; push?: string[]; reglages?: Record<string, unknown> };
  anciens?: { id: string; nom: string; role: string; permissions: Droit[]; domicile: boolean }[];
  vehicules: Vehicule[];
  depots: Depot[];
  membres: Membre[];
  messages: MessagePro[];
  entretiens: Entretien[];
  tickets: Ticket[];
  projets: Projet[];
  reservations: Reservation[];
  habilitations: Habilitation[];
  materiel: Materiel[];
  consos: Conso[];
  atelier?: VoitureAtelier[]; // absent tant que la base n'est pas à jour
  fournisseurs: Fournisseur[];
  sinistres: Sinistre[];
  avances: Avance[];
  absences: Absence[];
  frais: Frais[];
}

export const ROLES: Record<Role, string> = traduits({
  patron: "Responsable",
  chef: "Chef d'équipe",
  mecanicien: "Mécanicien",
  comptable: "Comptable",
  conducteur: "Conducteur",
});
export const DROITS: Record<Droit, string> = traduits({
  trajets: "Voir et gérer les trajets",
  entretien: "Pannes et entretien",
  comptabilite: "Tickets et TVA",
  equipe: "Équipe, véhicules et dépôts",
});
export const DROITS_PAR_ROLE: Record<Role, Droit[]> = {
  patron: ["trajets", "entretien", "comptabilite", "equipe"],
  chef: ["trajets"],
  mecanicien: ["entretien"],
  comptable: ["comptabilite"],
  conducteur: [],
};
/** Valeur du choix « Autre métier » : la personne écrit alors son métier, qui est gardé tel quel. */
export const AUTRE_METIER = "__autre__";
export const SECTEURS = [
  "Famille",
  "Garage ou mécanicien",
  "Entreprise ou livraison en utilitaire",
  "Transport poids lourd",
  "Livraison en scooter ou 2-roues",
  "Agence de location",
  "Artisan ou BTP",
  "Auto-école",
  "VTC ou taxi",
  "Ambulance ou VSL",
  "Association ou sécurité",
];
export const TYPES: Record<string, string> = traduits({
  voiture: "Voiture",
  utilitaire: "Utilitaire",
  poids_lourd: "Poids lourd",
  deux_roues: "Scooter ou moto",
  engin: "Engin de chantier",
});
/** En français dans la base ; traduites à l'écran. */
export const ECHEANCES_FR: Record<string, string> = {
  entretien: "Entretien",
  controle_technique: "Contrôle technique",
  assurance: "Assurance",
  revision: "Révision",
  tachygraphe: "Chronotachygraphe",
  telechargement: "Téléchargement du chronotachygraphe",
  visite: "Autre visite obligatoire",
};
export const ECHEANCES = traduits(ECHEANCES_FR);
export const PAPIERS: Record<string, string> = traduits({
  carte_grise: "Carte grise",
  assurance: "Attestation d'assurance",
  location: "Contrat de location",
  controle_technique: "Contrôle technique",
  autre: "Autre papier",
});
export const FRAIS: Record<string, string> = traduits({ peage: "Péage", parking: "Parking", lavage: "Lavage", adblue: "AdBlue", garage: "Garage ou réparation", repas: "Repas, restaurant", hotel: "Hôtel", fournitures: "Achat de matériel", autre: "Autre" });
/** Ces frais vont avec un véhicule ; les autres (repas, hôtel, achats…) non. */
export const FRAIS_VEHICULE = new Set(["peage", "parking", "lavage", "adblue", "garage"]);
export const VALIDITES: Record<string, string> = traduits({
  permis: "Permis de conduire",
  fimo: "FIMO ou FCO",
  carte_pro: "Carte pro (taxi, VTC, VSL)",
  carte_conducteur: "Carte conducteur (chronotachygraphe)",
  telechargement_carte: "Téléchargement de la carte conducteur (28 jours au plus)",
  adr: "ADR (matières dangereuses)",
  caces: "CACES",
  aptitude: "Visite médicale du travail (date seule)",
  autre: "Autre",
});
export const MATERIEL: Record<string, string> = traduits({ cle: "Clé ou double de clé", carte_carburant: "Carte carburant", badge: "Badge de télépéage", autre: "Autre" });
export const VUES: [string, string][] = traduits([["avant", "Avant"], ["arriere", "Arrière"], ["gauche", "Côté gauche"], ["droite", "Côté droit"], ["interieur", "Intérieur"]]);
/** Location : le tour complet du véhicule, comme les grands loueurs. Les gros plans de dégâts sont en plus. */
export const VUES_LOCATION: [string, string][] = traduits([
  ["avant", "Avant"], ["avant_gauche", "Avant gauche"], ["gauche", "Côté gauche"], ["arriere_gauche", "Arrière gauche"],
  ["arriere", "Arrière"], ["arriere_droit", "Arrière droit"], ["droite", "Côté droit"], ["avant_droit", "Avant droit"],
  ["interieur", "Intérieur avant"], ["interieur_arriere", "Intérieur arrière"], ["coffre", "Coffre"], ["compteur", "Compteur et carburant"],
]);
export const DETAILS_LOCATION: [string, string][] = traduits([["detail1", "Dégât 1"], ["detail2", "Dégât 2"], ["detail3", "Dégât 3"], ["detail4", "Dégât 4"]]);
export const STATUTS: Record<string, string> = traduits({ ok: "En service", revision: "En révision", panne: "En panne", hors_service: "Hors service" });
export const PANNES = ["Moteur", "Freins", "Pneus", "Éclairage", "Carrosserie", "Vitres", "Équipement", "Autre"];
export const NIVEAUX: Record<string, string> = traduits({ huile: "Huile", refroidissement: "Liquide de refroidissement", adblue: "AdBlue", lave_glace: "Lave-glace" });
export const FOURNISSEURS: Record<string, string> = traduits({ garage: "Garage", loueur: "Loueur", carte: "Carte carburant", assurance: "Assurance", autre: "Autre" });
export const EQUIPEMENTS = ["Extincteur", "Trousse de secours", "Triangle", "Gilets", "Roue de secours", "Disque de stationnement", "Hayon", "Sangles", "Chaînes à neige"];
export const CARBURANTS_PRO = ["Gazole", "SP95-E10", "SP95-E5", "SP98", "E85", "GPL", "GNR", "Électrique"];

/** Ce que chaque écran reçoit. `faire` exécute une action, recharge tout et renvoie true si elle a réussi. */
export interface PropsPro {
  t: Tableau;
  droit: (d: Droit) => boolean;
  faire: (fonction: string, args: Record<string, unknown>, succes?: string) => Promise<boolean>;
}

/* ------------------------------ Parties de l'application selon le métier ------------------------------ */

export type Module = "chantiers" | "heures" | "stock" | "devis" | "atelier" | "missions" | "tournees" | "securite";
export const MODULES: [Module, string, string][] = [
  ["chantiers", "Chantiers, tâches et courses", "Fiche du chantier, tâches à cocher, matériaux, liste de courses, photos, bons et PV."],
  ["heures", "Heures de travail", "Début et fin de journée, feuille d'heures du mois."],
  ["stock", "Stock et outils", "Ce qu'il y a au dépôt, et qui a quel outil."],
  ["devis", "Devis et factures", "Devis signés, factures, avoirs."],
  ["atelier", "Atelier et entretien", "Réparations et entretien des véhicules."],
  ["missions", "Missions et planning", "Les missions de chaque jour et la semaine de l'équipe."],
  ["tournees", "Tournées de ménage", "Passages chaque semaine chez les clients, avec la liste à cocher."],
  ["securite", "Alarme et vidéosurveillance", "Matériel posé chez les clients, mise en service signée, règles de la vidéo."],
];
// Ce que chaque métier voit d'office. Le responsable peut tout changer dans Gestion.
const PAR_METIER: Record<string, Module[]> = {
  "Famille": [],
  "Garage ou mécanicien": ["heures", "stock", "devis", "atelier", "missions"],
  "Entreprise ou livraison en utilitaire": ["heures", "devis", "atelier", "missions"],
  "Transport poids lourd": ["heures", "devis", "atelier", "missions"],
  "Livraison en scooter ou 2-roues": ["heures", "atelier", "missions"],
  "Agence de location": ["devis", "atelier", "missions"],
  "Artisan ou BTP": ["chantiers", "heures", "stock", "devis", "atelier", "missions"],
  "Auto-école": ["heures", "devis", "atelier", "missions"],
  "VTC ou taxi": ["devis", "atelier", "missions"],
  "Ambulance ou VSL": ["heures", "devis", "atelier", "missions"],
  "Association ou sécurité": ["heures", "atelier", "missions", "securite"],
};
export const parDefaut = (secteur: string, m: Module) => (PAR_METIER[secteur] ?? MODULES.map(([x]) => x)).includes(m);
/** Une partie est affichée si le responsable l'a choisie, sinon selon le métier. Une partie déjà remplie reste visible. */
export function affiche(t: Tableau, m: Module): boolean {
  const choix = t.structure.modules?.[m];
  if (choix !== undefined) return choix;
  if (parDefaut(t.structure.secteur, m)) return true;
  if (m === "chantiers") return (t.elements ?? []).some((e) => e.projet) || (t.rapports ?? []).length > 0 || (t.photos_chantier ?? []).length > 0;
  if (m === "heures") return (t.pointages ?? []).length > 0;
  if (m === "stock") return (t.elements ?? []).some((e) => e.sorte === "stock" || e.sorte === "outil") || (t.logistique?.articles ?? []).length > 0;
  if (m === "devis") return (t.ventes ?? []).length > 0;
  if (m === "missions") return (t.missions ?? []).length > 0;
  if (m === "tournees") return (t.tournees ?? []).length > 0;
  if (m === "securite") return (t.equipements ?? []).length > 0;
  if (m === "atelier") return (t.atelier ?? []).length > 0;
  return false;
}
