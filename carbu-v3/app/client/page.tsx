import type { Metadata } from "next";
import EspaceClient from "@/components/EspaceClient";
import config from "@/data/config.json";

// Page ouverte par le client depuis le lien de son espace. Jamais dans les moteurs de recherche.
export const metadata: Metadata = {
  title: `Votre espace client | ${config.nom}`,
  robots: { index: false, follow: false },
};

export default function Page() {
  return <EspaceClient />;
}
