// Estimation des économies d'une entreprise. Chaque hypothèse est affichée à l'écran : changez-la ici, le texte suit.
export const HYPOTHESES = {
  partPompe: 0.06, // économie en choisissant une station moins chère à moins de 3 km, hors autoroute
  ticketsPerdusParAn: 6, // 1 tous les 2 mois et par véhicule
  tvaParTicket: 10, // TVA à 20 % contenue dans un ticket de 60 €
  amendesParTranche: 150, // par an et par tranche de 5 véhicules
  tranche: 5,
} as const;

export const VEHICULES = { min: 1, max: 50, defaut: 5 };
export const BUDGET = { min: 100, max: 1000, pas: 50, defaut: 350 };

export interface EconomiesPro {
  pompe: number;
  tva: number;
  amendes: number;
  total: number;
}

/** Montants en euros par an. Une tranche de 5 véhicules incomplète ne compte pas. */
export function economiesPro(vehicules: number, budgetMensuel: number): EconomiesPro {
  const h = HYPOTHESES;
  const pompe = Math.round(vehicules * budgetMensuel * 12 * h.partPompe);
  const tva = vehicules * h.ticketsPerdusParAn * h.tvaParTicket;
  const amendes = Math.floor(vehicules / h.tranche) * h.amendesParTranche;
  return { pompe, tva, amendes, total: pompe + tva + amendes };
}
