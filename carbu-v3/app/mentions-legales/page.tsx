import type { Metadata } from "next";
import Mentions from "@/components/Mentions";
import PageTexte from "@/components/PageTexte";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Mentions légales | ${config.nom}` };

export default function Page() {
  return (
    <PageTexte titre="Mentions légales et contact">
      <Mentions />
    </PageTexte>
  );
}
