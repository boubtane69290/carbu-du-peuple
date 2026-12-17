import type { Metadata } from "next";
import Link from "next/link";
import config from "@/data/config.json";
import { VILLES_FRANCE } from "@/lib/villes";

export const metadata: Metadata = {
  title: "Prix du carburant par ville en France",
  description: "Choisissez votre ville et voyez les stations les moins chères en gazole, SP95-E10, SP98, E85 et GPL, avec les prix officiels.",
  alternates: { canonical: "/prix-carburant" },
};

const TRIEES = [...VILLES_FRANCE].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

export default function Page() {
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <header className="bg-route px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-5 text-white">
        <Link href="/" className="inline-flex h-11 items-center text-xl font-extrabold">{config.nom}</Link>
        <h1 className="mt-1 text-3xl leading-tight font-extrabold">Prix du carburant par ville</h1>
        <p className="mt-2">Votre ville n'est pas dans la liste ? L'application marche partout en France.</p>
        <Link href="/particulier" className="mt-4 flex min-h-14 items-center justify-center rounded-lg bg-signal px-3 text-center text-lg font-extrabold text-asphalte">
          Voir les prix autour de moi
        </Link>
      </header>
      <ul className="columns-2 gap-4 px-4 py-5">
        {TRIEES.map((v) => (
          <li key={v.slug} className="break-inside-avoid">
            <Link href={`/prix-carburant/${v.slug}`} prefetch={false} className="flex min-h-11 items-center text-route underline underline-offset-4">{v.nom}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
