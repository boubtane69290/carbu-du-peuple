import type { Metadata } from "next";
import PourEntreprises from "@/components/PourEntreprises";
import config from "@/data/config.json";

export const metadata: Metadata = {
  title: `Pour les entreprises : gérer ses véhicules | ${config.nom}`,
  description: "Tickets scannés, TVA, bilan du mois et de l'année, entretien, amendes : la gestion des véhicules d'une entreprise, sans suivi GPS des salariés.",
};

export default function Page() {
  return <PourEntreprises />;
}
