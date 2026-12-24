"use client";

import Link from "next/link";
import { lazy, Suspense, useEffect, useState } from "react";
import type { Brouillon } from "@/components/Carnet";
import { nomCarburant } from "@/components/ChoixCarburant";
import Favoris from "@/components/Favoris";

import Stations from "@/components/Stations";
import Urgence from "@/components/Urgence";
import Plus from "@/components/Plus";
import { suivreEtapes, toutAfficher } from "@/lib/suivre";
import RetourPage from "@/components/RetourPage";
import config from "@/data/config.json";
import { suivre, useCompte } from "@/lib/compte";
import { enPrix, useAlerte } from "@/lib/alerte";
import { t, useLangue } from "@/lib/langue";
import { useApparence } from "@/lib/apparence";
import { usePays } from "@/lib/ou";

// Les onglets secondaires arrivent seulement quand on les ouvre : la recherche s'affiche plus vite.
const Carnet = lazy(() => import("@/components/Carnet"));
const MonAuto = lazy(() => import("@/components/MonAuto"));
const Reglages = lazy(() => import("@/components/Reglages"));

const ONGLETS = [
  { id: "stations", nom: "Stations", trace: "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M7 7h5v4H7zM15 12h2a1 1 0 0 1 1 1v4a1.5 1.5 0 0 0 3 0V9l-3-3" },
  { id: "favoris", nom: "Favoris", trace: "m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" },
  { id: "carnet", nom: "Carnet", trace: "M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 3v18M11.5 8H16M11.5 12H16" },
  { id: "auto", nom: "Mon véhicule", trace: "M3 17h18M5 17l1.5-5.5A2 2 0 0 1 8.4 10h7.2a2 2 0 0 1 1.9 1.5L19 17v3M5 17v3M8 14h.1M16 14h.1M14.5 3.5a2.5 2.5 0 0 0-3.2 3.2" },
  { id: "plus", nom: "Plus", trace: "M4 6h16M4 12h16M4 18h16" },
] as const;

type Onglet = (typeof ONGLETS)[number]["id"];

export default function App() {
  const [langue, setLangue] = useLangue();
  useApparence();
  usePays(); // tout est redessiné dans les unités du pays choisi
  const [onglet, setOnglet] = useState<Onglet>("stations");
  const alerte = useAlerte();
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Liens de l'accueil : /particulier#auto ouvre l'onglet, #trajet le mode trajet (voir Stations).
  useEffect(() => {
    if (location.hash === "#auto") setOnglet("auto");
    if (location.hash === "#compte") {
      setOnglet("plus");
      // La partie « Mon compte » se charge après l'onglet.
      setTimeout(() => document.getElementById("compte")?.scrollIntoView({ block: "start" }), 600);
    }
  }, []);

  // Pour qui a un compte : les changements y sont enregistrés tout seuls.
  const compte = useCompte();
  useEffect(() => suivre(), []);

  function aller(o: Onglet) {
    toutAfficher();
    setOnglet(o);
    window.scrollTo(0, 0);
  }

  // Depuis « Plus » : ouvre l'onglet, la bonne vue, puis la rubrique.
  function allerVers(o: Onglet, etapes: string[], vue?: string) {
    if (vue) try { sessionStorage.setItem("fx-auto-vue", vue); } catch {}
    aller(o);
    if (etapes.length) void suivreEtapes(etapes, t);
  }

  function noterPlein(b: Brouillon) {
    setBrouillon(b);
    aller("carnet");
  }

  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
      <header className="bg-brume px-4 pt-[calc(0.9rem+env(safe-area-inset-top))] pb-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl leading-tight font-extrabold tracking-tight">{config.nom}</h1>
          <div className="-my-2 flex items-center gap-4">
            <Link href="/" className="flex h-11 items-center whitespace-nowrap underline underline-offset-4">{t("Accueil")}</Link>
            <Urgence />
          </div>
        </div>
      </header>

      <main>
        <div data-garder="" className="px-3 pt-3 empty:hidden"><RetourPage tr={t} /></div>
        {compte.phase === "conflit" && onglet !== "plus" && (
          <button type="button" onClick={() => aller("plus")} className="w-full bg-signal px-4 py-3 text-start font-semibold">{t("Ce téléphone et votre compte ont des données différentes. Touchez ici pour choisir.")}</button>
        )}
        {alerte && onglet === "stations" && (
          <button type="button" onClick={() => aller("favoris")} className="w-full bg-signal px-4 py-3 text-start">
            <strong className="font-extrabold">{t("Alerte prix : {carburant} à {prix}", { carburant: nomCarburant(alerte.carburant), prix: enPrix(alerte.prix, alerte.devise) })}</strong>
            <span className="block">{alerte.nom}</span>
          </button>
        )}
        {/* La recherche reste montée : on retrouve sa liste en revenant dessus. */}
        <div hidden={onglet !== "stations"}>
          <Stations noterPlein={noterPlein} />
        </div>
        {onglet === "favoris" && <Favoris noterPlein={noterPlein} chercher={() => aller("stations")} />}
        <Suspense fallback={<p role="status" className="py-10 text-center text-lg">{t("Chargement…")}</p>}>
          {onglet === "carnet" && (
            <Carnet brouillon={brouillon} oublierBrouillon={() => setBrouillon(null)} />
          )}
          {onglet === "auto" && <MonAuto />}
          {onglet === "plus" && (
            <>
              <Plus aller={allerVers} />
              <Reglages langue={langue} setLangue={setLangue} />
            </>
          )}
        </Suspense>
      </main>

      <nav
        aria-label={t("Navigation principale")}
        className="fixed inset-x-0 bottom-0 z-10 border-t border-trait bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto flex max-w-xl">
          {ONGLETS.map((o) => (
            <li key={o.id} className="flex-1">
              <button
                type="button"
                onClick={() => aller(o.id)}
                aria-current={onglet === o.id ? "page" : undefined}
                className={`flex h-16 w-full flex-col items-center justify-center gap-1 whitespace-nowrap text-sm ${
                  onglet === o.id ? "font-semibold text-route" : "text-gris"
                }`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth={onglet === o.id ? 2.4 : 1.8} strokeLinejoin="round" strokeLinecap="round">
                  <path d={o.trace} />
                </svg>
                {t(o.nom)}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
