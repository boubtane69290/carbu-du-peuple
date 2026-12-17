import Link from "next/link";
import ProSavingsCalculator from "@/components/pro/ProSavingsCalculator";
import config from "@/data/config.json";

const PREVU = [
  ["Savoir qui conduit", "Chaque prise et chaque retour de véhicule sont datés. En cas d'amende, vous retrouvez le conducteur par date et heure."],
  ["Gérer l'équipe", "Plusieurs dépôts, et des droits à cocher pour le comptable, le mécanicien ou le chef d'équipe."],
  ["Suivre les véhicules", "Pannes signalées par les salariés, rappels d'entretien en kilomètres ou en date."],
  ["Préparer la comptabilité", "Tickets, TVA récupérable et export vers Excel."],
];

/** Affiché tant que la base de données n'est pas reliée. */
export default function Presentation() {
  return (
    <div className="mx-auto min-h-dvh max-w-xl bg-white">
      <header className="bg-asphalte px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-5 text-white">
        <Link href="/" className="inline-flex h-11 items-center underline underline-offset-4">Changer de mode</Link>
        <h1 className="text-3xl leading-tight font-extrabold">Espace Pro, Flottes & Locations</h1>
      </header>
      <main className="px-4 pt-5 pb-12">
        <p className="text-lg">
          <strong className="font-semibold">Les comptes Pro ne sont pas encore ouverts.</strong> En attendant, la recherche
          de stations fonctionne aussi pour vos véhicules.
        </p>
        <Link href="/particulier" className="mt-4 flex h-14 items-center justify-center rounded-lg bg-signal text-lg font-extrabold">
          Trouver une station
        </Link>
        <div className="mt-8">
          <ProSavingsCalculator
            essayer={`mailto:${config.email}?subject=${encodeURIComponent(`${config.nom} : tester l'Espace Pro`)}&body=${encodeURIComponent("Bonjour, je veux tester l'Espace Pro.\n\nEntreprise :\nNombre de véhicules :\nTéléphone :\n")}`}
            note="Les comptes ouvrent bientôt. Écrivez-nous : vous serez prévenu en premier."
          />
        </div>
        <h2 className="mt-8 text-xl font-extrabold">Ce que vous pourrez faire</h2>
        <dl className="mt-2 divide-y divide-trait">
          {PREVU.map(([titre, texte]) => (
            <div key={titre} className="py-3">
              <dt className="text-lg font-semibold">{titre}</dt>
              <dd>{texte}</dd>
            </div>
          ))}
        </dl>
        <h2 className="mt-5 text-xl font-extrabold">Respect des salariés</h2>
        <p className="mt-1">
          La position sera lue seulement quand un conducteur prend ou dépose un véhicule. Jamais pendant une pause ni sur le
          trajet du domicile.
        </p>
      </main>
    </div>
  );
}
