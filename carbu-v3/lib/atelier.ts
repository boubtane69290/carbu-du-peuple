// Fiche d'une voiture à l'atelier : champs, recherche et filtres. Tout peut rester vide.
import { lireNombre } from "@/lib/format";
import type { FicheAtelier, VoitureAtelier } from "@/lib/pro";

type Genre = "texte" | "long" | "date" | "nombre" | "montant" | "tel" | "liste" | "choix";
export interface ChampAtelier {
  cle: string;
  nom: string;
  genre: Genre;
  interne?: boolean; // jamais sur la fiche donnée au client
  choix?: string[];
}
const c = (cle: string, nom: string, genre: Genre = "texte", plus: Partial<ChampAtelier> = {}): ChampAtelier => ({ cle, nom, genre, ...plus });

export const ENERGIES_ATELIER = ["Essence", "Gazole", "Hybride", "Hybride rechargeable", "Électrique", "GPL", "E85"];
export const BOITES = ["Manuelle", "Automatique"];
export const COULEURS_AUTO = ["Blanc", "Noir", "Gris", "Bleu", "Rouge", "Vert", "Beige", "Marron", "Jaune", "Orange"];
const CARROSSERIES = ["Citadine", "Berline", "Break", "SUV", "Monospace", "Coupé", "Cabriolet", "Utilitaire"];

export const SECTIONS: { titre: string; champs: ChampAtelier[] }[] = [
  {
    titre: "La voiture",
    champs: [
      c("marque", "Marque"), c("modele", "Modèle"), c("version", "Version ou finition"), c("plaque", "Plaque"), c("vin", "Numéro de châssis (VIN)", "texte", { interne: true }),
      c("circulation", "1re mise en circulation", "date"), c("km", "Kilométrage", "nombre"), c("couleur", "Couleur", "liste", { choix: COULEURS_AUTO }),
      c("carrosserie", "Type de carrosserie", "liste", { choix: CARROSSERIES }), c("portes", "Nombre de portes", "nombre"), c("places", "Nombre de places", "nombre"),
    ],
  },
  {
    titre: "Moteur",
    champs: [
      c("energie", "Énergie", "choix", { choix: ENERGIES_ATELIER }), c("moteur", "Moteur (ex. 1.5 dCi)"), c("boite", "Boîte de vitesses", "choix", { choix: BOITES }), c("ch", "Puissance (ch)", "nombre"),
      c("cv", "Puissance fiscale (CV)", "nombre"), c("conso", "Consommation"), c("co2", "CO₂ (g/km)", "nombre"), c("critair", "Crit'Air ou norme Euro"),
    ],
  },
  {
    titre: "État et papiers",
    champs: [
      c("etat", "État général"), c("ct", "Contrôle technique fait le", "date"), c("carnet", "Carnet d'entretien"), c("proprietaires", "Nombre de propriétaires", "nombre"), c("cles", "Nombre de clés", "nombre"),
      c("pneus", "État des pneus"), c("options", "Options et équipements", "long"),
    ],
  },
  {
    titre: "Prix et vente",
    champs: [
      c("prix", "Prix (€)", "montant"), c("garantie", "Garantie"), c("achat", "Prix d'achat (€)", "montant", { interne: true }), c("acompte", "Acompte (€)", "montant", { interne: true }),
      c("emplacement", "Où est la voiture ?", "texte", { interne: true }),
    ],
  },
  {
    titre: "Réparation",
    champs: [c("panne", "Quelle panne ?", "long", { interne: true }), c("travaux", "Travaux à faire ou faits", "long", { interne: true }), c("pieces", "Pièces à commander", "long", { interne: true })],
  },
  {
    titre: "Client et livraison",
    champs: [
      c("client", "Client ou acheteur", "texte", { interne: true }), c("tel", "Téléphone", "tel", { interne: true }), c("prevu", "Prévue pour le", "date", { interne: true }),
      c("note", "Note", "long", { interne: true }),
    ],
  },
];

export interface FiltresAtelier {
  texte: string;
  statut: string;
  marque: string;
  energie: string;
  boite: string;
  couleur: string;
  moteur: string;
  prixMin: string;
  prixMax: string;
  kmMax: string;
  anneeMin: string;
  tri: "recent" | "prix" | "prix-haut" | "km" | "annee";
}
export const SANS_FILTRE: FiltresAtelier = { texte: "", statut: "", marque: "", energie: "", boite: "", couleur: "", moteur: "", prixMin: "", prixMax: "", kmMax: "", anneeMin: "", tri: "recent" };

const simple = (s = "") => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
/** « 8 500 € », « 120.000 km » -> nombre ; null si rien de lisible. */
export function valeur(s?: string): number | null {
  if (!s) return null;
  const net = s.replace(/[^\d.,\s]/g, "").trim().replace(/[\s\u00a0\u202f]/g, "").replace(/[.,](?=\d{3}(\D|$))/g, "");
  const n = lireNombre(net);
  return net && Number.isFinite(n) ? n : null;
}
const annee = (f: FicheAtelier) => Number(/\d{4}/.exec(f.circulation ?? "")?.[0]) || null;

/** Voitures qui correspondent à ce que le client demande. Une voiture sans l'information demandée n'est pas montrée. */
export function filtrer(voitures: VoitureAtelier[], x: FiltresAtelier): VoitureAtelier[] {
  const mots = simple(x.texte).split(/\s+/).filter(Boolean);
  const entre = (n: number | null, min: string, max: string) => {
    const [a, b] = [valeur(min), valeur(max)];
    return (a === null && b === null) || (n !== null && (a === null || n >= a) && (b === null || n <= b));
  };
  const egal = (a: string | undefined, b: string) => !b || simple(a) === simple(b);
  const liste = voitures.filter(({ statut, fiche: f }) => {
    const tout = simple(Object.values(f).join(" "));
    const colle = tout.replace(/[^\p{L}\p{N} ]/gu, ""); // « AB123CD » retrouve « AB-123-CD »
    const plaque = simple(f.plaque).replace(/[^\p{L}\p{N}]/gu, "");
    return (
      (x.statut ? statut === x.statut : mots.length > 0 || statut !== "livree") && (mots.every((m) => tout.includes(m) || colle.includes(m)) || (plaque !== "" && plaque.includes(simple(x.texte).replace(/[^\p{L}\p{N}]/gu, "") || "\u0000"))) && egal(f.marque, x.marque) && egal(f.energie, x.energie) && egal(f.boite, x.boite) &&
      egal(f.couleur, x.couleur) && simple(f.moteur).includes(simple(x.moteur)) && entre(valeur(f.prix), x.prixMin, x.prixMax) && entre(valeur(f.km), "", x.kmMax) && entre(annee(f), x.anneeMin, "")
    );
  });
  const cle = { prix: (f: FicheAtelier) => valeur(f.prix), "prix-haut": (f: FicheAtelier) => { const n = valeur(f.prix); return n === null ? null : -n; }, km: (f: FicheAtelier) => valeur(f.km), annee: (f: FicheAtelier) => { const n = annee(f); return n === null ? null : -n; } };
  if (x.tri === "recent") return liste;
  const g = cle[x.tri];
  return liste.sort((a, b) => (g(a.fiche) ?? Infinity) - (g(b.fiche) ?? Infinity) || 0);
}

/** Valeurs déjà écrites par le garage, pour les listes de choix. */
export function valeursDe(voitures: VoitureAtelier[], cle: string): string[] {
  const m = new Map<string, string>();
  for (const v of voitures) {
    const s = v.fiche[cle]?.trim();
    if (s && !m.has(simple(s))) m.set(simple(s), s);
  }
  return [...m.values()].sort((a, b) => a.localeCompare(b));
}
