"use client";
// Page d'une ville. Le serveur l'écrit en français, pour les moteurs de recherche ; elle passe ensuite dans la langue de la personne.
import Link from "next/link";
import { nomCarburant } from "@/components/ChoixCarburant";
import EnteteVille from "@/components/EnteteVille";
import config from "@/data/config.json";
import { joliNom, prixLitre } from "@/lib/format";
import { locale, t as T, useLangue } from "@/lib/langue";
import { TEXTES_PAGES } from "@/lib/langue-pages";
import type { PrixVille } from "@/lib/prix-ville";
import type { Carburant } from "@/lib/types";

const NOMS: Record<Carburant, string> = { Gazole: "Gazole", E10: "SP95-E10", SP98: "SP98", E85: "Superéthanol E85", SP95: "SP95", GPLc: "GPL" };
const prixEuros = (n: number) => `${prixLitre(n)}\u00a0€`;
const moment = (d: number | string, annee = false) =>
  new Date(d).toLocaleString(locale(), { timeZone: "Europe/Paris", day: "numeric", month: "long", ...(annee && { year: "numeric" }), hour: "2-digit", minute: "2-digit" });

/** `nom` : « Lyon » ; `aNom` : « à Lyon », pour le français seulement. */
export default function PageVille({ nom, aNom, proches, rayon, prix, faitLe }: { nom: string; aNom: string; proches: { nom: string; slug: string }[]; rayon: number; prix: PrixVille[]; faitLe: number }) {
  const [langue, setLangue] = useLangue(TEXTES_PAGES);
  const fr = langue === "fr";
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <EnteteVille titre={T("Prix du carburant {a}", { a: fr ? aNom : nom })} langue={langue} changer={setLangue}>
        {T("Les stations les moins chères dans un rayon de {n} km. Prix officiels relevés le {d}.", { n: rayon, d: moment(faitLe, true) })}
      </EnteteVille>
      <main className="space-y-8 px-4 py-6">
        {prix.length === 0 && <p>{T("Aucun prix récent dans ce rayon. Ouvrez l'application pour chercher plus loin.")}</p>}
        {prix.map((p) => (
          <section key={p.carburant}>
            <h2 className="text-2xl font-extrabold">{fr ? `${NOMS[p.carburant]} ${aNom}` : `${nomCarburant(p.carburant)}, ${nom}`}</h2>
            <p>
              {p.total === 1 ? T("Une seule station, à partir de {p} le litre.", { p: prixEuros(p.stations[0].prix) }) : T("{n} stations, à partir de {p} le litre.", { n: p.total, p: prixEuros(p.stations[0].prix) })}
              {p.moyenne !== null && ` ${T("Prix moyen : {p}.", { p: prixEuros(p.moyenne) })}`}
            </p>
            <ol className="mt-2 divide-y divide-trait border-y border-trait">
              {p.stations.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">{s.enseigne ?? T("Station-service")}</p>
                    <p className="wrap-anywhere"><bdi>{joliNom(s.adresse)}, {s.cp} {joliNom(s.ville)}</bdi></p>
                    {s.maj && <p className="text-sm text-gris">{T("Prix du {d}", { d: moment(s.maj) })}</p>}
                  </div>
                  <p dir="ltr" className="text-xl font-extrabold whitespace-nowrap tabular-nums">{prixEuros(s.prix)}</p>
                </li>
              ))}
            </ol>
          </section>
        ))}
        <section>
          <h2 className="text-xl font-extrabold">{T("Prix du carburant dans les villes proches")}</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5">
            {proches.map((v) => (
              <li key={v.slug}>
                <Link href={`/prix-carburant/${v.slug}`} className="inline-flex min-h-11 items-center text-route underline underline-offset-4">{v.nom}</Link>
              </li>
            ))}
            <li>
              <Link href="/prix-carburant" className="inline-flex min-h-11 items-center text-route underline underline-offset-4">{T("Toutes les villes")}</Link>
            </li>
          </ul>
        </section>
        <p className="text-sm text-gris">
          {T("Source : ministère français de l'Économie, prix-carburants.gouv.fr. Les prix sont déclarés par les stations ; le prix affiché à la pompe fait foi. {app} est une application indépendante.", { app: config.nom })}{" "}
          <Link href="/mentions-legales" className="underline">{T("Mentions légales")}</Link>
        </p>
      </main>
    </div>
  );
}
