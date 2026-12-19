import Link from "next/link";
import type { ReactNode } from "react";
import ProSavingsCalculator from "@/components/pro/ProSavingsCalculator";
import config from "@/data/config.json";
import { t as T } from "@/lib/langue";

const PREVU = [
  ["Savoir qui conduit", "Chaque prise et chaque retour de véhicule sont datés. En cas d'amende, vous retrouvez le conducteur par date et heure."],
  ["Gérer l'équipe", "Plusieurs dépôts, et des droits à cocher pour le comptable, le mécanicien ou le chef d'équipe."],
  ["Suivre les véhicules", "Pannes signalées par les salariés, rappels d'entretien en kilomètres ou en date."],
  ["Ne rien oublier", "Contrôle technique, assurance, tachygraphe, permis, FIMO : une alerte 30 jours puis 7 jours avant."],
  ["Éviter les litiges", "Photos au départ et au retour, journal horodaté à donner au client, papiers du véhicule toujours sous la main."],
  ["Connaître le coût de chaque chantier", "Carburant, péages et parkings par client, et une alerte si un véhicule consomme trop."],
  ["Repérer les vols de carburant", "Le relevé de la carte carburant est comparé aux tickets : pleins sans ticket et litres qui ne correspondent pas."],
  ["Préparer la comptabilité", "Tickets, TVA récupérable et export vers Excel."],
  ["Suivre les garages et les sinistres", "Demande de devis déjà écrite, coût des réparations, franchises et avances de frais."],
];

/** Affiché tant que la base de données n'est pas reliée. */
export default function Presentation({ langue }: { langue?: ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <header className="bg-asphalte px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-5 text-white">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">{T("Changer de mode")}</Link>
          {langue}
        </div>
        <h1 className="text-3xl leading-tight font-extrabold">{T("Espace Pro, Flottes & Locations")}</h1>
      </header>
      <main className="px-4 pt-5 pb-12">
        <p className="text-lg">
          <strong className="font-semibold">{T("Les comptes Pro ne sont pas encore ouverts.")}</strong>{" "}{T("En attendant, la recherche de stations fonctionne aussi pour vos véhicules.")}</p>
        <Link href="/particulier" className="mt-4 flex h-14 items-center justify-center rounded-lg bg-signal text-lg font-extrabold">{T("Trouver une station")}</Link>
        <div className="mt-8">
          <ProSavingsCalculator
            essayer={`mailto:${config.email}?subject=${encodeURIComponent(T("{a} : tester l'Espace Pro", { a: config.nom }))}&body=${encodeURIComponent(T("Bonjour, je veux tester l'Espace Pro.\n\nEntreprise :\nNombre de véhicules :\nTéléphone :\n"))}`}
            note={T("Les comptes ouvrent bientôt. Écrivez-nous : vous serez prévenu en premier.")}
          />
        </div>
        <h2 className="mt-8 text-xl font-extrabold">{T("Ce que vous pourrez faire")}</h2>
        <dl className="mt-2 divide-y divide-trait">
          {PREVU.map(([titre, texte]) => (
            <div key={titre} className="py-3">
              <dt className="text-lg font-semibold">{T(titre)}</dt>
              <dd>{T(texte)}</dd>
            </div>
          ))}
        </dl>
        <h2 className="mt-5 text-xl font-extrabold">{T("Respect des salariés")}</h2>
        <p className="mt-1">{T("La position sera lue seulement quand un conducteur prend ou dépose un véhicule. Jamais pendant une pause ni sur le trajet du domicile.")}</p>
      </main>
    </div>
  );
}
