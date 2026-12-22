import type { Metadata } from "next";
import PourMetier from "@/components/PourMetier";
import config from "@/data/config.json";

export const metadata: Metadata = {
  title: `Pour les garages : rendez-vous, atelier et rappels | ${config.nom}`,
  description: "Rendez-vous, voitures prêtes par WhatsApp, rappels de contrôle technique, prêts de courtoisie signés : plus de 30 problèmes réglés pour les garages.",
};

export default function Page() {
  return <PourMetier metier="garages" />;
}
