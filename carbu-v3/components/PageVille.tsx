// Page d'une ville, toujours en français. Aucun code envoyé au téléphone : elle s'affiche vite.
import Link from "next/link";
import config from "@/data/config.json";
import { joliNom } from "@/lib/format";
import { type PrixVille, RAYON_VILLE } from "@/lib/prix-ville";
import type { Carburant } from "@/lib/types";
import { aVille, type VilleFrance, villesProches } from "@/lib/villes";

const NOMS: Record<Carburant, string> = { Gazole: "Gazole", E10: "SP95-E10", SP98: "SP98", E85: "Superéthanol E85", SP95: "SP95", GPLc: "GPL" };
const euros = (n: number) => `${n.toFixed(3).replace(".", ",")} €`;
const heure = (d: number | string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleString("fr-FR", { timeZone: "Europe/Paris", ...o });

export default function PageVille({ ville, prix, faitLe }: { ville: VilleFrance; prix: PrixVille[]; faitLe: number }) {
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <header className="bg-route px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-5 text-white">
        <Link href="/" className="inline-flex h-11 items-center text-xl font-extrabold">{config.nom}</Link>
        <h1 className="mt-1 text-3xl leading-tight font-extrabold">Prix du carburant {aVille(ville.nom)}</h1>
        <p className="mt-2">
          Les stations les moins chères dans un rayon de {RAYON_VILLE} km. Prix officiels relevés le {heure(faitLe, { day: "numeric", month: "long", year: "numeric" })} à{" "}
          {heure(faitLe, { hour: "2-digit", minute: "2-digit" })}.
        </p>
        <Link href="/particulier" className="mt-4 flex min-h-14 items-center justify-center rounded-lg bg-signal px-3 text-center text-lg font-extrabold text-asphalte">
          Voir les prix autour de moi
        </Link>
      </header>
      <main className="space-y-8 px-4 py-6">
        {prix.length === 0 && <p>Aucun prix récent dans ce rayon. Ouvrez l'application pour chercher plus loin.</p>}
        {prix.map((p) => (
          <section key={p.carburant}>
            <h2 className="text-2xl font-extrabold">{NOMS[p.carburant]} {aVille(ville.nom)}</h2>
            <p>
              {p.total === 1 ? "Une seule station" : `${p.total} stations`}, à partir de <strong className="font-semibold">{euros(p.stations[0].prix)}</strong> le litre.
              {p.moyenne !== null && ` Prix moyen : ${euros(p.moyenne)}.`}
            </p>
            <ol className="mt-2 divide-y divide-trait border-y border-trait">
              {p.stations.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">{s.enseigne ?? "Station-service"}</p>
                    <p className="wrap-anywhere">{joliNom(s.adresse)}, {s.cp} {joliNom(s.ville)}</p>
                    {s.maj && <p className="text-sm text-gris">Prix du {heure(s.maj, { day: "numeric", month: "long" })}</p>}
                  </div>
                  <p className="text-xl font-extrabold whitespace-nowrap tabular-nums">{euros(s.prix)}</p>
                </li>
              ))}
            </ol>
          </section>
        ))}
        <section>
          <h2 className="text-xl font-extrabold">Prix du carburant dans les villes proches</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5">
            {villesProches(ville, 8).map((v) => (
              <li key={v.slug}>
                <Link href={`/prix-carburant/${v.slug}`} className="inline-flex min-h-11 items-center text-route underline underline-offset-4">{v.nom}</Link>
              </li>
            ))}
            <li>
              <Link href="/prix-carburant" className="inline-flex min-h-11 items-center text-route underline underline-offset-4">Toutes les villes</Link>
            </li>
          </ul>
        </section>
        <p className="text-sm text-gris">
          Source : ministère chargé de l'Économie, prix-carburants.gouv.fr. Les prix sont déclarés par les stations ; le prix affiché à la pompe fait foi. {config.nom} est une
          application indépendante. <Link href="/mentions-legales" className="underline">Mentions légales</Link>
        </p>
      </main>
    </div>
  );
}
