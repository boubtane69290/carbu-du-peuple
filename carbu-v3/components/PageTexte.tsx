"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import ChoixLangue from "@/components/ChoixLangue";
import { t as T, useLangue } from "@/lib/langue";
import { TEXTES_PAGES } from "@/lib/langue-pages";

/**
 * Page de texte. Sans `essentiel`, le contenu est traduit. Avec `essentiel`, `children` est le texte complet en français :
 * les autres langues voient d'abord l'essentiel, et peuvent ouvrir le texte complet.
 */
export default function PageTexte({ titre, essentiel, children }: { titre: string; essentiel?: ReactNode; children: ReactNode }) {
  const [langue, setLangue] = useLangue(TEXTES_PAGES);
  const [complet, setComplet] = useState(false);
  const autre = langue !== "fr";
  const resume = autre && essentiel && !complet;
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <header className="bg-brume px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-4">
        <div className="flex items-center justify-between gap-3">
          <Link href="/particulier" className="inline-flex min-h-11 items-center underline underline-offset-4">{T("Retour à l'application")}</Link>
          <ChoixLangue valeur={langue} changer={setLangue} style="border border-gris/40 bg-white" />
        </div>
        <h1 className="mt-1 text-2xl font-extrabold wrap-break-word hyphens-auto">{T(titre)}</h1>
      </header>
      {/* Le contenu vient du serveur : sans cette clé, React ne le redessine pas quand la langue change. */}
      <div key={langue} className="space-y-4 px-4 pt-5 pb-12 leading-relaxed [&_a]:text-route [&_a]:underline [&_h2]:pt-2 [&_h2]:text-lg [&_h2]:font-extrabold">
        {autre && <p className="rounded-lg bg-brume p-3">{resume && `${T("Voici l'essentiel. Le texte complet est en français.")} `}{T("En cas de différence, la version française fait foi.")}</p>}
        {resume ? essentiel : autre && essentiel ? <div lang="fr" dir="ltr" className="space-y-4">{children}</div> : children}
        {autre && essentiel && (
          <button type="button" onClick={() => { setComplet(!complet); scrollTo(0, 0); }} className="min-h-12 w-full rounded-lg border-2 border-route px-3 py-2 font-semibold text-route">
            {complet ? T("Revenir à l'essentiel") : T("Lire le texte complet en français")}
          </button>
        )}
      </div>
    </div>
  );
}
