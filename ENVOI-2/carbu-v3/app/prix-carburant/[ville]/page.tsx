// Une page par ville, pour être trouvé sur Google. Construite à la première visite, puis refaite au plus une fois par heure.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageVille from "@/components/PageVille";
import { prixVille } from "@/lib/prix-ville";
import { aVille, villeParSlug } from "@/lib/villes";

export const dynamic = "force-static";
export const revalidate = 3600;
export const maxDuration = 60;
export const generateStaticParams = () => [];

type Props = { params: Promise<{ ville: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = villeParSlug((await params).ville);
  if (!v) return {};
  const titre = `Prix du carburant ${aVille(v.nom)} (${v.dep}) : stations les moins chères`;
  const description = `Gazole, SP95-E10, SP98, E85 et GPL : les stations les moins chères ${aVille(v.nom)} et autour, avec les prix officiels de l'État.`;
  return { title: titre, description, alternates: { canonical: `/prix-carburant/${v.slug}` }, openGraph: { title: titre, description, locale: "fr_FR", type: "website" } };
}

export default async function Page({ params }: Props) {
  const v = villeParSlug((await params).ville);
  if (!v) notFound();
  return <PageVille ville={v} prix={await prixVille(v)} faitLe={Date.now()} />;
}
