import type { Metadata } from "next";
import Rapide from "@/components/Rapide";

export const metadata: Metadata = { title: "La moins chère, tout de suite", robots: { index: false } };
export default function Page() {
  return <Rapide />;
}
