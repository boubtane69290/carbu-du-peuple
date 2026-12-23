import type { Metadata } from "next";
import PageTexte from "@/components/PageTexte";
import Suppression from "@/components/Suppression";
import config from "@/data/config.json";

export const metadata: Metadata = {
  title: `Supprimer mon compte et mes données | ${config.nom}`,
  description: "Comment supprimer votre compte FULLX et toutes vos données, depuis l'application ou par email.",
};

export default function Page() {
  return (
    <PageTexte titre="Supprimer mon compte et mes données">
      <Suppression />
    </PageTexte>
  );
}
