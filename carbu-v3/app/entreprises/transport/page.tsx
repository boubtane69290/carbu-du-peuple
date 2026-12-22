import type { Metadata } from "next";
import PourMetier from "@/components/PourMetier";
import config from "@/data/config.json";

export const metadata: Metadata = {
  title: `Pour les transporteurs : chronotachygraphe, missions et carburant | ${config.nom}`,
  description: "Rappels du chronotachygraphe et des cartes conducteur, missions du jour, contrôle avant départ, pleins anormaux : plus de 30 problèmes réglés pour le transport.",
};

export default function Page() {
  return <PourMetier metier="transport" />;
}
