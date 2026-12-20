"use client";
// Budget, comparaison des mois, TVA par carburant et avances : tout est calculé sur l'appareil.
import { useState } from "react";
import { Bloc, Bouton, carte, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { budget, depense, moisAvant, nomMois } from "@/lib/parc";
import { argent, avecSigne, lireArgent } from "@/lib/monnaie-pro";
import type { PropsPro, Ticket } from "@/lib/pro";
import { t as T } from "@/lib/langue";

function Ecart({ nom, avant, maintenant }: { nom: string; avant: number; maintenant: number }) {
  if (avant === 0) return <p className="text-gris">{T("{a} : rien de noté.", { a: nom })}</p>;
  const p = Math.round((maintenant / avant - 1) * 100);
  return (
    <p>
      {nom} : {argent(avant)}{" "}<strong className={`font-semibold whitespace-nowrap ${p > 0 ? "text-perte" : "text-gain"}`}>({p > 0 ? "+" : ""}{p} %)</strong>
    </p>
  );
}

export function Comparaison({ t, mois }: PropsPro & { mois: string }) {
  const b = t.structure.budget ? budget(t, t.structure.budget) : null;
  const total = depense(t, mois);
  return (
    <Bloc titre={T("Dépenses et budget")} range>
      <div className={carte}>
        <p className="text-lg first-letter:uppercase">{nomMois(mois)} : <strong className="font-extrabold">{argent(total)}</strong></p>
        <Ecart nom={T("Le mois d'avant")} avant={depense(t, moisAvant(mois, 1))} maintenant={total} />
        <Ecart nom={T("Le même mois, un an avant")} avant={depense(t, moisAvant(mois, 12))} maintenant={total} />
      </div>
      {b ? (
        <div className={carte}>
          <h3 className="font-semibold">{T("Budget {a} : {b}", { a: new Date().getFullYear(), b: argent(t.structure.budget!) })}</h3>
          <div className="h-4 overflow-hidden rounded-full bg-brume" role="img" aria-label={T("{a} % du budget", { a: Math.round((b.fait / t.structure.budget!) * 100) })}>
            <div className={`h-full ${b.fait > b.attendu ? "bg-perte" : "bg-gain"}`} style={{ width: `${Math.min(100, (b.fait / t.structure.budget!) * 100)}%` }} />
          </div>
          <p>{T("{a} dépensés. À cette date, {b} étaient prévus.", { a: argent(b.fait), b: argent(b.attendu) })}</p>
          {b.prevu !== null && <p className={`font-semibold ${b.prevu > t.structure.budget! ? "text-perte" : "text-gain"}`}>{T("À ce rythme : {a} à la fin de l'année.", { a: argent(b.prevu) })}</p>}
        </div>
      ) : (
        <p className="text-sm text-gris">{T("Pour suivre un budget annuel, indiquez-le dans Gestion, « Réglages de l'entreprise ».")}</p>
      )}
    </Bloc>
  );
}

/** TVA de chaque carburant pour le mois affiché. */
export function TvaParCarburant({ tickets, tva }: { tickets: Ticket[]; tva: (t: Ticket) => { totale: number; recuperable: number } }) {
  const m = new Map<string, { ttc: number; tva: number; rec: number }>();
  for (const t of tickets) {
    const l = m.get(t.carburant) ?? { ttc: 0, tva: 0, rec: 0 };
    const x = tva(t);
    m.set(t.carburant, { ttc: l.ttc + t.montant, tva: l.tva + x.totale, rec: l.rec + x.recuperable });
  }
  if (m.size === 0) return null;
  const c = "border-b border-trait py-1.5 pe-2 text-start";
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">{T("TVA par carburant")}</summary>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={T("TVA")}>
      <table className="w-full text-[0.95rem]">
        <thead><tr>{["", T("TTC"), T("TVA"), T("Récupérable")].map((x) => <th key={x} className={`${c} font-semibold`}>{x}</th>)}</tr></thead>
        <tbody>
          {[...m].map(([nom, l]) => (
            <tr key={nom}><td className={c}>{nom}</td><td className={c}>{argent(l.ttc)}</td><td className={c}>{argent(l.tva)}</td><td className={c}>{argent(l.rec)}</td></tr>
          ))}
        </tbody>
      </table>
      </div>
    </details>
  );
}

/** Avances données aux conducteurs : ce qu'il reste à justifier. */
export function Avances({ t, faire, droit }: PropsPro) {
  const [ouvert, setOuvert] = useState(false);
  const [membre, setMembre] = useState("");
  const [montant, setMontant] = useState("");
  const [sens, setSens] = useState("donne");
  const [detail, setDetail] = useState("");
  const compta = droit("comptabilite");
  const soldes = [...t.avances.reduce((m, a) => m.set(a.nom, (m.get(a.nom) ?? 0) + a.montant), new Map<string, number>())];
  if (!compta && soldes.length === 0) return null;
  return (
    <Bloc titre={compta ? T("Avances de frais") : T("Vos avances de frais")} range>
      {soldes.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {soldes.map(([nom, s]) => (
            <li key={nom} className="flex justify-between gap-3 px-4 py-3">
              <span>{nom}</span>
              <strong className="font-extrabold whitespace-nowrap">{Math.abs(s) < 0.005 ? T("Soldé") : argent(s)}</strong>
            </li>
          ))}
        </ul>
      )}
      {compta && (ouvert ? (
        <div className={carte}>
          <Formulaire
            bouton={T("Enregistrer l'avance")}
            annuler={() => setOuvert(false)}
            envoyer={async () => {
              const m = lireArgent(montant);
              if (!membre) return T("Choisissez la personne.");
              if (!(m > 0)) return T("Indiquez le montant.");
              if (await faire("avance", { p_membre: membre, p_montant: sens === "donne" ? m : -m, p_le: null, p_detail: detail }, T("Avance enregistrée."))) {
                setOuvert(false);
                setMontant("");
                setDetail("");
              }
            }}
          >
            <Choix nom={T("Personne")} valeur={membre} changer={setMembre} vide={T("Choisir")} options={t.membres.length ? t.membres.map((m) => [m.id, m.nom]) : [[t.moi.id, t.moi.nom]]} />
            <Choix nom={T("Opération")} valeur={sens} changer={setSens} options={[["donne", T("Avance donnée")], ["rendu", T("Justifiée ou remboursée")]]} />
            <Texte nom={avecSigne(T("Montant (€)"))} inputMode="decimal" valeur={montant} changer={setMontant} />
            <Texte nom={T("Précision de l'avance")} placeholder={T("Facultatif")} maxLength={120} valeur={detail} changer={setDetail} />
          </Formulaire>
        </div>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Ajouter une avance")}</Bouton>
      ))}
    </Bloc>
  );
}
