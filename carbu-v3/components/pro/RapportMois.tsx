import { createPortal } from "react-dom";
import { tva } from "@/components/pro/Tickets";
import { Bouton } from "@/components/pro/ui";
import config from "@/data/config.json";
import { depense, moisAvant, nomMois } from "@/lib/parc";
import { argent } from "@/lib/monnaie-pro";
import { FRAIS, type Frais, type Tableau as Donnees, type Ticket } from "@/lib/pro";
import { locale, t as T } from "@/lib/langue";

const nombre = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 });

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
          {[titre, T("Pleins"), T("Quantité"), T("Montant"), T("TVA récupérable"), T("À vérifier")].map((c) => (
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
            <td className={cellule}>{argent(l.montant)}</td>
            <td className={cellule}>{argent(l.recuperable)}</td>
            <td className={cellule}>{l.verifier || ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rapport du mois : invisible à l'écran, il prend toute la page à l'impression (« Enregistrer en PDF »). */
export default function RapportMois({ structure, mois, tickets, frais, t }: { structure: string; mois: string; tickets: Ticket[]; frais: Frais[]; t: Donnees }) {
  const vehicules = totaux(tickets, "plaque");
  const total = vehicules.reduce((s, l) => s + l.montant, 0);
  const recuperable = vehicules.reduce((s, l) => s + l.recuperable, 0);
  const titre = new Date(`${mois}-15T12:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" });
  return (
    <>
      <Bouton style="clair" onClick={() => { document.body.dataset.rapport = "mois"; window.print(); }}>{T("Bilan du mois (PDF)")}</Bouton>
      <p className="text-sm text-gris">{T("Dans la fenêtre d'impression, choisissez « Enregistrer en PDF ».")}</p>
      {createPortal(
      <div className="rapport rapport-mois" aria-hidden="true">
        <p className="text-[20pt] font-extrabold">{structure}</p>
        <p className="text-[14pt]">{T("Bilan de flotte, {a}", { a: titre })}</p>
        <p className="mt-4 text-[14pt]">{recuperable > 0 || t.structure.tva !== 0 ? T("{a} dépensés, dont {b} de TVA récupérable. Tickets : {c}.", { a: argent(total), b: argent(recuperable), c: tickets.length }) : T("{a} dépensés. Tickets : {c}.", { a: argent(total), c: tickets.length })}</p>
        <p className="mt-2">{T("Avec les autres frais : {a}.{b}{c}", { a: argent(depense(t, mois)), b: (depense(t, moisAvant(mois, 1)) > 0 && ` ${nomMois(moisAvant(mois, 1))} : ${argent(depense(t, moisAvant(mois, 1)))}.`) || "", c: (depense(t, moisAvant(mois, 12)) > 0 && ` ${nomMois(moisAvant(mois, 12))} : ${argent(depense(t, moisAvant(mois, 12)))}.`) || "" })}</p>
        {t.consos.some((c) => c.alerte) && (
          <p className="mt-2">{T("Consommation anormale au {a} : {b}.", { a: new Date().toLocaleDateString(locale()), b: t.consos.filter((c) => c.alerte).map((c) => t.vehicules.find((v) => v.id === c.vehicule)?.plaque).join(", ") })}</p>
        )}
        <Tableau titre={T("Véhicule")} lignes={vehicules} />
        <Tableau titre={T("Conducteur")} lignes={totaux(tickets, "nom")} />
        {frais.length > 0 && (
          <p className="mt-6 text-[11pt]">
            <strong>{T("Autres frais : {a}", { a: argent(frais.reduce((s, f) => s + f.montant, 0)) })}</strong>
            {Object.entries(FRAIS).map(([type, nom]) => {
              const x = frais.filter((f) => f.type === type).reduce((s, f) => s + f.montant, 0);
              return x > 0 && `, ${nom.toLowerCase()} ${argent(x)}`;
            })}
          </p>
        )}
        <p className="mt-6 text-[10pt]">{t.structure.tva === 0 ? `${new Date().toLocaleDateString(locale())}, ${config.nom}` : T("Calcul indicatif avec une TVA à {n} %, à faire valider par votre comptable. Édité le {a} avec {b}.", { n: (t.structure.tva ?? 20).toLocaleString(locale()), a: new Date().toLocaleDateString(locale()), b: config.nom })}</p>
      </div>,
      document.body,
      )}
    </>
  );
}
