import type { Metadata } from "next";
import PourMetier from "@/components/PourMetier";
import config from "@/data/config.json";

export const metadata: Metadata = {
  title: `Pour les artisans et le bâtiment : devis signés, factures et camionnettes | ${config.nom}`,
  description: "Devis signés sur le téléphone, factures d'acompte, retenue de garantie, autoliquidation, TVA réduite, mes prix, logo, et les camionnettes de l'équipe : 28 problèmes réglés.",
};

export default function Page() {
  return <PourMetier metier="batiment" />;
}
