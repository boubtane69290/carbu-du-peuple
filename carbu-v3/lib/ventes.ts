// Devis et factures : les mêmes calculs que la base (carbu.lignes_vente), et des lignes toutes prêtes pour chaque métier.
import type { LigneVente } from "@/lib/pro";

const cent = (n: number) => Math.round(Number((n * 100).toFixed(6))) / 100;

/** Total HT d'une ligne, remise comprise (comme carbu.lignes_vente). */
export const totalLigne = (l: LigneVente) => (l.titre ? 0 : cent(l.quantite * l.prix_ht * (1 - (l.remise ?? 0) / 100)));

/** Marge : ventes HT moins les prix d'achat notés. null si aucun prix d'achat n'est noté. */
export function marge(lignes: LigneVente[]) {
  const avecAchat = lignes.filter((l) => !l.titre && l.designation.trim() && l.achat != null && Number.isFinite(l.achat));
  if (avecAchat.length === 0) return null;
  const ht = lignes.reduce((s, l) => s + (l.designation.trim() ? totalLigne(l) : 0), 0);
  const achats = cent(avecAchat.reduce((s, l) => s + l.quantite * (l.achat ?? 0), 0));
  const m = cent(ht - achats);
  return { achats, marge: m, pct: ht ? Math.round((m / ht) * 1000) / 10 : 0 };
}

/** Prix unitaire net (après remise) plus bas que le prix d'achat : la ligne fait perdre de l'argent. */
export const aPerte = (l: LigneVente) => !l.titre && l.achat != null && l.prix_ht > 0 && l.prix_ht * (1 - (l.remise ?? 0) / 100) < l.achat;

export function totaux(lignes: LigneVente[], franchise: boolean) {
  let ht = 0;
  let tva = 0;
  const parTaux = new Map<number, { base: number; tva: number }>();
  for (const l of lignes) {
    if (!l.designation.trim() || l.titre) continue;
    const t = franchise ? 0 : l.tva;
    const total = totalLigne(l);
    const taxe = cent((total * t) / 100);
    ht += total;
    tva += taxe;
    const x = parTaux.get(t) ?? { base: 0, tva: 0 };
    parTaux.set(t, { base: cent(x.base + total), tva: cent(x.tva + taxe) });
  }
  return { ht: cent(ht), tva: cent(tva), ttc: cent(ht + tva), parTaux: [...parTaux.entries()].sort((a, b) => a[0] - b[0]) };
}

/** Un prix TTC devient un prix HT (4 décimales, comme sur un ticket). */
export const versHt = (ttc: number, tva: number) => Math.round((ttc / (1 + tva / 100)) * 10_000) / 10_000;

export const UNITES = ["u", "h", "jour", "km", "forfait", "m2", "m3", "ml", "kg", "lot"];
export const TAUX = [20, 10, 5.5, 2.1, 0];

export interface Modele {
  lignes: [string, string, number][]; // désignation, unité, TVA
  details: string[]; // champs en plus sur le document
  avertissement?: string;
  btp?: boolean; // acompte, retenue de garantie, autoliquidation, TVA réduite, dates des travaux
}
const GENERAL: Modele = { lignes: [["Prestation", "forfait", 20]], details: ["reference"] };
export const MODELES: Record<string, Modele> = {
  "Garage ou mécanicien": { lignes: [["Main-d'œuvre", "h", 20], ["Pièce", "u", 20], ["Forfait vidange", "forfait", 20], ["Contrôle et diagnostic", "forfait", 20]], details: ["vehicule", "plaque", "km"] },
  "VTC ou taxi": { lignes: [["Course", "forfait", 10], ["Attente", "h", 10], ["Supplément bagages", "u", 10]], details: ["depart", "arrivee", "distance", "heure"], avertissement: "Pour un taxi, la note du taximètre reste obligatoire. Les courses conventionnées par l'Assurance maladie passent par la télétransmission (SEFI), pas par ici." },
  "Ambulance ou VSL": { lignes: [["Transport", "forfait", 0], ["Kilomètres", "km", 0]], details: ["depart", "arrivee", "distance"], avertissement: "N'écrivez aucune information médicale ni nom de patient : l'application n'est pas un hébergeur de données de santé. La facturation à l'Assurance maladie passe par la télétransmission (SEFI), pas par ici. Vérifiez le taux de TVA avec votre comptable." },
  "Agence de location": { lignes: [["Location", "jour", 20], ["Kilomètres en plus", "km", 20], ["Carburant", "u", 20], ["Dégâts", "forfait", 20], ["Nettoyage", "forfait", 20]], details: ["vehicule", "plaque", "reference"] },
  "Transport poids lourd": { lignes: [["Transport", "forfait", 20], ["Kilomètres", "km", 20], ["Attente", "h", 20]], details: ["depart", "arrivee", "commande"] },
  "Entreprise ou livraison en utilitaire": { lignes: [["Livraison", "forfait", 20], ["Kilomètres", "km", 20], ["Manutention", "h", 20]], details: ["depart", "arrivee", "commande"] },
  "Livraison en scooter ou 2-roues": { lignes: [["Livraison", "u", 20], ["Supplément distance", "km", 20]], details: ["depart", "arrivee", "commande"] },
  "Artisan ou BTP": { lignes: [["Main-d'œuvre", "h", 20], ["Fournitures", "u", 20], ["Pose", "m2", 20], ["Dépose et évacuation", "forfait", 20], ["Déplacement", "forfait", 20], ["Location de matériel", "jour", 20]], details: ["chantier", "reference"], btp: true, avertissement: "Si une assurance professionnelle est obligatoire pour votre métier (par exemple la décennale), indiquez-la dans vos informations de facturation." },
  "Auto-école": { lignes: [["Leçon de conduite", "h", 20], ["Forfait code", "forfait", 20], ["Présentation à l'examen", "forfait", 20]], details: ["reference"] },
  "Association ou sécurité": { lignes: [["Prestation", "forfait", 20], ["Heures", "h", 20]], details: ["reference"] },
};
export const modele = (secteur: string) => MODELES[secteur] ?? GENERAL;
export const NOMS_DETAILS: Record<string, string> = {
  mode_paiement: "Mode de paiement",
  vehicule: "Véhicule",
  plaque: "Plaque",
  km: "Kilométrage",
  depart: "Départ",
  arrivee: "Arrivée",
  distance: "Distance",
  heure: "Heure",
  reference: "Référence",
  chantier: "Chantier",
  commande: "Bon de commande",
};

/** Une facture d'acompte : un pourcentage du devis, une ligne par taux de TVA pour garder la bonne TVA. */
export function lignesAcompte(devis: LigneVente[], pct: number, numero: string, nom: (taux: number) => string): LigneVente[] {
  const t = totaux(devis, false);
  return t.parTaux.filter(([, x]) => x.base).map(([taux, x]) => ({ designation: nom(taux), quantite: 1, unite: "forfait", prix_ht: cent((x.base * pct) / 100), tva: taux }));
}

/** La facture finale retire les acomptes déjà facturés, ligne par ligne. */
export function deductions(acomptes: { numero: string | null; lignes: LigneVente[] }[], nom: (numero: string) => string): LigneVente[] {
  return acomptes.flatMap((a) => a.lignes.filter((l) => !l.titre).map((l) => ({ designation: nom(a.numero ?? ""), quantite: 1, unite: "forfait", prix_ht: -totalLigne(l), tva: l.tva })));
}

/** Retenue de garantie : calculée sur le TTC, payée plus tard. */
export const retenue = (ttc: number, pct: number) => cent((ttc * pct) / 100);

/** Facture de situation : l'avancement total du devis, moins ce que les situations précédentes ont déjà facturé, taux par taux. */
export function lignesSituation(devis: LigneVente[], pct: number, precedentes: LigneVente[][], nom: (taux: number) => string, deja: (taux: number) => string): LigneVente[] {
  const avant = new Map<number, number>();
  for (const p of precedentes) for (const [taux, x] of totaux(p, false).parTaux) avant.set(taux, cent((avant.get(taux) ?? 0) + x.base));
  return totaux(devis, false).parTaux.filter(([, x]) => x.base).flatMap(([taux, x]) => {
    const l: LigneVente[] = [{ designation: nom(taux), quantite: 1, unite: "forfait", prix_ht: cent((x.base * pct) / 100), tva: taux }];
    const a = avant.get(taux) ?? 0;
    if (a) l.push({ designation: deja(taux), quantite: 1, unite: "forfait", prix_ht: -a, tva: taux });
    return l;
  });
}

/** Paquet 45 : les moyens de paiement à cocher, et le mode de paiement (quand le client paie). */
export const MOYENS_PAIEMENT = ["Virement", "Chèque", "Espèces", "Carte bancaire", "Paiement en ligne", "Prélèvement"];
export const MODES_PAIEMENT: [string, string][] = [
  ["reception", "À réception de la facture"],
  ["comptant", "Comptant, le jour de l'intervention"],
  ["fin", "À la fin des travaux"],
  ["jours", "Sous {a} jours"],
  ["acompte", "Acompte à la commande, solde à la fin des travaux"],
  ["plusieurs", "En plusieurs fois, selon l'échéancier convenu"],
];
