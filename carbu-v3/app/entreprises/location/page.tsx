import type { Metadata } from "next";
import PourMetier from "@/components/PourMetier";
import config from "@/data/config.json";

export const metadata: Metadata = {
  title: `Pour les loueurs : contrat signé, caution et frais au retour | ${config.nom}`,
  description: "Contrat signé sur le téléphone, caution, photos, kilomètres et retard calculés, amendes désignées : plus de 30 problèmes réglés pour les loueurs.",
};

export default function Page() {
  return <PourMetier metier="location" />;
}
