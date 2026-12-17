import type { Metadata } from "next";
import App from "@/components/App";
import config from "@/data/config.json";

export const metadata: Metadata = { title: `Stations les moins chères | ${config.nom}` };

export default function Page() {
  return <App />;
}
