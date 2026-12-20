"use client";

import Link from "next/link";
import EnteteVille from "@/components/EnteteVille";
import { t as T, useLangue } from "@/lib/langue";
import { TEXTES_PAGES } from "@/lib/langue-pages";

export default function ListeVilles({ villes }: { villes: { nom: string; slug: string }[] }) {
  const [langue, setLangue] = useLangue(TEXTES_PAGES);
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <EnteteVille titre={T("Prix du carburant par ville")} langue={langue} changer={setLangue}>
        {T("Votre ville n'est pas dans la liste ? L'application marche partout en France.")}
      </EnteteVille>
      <ul className="columns-2 gap-4 px-4 py-5">
        {villes.map((v) => (
          <li key={v.slug} className="break-inside-avoid">
            <Link href={`/prix-carburant/${v.slug}`} prefetch={false} className="flex min-h-11 items-center text-route underline underline-offset-4">{v.nom}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
