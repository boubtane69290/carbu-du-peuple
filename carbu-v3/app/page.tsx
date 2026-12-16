import Link from "next/link";
import config from "@/data/config.json";

const lien =
  "block rounded-xl px-5 py-6 text-left focus-visible:outline-offset-4";

export default function Accueil() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col bg-route px-4 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-white">
      <h1 className="text-5xl leading-[1.02] font-extrabold tracking-tight">{config.nom}</h1>
      <p className="mt-3 text-xl">{config.slogan}</p>

      <nav aria-label="Choisir un mode" className="mt-auto space-y-3 pt-10">
        <Link href="/particulier" className={`${lien} bg-signal text-asphalte active:brightness-95`}>
          <span className="block text-2xl leading-tight font-extrabold">Particulier & Famille</span>
          <span className="mt-1.5 block text-lg leading-snug">Trouver la station la moins chère, tout de suite et sans compte.</span>
        </Link>
        <Link href="/pro" className={`${lien} border-2 border-white/70 active:bg-route-fonce`}>
          <span className="block text-2xl leading-tight font-extrabold">Espace Pro, Flottes & Locations</span>
          <span className="mt-1.5 block text-lg leading-snug">Véhicules, conducteurs et carburant de votre entreprise.</span>
        </Link>
      </nav>

      <p className="mt-6 text-[0.95rem]">
        Gratuit, avec les prix officiels de l'État. Application indépendante.{" "}
        <Link href="/confidentialite" className="underline underline-offset-4">Confidentialité</Link>
      </p>
    </main>
  );
}
