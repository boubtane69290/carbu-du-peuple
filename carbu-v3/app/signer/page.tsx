import type { Metadata } from "next";
import SignerDevis from "@/components/SignerDevis";
import config from "@/data/config.json";

// Page ouverte par le client depuis le lien de son devis. Jamais dans les moteurs de recherche.
export const metadata: Metadata = {
  title: `Votre devis | ${config.nom}`,
  robots: { index: false, follow: false },
};

export default function Page() {
  return <SignerDevis />;
}
