"use client";

import { useEffect, useState } from "react";
import { Bloc, carte, nomVehicule } from "@/components/pro/ui";
import { argent } from "@/lib/monnaie-pro";
import { base, type PropsPro } from "@/lib/pro";
import { CoutParMois, ReglageReleve } from "@/components/pro/Vehicules13";
import { locale, t as T } from "@/lib/langue";

interface Ligne {
  vehicule: string;
  jours: number;
  arret: number | null; // heures, entre un retour et la prise suivante
  carburant: number;
  frais: number;
  entretien: number;
}
const duree = (h: number) => (h < 48 ? `${h.toLocaleString(locale())} h` : T("{a} jours", { a: (h / 24).toLocaleString(locale(), { maximumFractionDigits: 1 }) }));

/** Coût et utilisation sur 90 jours, par véhicule et par dépôt. Chargé seulement à l'ouverture. */
export default function Usage(p: PropsPro) {
  const { t } = p;
  const [lignes, setLignes] = useState<Ligne[] | null>(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    base<Ligne[]>("usage", { p_structure: t.structure.id }).then(setLignes, (e) => setErreur((e as Error).message));
  }, [t.structure.id]);
  if (erreur) return <p role="alert" className="text-perte">{erreur}</p>;
  if (!lignes) return <p role="status">{T("Un instant…")}</p>;
  const total = (l: Ligne) => l.carburant + l.frais + l.entretien;
  const parId = new Map(t.vehicules.map((v) => [v.id, v]));
  const depots = [...t.depots.map((d) => ({ id: d.id as string | null, nom: d.nom })), { id: null, nom: T("Sans dépôt") }]
    .map((d) => {
      const siens = lignes.filter((l) => (parId.get(l.vehicule)?.depot ?? null) === d.id);
      return { nom: d.nom, n: siens.length, cout: siens.reduce((s, l) => s + total(l), 0) };
    })
    .filter((d) => d.n > 0);
  return (
    <div className="space-y-2.5">
      <ReglageReleve {...p} />
      <CoutParMois {...p} />
      <Bloc titre={T("Utilisation sur 90 jours")}>
        <ul className="space-y-3">
          {[...lignes].sort((a, b) => total(b) - total(a)).map((l) => {
            const v = parId.get(l.vehicule);
            if (!v) return null;
            return (
              <li key={l.vehicule} className={carte}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 text-lg font-semibold">{nomVehicule(v)}</h3>
                  <p className="text-lg font-extrabold whitespace-nowrap">{argent(total(l))}</p>
                </div>
                <p className="text-gris">{T("Carburant {a}, frais {b}, entretien {c}", { a: argent(l.carburant), b: argent(l.frais), c: argent(l.entretien) })}</p>
                <p>
                  {l.jours > 0 ? T("Jours d'utilisation : {a}, {b} par jour.", { a: l.jours, b: argent(total(l) / l.jours) }) : T("Pas utilisé.")}
                  {l.arret !== null && " " + T("Arrêt moyen entre deux trajets : {a}.", { a: duree(l.arret) })}
                </p>
              </li>
            );
          })}
        </ul>
      </Bloc>
      {depots.length > 1 && (
        <Bloc titre={T("Coût moyen par mois et par dépôt")}>
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {depots.map((d) => (
              <li key={d.nom} className="flex justify-between gap-3 px-4 py-3">
                <span>{d.nom} ({d.n})</span>
                <strong className="font-extrabold whitespace-nowrap">{argent(d.cout / 3)}</strong>
              </li>
            ))}
          </ul>
          <p className="text-sm text-gris">{T("Choisissez le dépôt d'un véhicule dans Gestion, bouton Modifier.")}</p>
        </Bloc>
      )}
    </div>
  );
}
