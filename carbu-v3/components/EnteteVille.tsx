import Link from "next/link";
import type { ReactNode } from "react";
import ChoixLangue from "@/components/ChoixLangue";
import config from "@/data/config.json";
import { type Langue, t as T } from "@/lib/langue";

export default function EnteteVille({ titre, langue, changer, children }: { titre: string; langue: Langue; changer: (l: Langue) => void; children: ReactNode }) {
  return (
    <header className="bg-brume px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-5">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="inline-flex h-11 items-center text-xl font-extrabold">{config.nom}</Link>
        <ChoixLangue valeur={langue} changer={changer} style="border border-gris/40 bg-white" />
      </div>
      <h1 className="mt-1 text-3xl leading-tight font-extrabold wrap-break-word">{titre}</h1>
      <p className="mt-2">{children}</p>
      <Link href="/particulier" className="mt-4 flex min-h-14 items-center justify-center rounded-lg bg-signal px-3 text-center text-lg font-extrabold text-asphalte">
        {T("Voir les prix autour de moi")}
      </Link>
    </header>
  );
}
