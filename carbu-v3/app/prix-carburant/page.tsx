import type { Metadata } from "next";
import ListeVilles from "@/components/ListeVilles";
import { VILLES_FRANCE } from "@/lib/villes";

export const metadata: Metadata = {
  title: "Prix du carburant par ville en France",
  description: "Choisissez votre ville et voyez les stations les moins chères en gazole, SP95-E10, SP98, E85 et GPL, avec les prix officiels.",
  alternates: { canonical: "/prix-carburant" },
};

const TRIEES = [...VILLES_FRANCE].sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map(({ nom, slug }) => ({ nom, slug }));

export default function Page() {
  return <ListeVilles villes={TRIEES} />;
}
