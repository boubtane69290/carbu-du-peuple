// lib/fec.ts
// Le journal des ventes au format FEC (fichier des écritures comptables, article A47 A-1 du livre des procédures fiscales).
// Seulement les ventes : le comptable y ajoute ses autres journaux. Comptes du plan comptable général :
// 411 clients, 706 prestations de services, 707 ventes de marchandises, 44571 TVA collectée.
import type { Vente } from "@/lib/pro";
import { totaux } from "@/lib/ventes";

const COLONNES = ["JournalCode", "JournalLib", "EcritureNum", "EcritureDate", "CompteNum", "CompteLib", "CompAuxNum", "CompAuxLib", "PieceRef", "PieceDate", "EcritureLib", "Debit", "Credit", "EcritureLet", "DateLet", "ValidDate", "Montantdevise", "Idevise"];

const date = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
const montant = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace(".", ",");
// Ni tabulation ni retour à la ligne dans un champ : le fichier serait illisible.
const propre = (s: string) => s.replace(/[\t\r\n|]+/g, " ").trim().slice(0, 200);
/** Un code client stable, fait de lettres et de chiffres : le même nom donne toujours le même code. */
export const codeClient = (nom: string) => {
  const base = nom.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "CLIENT";
  let h = 0;
  for (const c of nom) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `C${base}${(h % 1000).toString().padStart(3, "0")}`;
};

/** Paquet 51 : les dépenses enregistrées (carburant, péage, repas, matériel…), pour le journal des achats. */
export interface Achat { id: string; le: string; montant: number; tva: number; type: string; libelle: string; numero: string | null }
// Comptes du plan comptable général pour chaque sorte de dépense.
const COMPTES: Record<string, [string, string]> = {
  carburant: ["606220", "Carburants"], peage: ["625100", "Voyages et déplacements"], parking: ["625100", "Voyages et déplacements"],
  lavage: ["615500", "Entretien et réparations des véhicules"], garage: ["615500", "Entretien et réparations des véhicules"], adblue: ["606220", "Carburants"],
  repas: ["625700", "Réceptions"], hotel: ["625600", "Missions"], fournitures: ["606300", "Fournitures d'entretien et petit équipement"],
};

export function versFec(ventes: Vente[], an: number, achats: Achat[] = []): string {
  const docs = ventes
    .filter((v) => v.type !== "devis" && v.statut !== "brouillon" && v.emis && new Date(v.emis).getFullYear() === an)
    .sort((a, b) => (a.emis ?? "").localeCompare(b.emis ?? "") || (a.numero ?? "").localeCompare(b.numero ?? ""));
  const lignes: string[][] = [];
  docs.forEach((v, i) => {
    const num = String(i + 1);
    const jour = date(v.emis!);
    const nom = propre(v.client.nom || "Client");
    const lib = propre(`${v.type === "avoir" ? "Avoir" : "Facture"} ${v.numero ?? ""} ${nom}`);
    const avoir = v.ttc < 0 || v.type === "avoir";
    // Une facture : le client doit (débit), la vente et la TVA sont gagnées (crédit). Un avoir fait l'inverse.
    const sens = (x: number, debit: boolean) => {
      const a = Math.abs(x);
      return (debit !== avoir) ? [montant(a), montant(0)] : [montant(0), montant(a)];
    };
    const ligne = (compte: string, libCompte: string, aux: string, auxLib: string, x: number, debit: boolean) =>
      lignes.push(["VE", "Ventes", num, jour, compte, libCompte, aux, auxLib, propre(v.numero ?? ""), jour, lib, ...sens(x, debit), "", "", jour, "", ""]);
    ligne("411000", "Clients", codeClient(v.client.nom || "Client"), nom, v.ttc, true);
    const compte = v.categorie === "LB" ? ["707000", "Ventes de marchandises"] : ["706000", "Prestations de services"];
    for (const [taux, x] of totaux(v.lignes, v.vendeur?.franchise === "oui" || v.conditions?.autoliquidation === "oui").parTaux) {
      if (x.base) ligne(compte[0], compte[1], "", "", x.base, false);
      if (x.tva) ligne("445710", `TVA collectée ${String(taux).replace(".", ",")} %`, "", "", x.tva, false);
    }
  });
  // Journal des achats : la charge et la TVA déductible au débit, le fournisseur au crédit.
  achats.filter((x) => new Date(x.le).getFullYear() === an && Math.abs(x.montant) > 0).sort((a, c) => a.le.localeCompare(c.le)).forEach((x, i) => {
    const num = String(i + 1), jour = date(x.le);
    const [compte, libCompte] = COMPTES[x.type] ?? ["628800", "Autres charges externes"];
    const lib = propre(x.libelle || libCompte);
    const ht = Math.round((x.montant - x.tva) * 100) / 100;
    const l = (c: string, cl: string, aux: string, auxLib: string, debit: number, credit: number) =>
      lignes.push(["AC", "Achats", num, jour, c, cl, aux, auxLib, propre(x.numero ?? x.id.slice(0, 8)), jour, lib, montant(debit), montant(credit), "", "", jour, "", ""]);
    l(compte, libCompte, "", "", ht, 0);
    if (x.tva) l("445660", "TVA déductible", "", "", x.tva, 0);
    l("401000", "Fournisseurs", "FDIVERS", "Fournisseurs divers", 0, x.montant);
  });
  return [COLONNES, ...lignes].map((l) => l.join("\t")).join("\r\n") + "\r\n";
}

/** Nom imposé : SIREN, « FEC », date de clôture de l'exercice. */
export const nomFec = (siren: string, an: number) => `${siren.replace(/\D/g, "") || "000000000"}FEC${an}1231.txt`;
