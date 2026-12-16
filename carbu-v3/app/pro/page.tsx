import type { Metadata } from "next";
import EspacePro from "@/components/pro/EspacePro";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Espace Pro, Flottes & Locations | ${config.nom}`, robots: { index: true } };

export default function Page() {
  return <EspacePro />;
}
