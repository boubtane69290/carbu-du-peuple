import Link from "next/link";
import type { ReactNode } from "react";

export default function PageTexte({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <header className="bg-route px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-4 text-white">
        <Link href="/particulier" className="inline-flex h-11 items-center underline underline-offset-4">Retour à l'application</Link>
        <h1 className="text-2xl font-extrabold">{titre}</h1>
      </header>
      <div className="space-y-4 px-4 pt-5 pb-12 leading-relaxed [&_a]:text-route [&_a]:underline [&_h2]:pt-2 [&_h2]:text-lg [&_h2]:font-extrabold">
        {children}
      </div>
    </div>
  );
}
