import { createPortal } from "react-dom";
import { tva } from "@/components/pro/Tickets";
import { Bouton } from "@/components/pro/ui";
import config from "@/data/config.json";
import { enEuros } from "@/lib/format";
import type { Ticket } from "@/lib/pro";

const nombre = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

interface Total {
  nom: string;
  pleins: number;
  litres: number;
  kwh: number;
  montant: number;
  recuperable: number;
  verifier: number;
}

/** Un total par véhicule ou par conducteur, du plus cher au moins cher. */
export function totaux(tickets: Ticket[], cle: "plaque" | "nom"): Total[] {
  const parNom = new Map<string, Total>();
  for (const x of tickets) {
    const ligne = parNom.get(x[cle]) ?? { nom: x[cle], pleins: 0, litres: 0, kwh: 0, montant: 0, recuperable: 0, verifier: 0 };
    ligne.pleins++;
    if (x.carburant === "Électrique") ligne.kwh += x.litres;
    else ligne.litres += x.litres;
    ligne.montant += x.montant;
    ligne.recuperable += tva(x).recuperable;
    if (x.a_verifier.length) ligne.verifier++;
    parNom.set(x[cle], ligne);
  }
  return [...parNom.values()].sort((a, b) => b.montant - a.montant);
}

function Tableau({ titre, lignes }: { titre: string; lignes: Total[] }) {
  const cellule = "border-b border-trait py-1.5 pe-2 text-start align-top";
  return (
    <table className="mt-6 w-full border-collapse text-[11pt]">
      <thead>
        <tr>
          {[titre, "Pleins", "Quantité", "Montant", "TVA récupérable", "À vérifier"].map((c) => (
            <th key={c} className={`${cellule} border-b-2 border-asphalte font-semibold`}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lignes.map((l) => (
          <tr key={l.nom} className="break-inside-avoid">
            <td className={`${cellule} font-semibold`}>{l.nom}</td>
            <td className={cellule}>{l.pleins}</td>
            <td className={cellule}>{[l.litres > 0 && `${nombre(l.litres)} L`, l.kwh > 0 && `${nombre(l.kwh)} kWh`].filter(Boolean).join(", ")}</td>
            <td className={cellule}>{enEuros(l.montant)}</td>
            <td className={cellule}>{enEuros(l.recuperable)}</td>
            <td className={cellule}>{l.verifier || ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rapport du mois : invisible à l'écran, il prend toute la page à l'impression (« Enregistrer en PDF »). */
export default function RapportMois({ structure, mois, tickets }: { structure: string; mois: string; tickets: Ticket[] }) {
  const vehicules = totaux(tickets, "plaque");
  const total = vehicules.reduce((s, l) => s + l.montant, 0);
  const recuperable = vehicules.reduce((s, l) => s + l.recuperable, 0);
  const titre = new Date(`${mois}-15T12:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return (
    <>
      <Bouton style="clair" onClick={() => window.print()}>Rapport du mois (PDF)</Bouton>
      <p className="text-sm text-gris">Dans la fenêtre d'impression, choisissez « Enregistrer en PDF ».</p>
      {createPortal(
      <div className="rapport" aria-hidden="true">
        <p className="text-[20pt] font-extrabold">{structure}</p>
        <p className="text-[14pt]">Carburant, {titre}</p>
        <p className="mt-4 text-[14pt]">
          <strong>{enEuros(total)}</strong> dépensés, dont <strong>{enEuros(recuperable)}</strong> de TVA récupérable, en {tickets.length} {tickets.length > 1 ? "tickets" : "ticket"}
        </p>
        <Tableau titre="Véhicule" lignes={vehicules} />
        <Tableau titre="Conducteur" lignes={totaux(tickets, "nom")} />
        <p className="mt-6 text-[10pt]">
          Calcul indicatif avec une TVA à 20 %, à faire valider par votre comptable. Édité le {new Date().toLocaleDateString("fr-FR")} avec {config.nom}.
        </p>
      </div>,
      document.body,
      )}
    </>
  );
}
