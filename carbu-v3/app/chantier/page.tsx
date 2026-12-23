import type { Metadata } from "next";
import ChantierPublic from "@/components/ChantierPublic";
import config from "@/data/config.json";

// Page ouverte par un sous-traitant depuis le lien du chantier. Jamais dans les moteurs de recherche.
export const metadata: Metadata = {
  title: `Chantier | ${config.nom}`,
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ChantierPublic />;
}
