"use client";

import Tiroir from "@/components/Tiroir";
import { useEffect, useState, useSyncExternalStore } from "react";
import config from "@/data/config.json";
import { t } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";

interface Invite extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
// Le navigateur ne propose l'installation qu'une fois, parfois avant que l'écran soit prêt.
let invite: Invite | null = null;
const abonnes = new Set<() => void>();
if (typeof window !== "undefined") {
  const prevenir = (i: Invite | null) => {
    invite = i;
    abonnes.forEach((f) => f());
  };
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    prevenir(e as Invite);
  });
  window.addEventListener("appinstalled", () => prevenir(null));
}
const abonner = (f: () => void) => {
  abonnes.add(f);
  return () => void abonnes.delete(f);
};

type Appareil = "installee" | "iphone" | "android" | "ordinateur";
function appareil(): Appareil {
  if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "installee";
  const ua = navigator.userAgent;
  // Un iPad récent se présente comme un Mac, mais avec un écran tactile.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  return /Android/.test(ua) ? "android" : "ordinateur";
}

const ETAPES: Record<Exclude<Appareil, "installee">, string[]> = {
  iphone: [
    "Ouvrez cette page dans Safari.",
    "Touchez le bouton Partager, un carré avec une flèche vers le haut.",
    "Descendez, puis touchez « Sur l'écran d'accueil ».",
    "Touchez « Ajouter ».",
  ],
  android: ["Ouvrez cette page dans Chrome.", "Touchez les trois points en haut à droite.", "Touchez « Ajouter à l'écran d'accueil » ou « Installer l'application ».", "Confirmez."],
  ordinateur: ["Ouvrez cette page dans Chrome ou Edge.", "Cliquez sur l'icône d'installation, à droite de l'adresse du site.", "Cliquez sur « Installer »."],
};

/** `bandeau` : version courte, que l'on peut fermer pour de bon. */
export default function Installer({ bandeau = false }: { bandeau?: boolean }) {
  const pret = useSyncExternalStore(abonner, () => invite, () => null);
  const [type, setType] = useState<Appareil | null>(null); // connu seulement sur l'appareil
  const [ferme, setFermer] = useStocke<boolean>("installer-ferme", false);
  const [deplie, setDeplie] = useState(false);
  useEffect(() => setType(appareil()), []);

  if (type === null || (bandeau && (ferme || type === "installee" || type === "ordinateur"))) return null;
  const titre = t("Mettre {app} sur l'écran d'accueil", { app: config.nom });
  if (type === "installee") return <p className="font-semibold text-gain">{t("{app} est déjà installée sur cet appareil.", { app: config.nom })}</p>;

  const contenu = (
    <>
      <p className="mt-1">{t("Elle s'ouvre comme une application, sans passer par un magasin. C'est gratuit et très léger.")}</p>
      {pret ? (
        <button
          type="button"
          onClick={async () => {
            await pret.prompt();
            await pret.userChoice.catch(() => {});
            invite = null; // une invitation ne sert qu'une fois
            abonnes.forEach((f) => f());
          }}
          className="mt-3 h-12 w-full rounded-lg bg-route font-semibold text-white"
        >
          {t("Installer")}
        </button>
      ) : bandeau && !deplie ? (
        <button type="button" onClick={() => setDeplie(true)} className="mt-3 h-12 w-full rounded-lg bg-route font-semibold text-white">
          {t("Voir comment faire")}
        </button>
      ) : (
        <ol className="mt-3 list-decimal space-y-1.5 ps-6">
          {ETAPES[type].map((e) => (
            <li key={e}>{t(e)}</li>
          ))}
        </ol>
      )}
      {bandeau && (
        <button type="button" onClick={() => setFermer(true)} className="mt-1 h-11 w-full font-semibold text-gris underline underline-offset-4">
          {t("Non merci")}
        </button>
      )}
    </>
  );
  if (!bandeau) return <Tiroir titre={titre}>{contenu}</Tiroir>;
  return (
    <section aria-label={titre} className="mt-3 rounded-xl bg-white p-4">
      <h2 className="text-lg leading-snug font-extrabold">{titre}</h2>
      {contenu}
    </section>
  );
}
