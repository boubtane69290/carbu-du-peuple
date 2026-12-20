"use client";

import { useState } from "react";
import { Bloc, Bouton, carte, dateHeure } from "@/components/pro/ui";
import { type Lu, ouvrirReleves } from "@/lib/fichier-releve";
import { argent } from "@/lib/monnaie-pro";
import { base, type Tableau, type Ticket } from "@/lib/pro";
import { comparer, type Comparaison, type Paiement, plaqueNue } from "@/lib/releve";
import { locale, serveur as S, t as T } from "@/lib/langue";

const MAX_TICKETS = 2000; // limite de pro_tableau
const enLitres = (n: number) => `${n.toLocaleString(locale(), { maximumFractionDigits: 2 })} L`;
const enJour = (j: string) => new Date(`${j}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });

function LignePaiement({ p }: { p: Paiement }) {
  return (
    <>
      <p className="font-semibold">{p.plaque || T("Véhicule non indiqué")} : {enLitres(p.litres)}{p.montant !== null && `, ${argent(p.montant)}`}</p>
      <p className="text-sm text-gris">{[enJour(p.jour), p.heure, p.station, T("ligne {a} du relevé", { a: p.ligne })].filter(Boolean).join(", ")}</p>
    </>
  );
}

function Groupe({ titre, aide, nombre, children }: { titre: string; aide: string; nombre: number; children: React.ReactNode }) {
  if (nombre === 0) return null;
  return (
    <div className="border-s-8 border-s-perte ps-3">
      <h3 className="text-lg font-extrabold text-perte">{titre} ({nombre})</h3>
      <p>{aide}</p>
      <ul className="mt-2 divide-y divide-trait">{children}</ul>
    </div>
  );
}

/** Qui avait le véhicule au moment de chaque paiement sans ticket. */
function Manquants({ t, paiements }: { t: Tableau; paiements: Paiement[] }) {
  const [liste, setListe] = useState<[string, number][] | null>(null);
  const [etat, setEtat] = useState<"" | "attente" | "panne">("");
  async function chercher() {
    setEtat("attente");
    try {
      const compte = new Map<string, number>();
      for (const p of paiements.slice(0, 60)) {
        const v = t.vehicules.find((x) => plaqueNue(x.plaque) === plaqueNue(p.plaque));
        const q = v && p.heure ? await base<{ nom: string } | null>("qui_conduisait", { p_vehicule: v.id, p_quand: new Date(`${p.jour}T${p.heure}`).toISOString() }) : null;
        const nom = q?.nom ?? T("Conducteur inconnu");
        compte.set(nom, (compte.get(nom) ?? 0) + 1);
      }
      setListe([...compte].sort((a, b) => b[1] - a[1]));
      setEtat("");
    } catch {
      setEtat("panne");
    }
  }
  if (!liste) {
    return (
      <div>
        <Bouton style="clair" disabled={etat === "attente"} onClick={chercher}>{etat === "attente" ? T("Un instant…") : T("Voir à qui demander les tickets")}</Bouton>
        {etat === "panne" && <p role="alert" className="text-perte">{T("La recherche n'a pas abouti. Réessayez.")}</p>}
      </div>
    );
  }
  return (
    <div>
      <p className="font-semibold">{T("Tickets à demander")}</p>
      <ul>{liste.map(([nom, n]) => <li key={nom}>{nom} : {n}</li>)}</ul>
      {liste.some(([n]) => n === T("Conducteur inconnu")) && <p className="text-sm text-gris">{T("« Inconnu » : le relevé ne donne pas l'heure ou la plaque, ou personne n'avait pris le véhicule.")}</p>}
    </div>
  );
}

/** Lignes laissées de côté : mieux vaut les montrer que les oublier en silence. */
function Incompris({ lignes }: { lignes: string[] }) {
  if (lignes.length === 0) return null;
  return (
    <div className="border-s-8 border-s-signal ps-3">
      <h3 className="text-lg font-extrabold">{T("Lignes non comprises ({a})", { a: lignes.length })}</h3>
      <p>{T("Elles ne sont pas comparées. Vérifiez-les vous-même.")}</p>
      <ul className="mt-2 divide-y divide-trait">
        {lignes.map((l, i) => (
          <li key={i} className="py-2 text-sm wrap-anywhere">{l}</li>
        ))}
      </ul>
    </div>
  );
}

/** Anti-vol : ce qui a été payé avec la carte carburant, face à ce que l'équipe a noté. */
export default function Releve({ tickets, plaques, t, peutChercher }: { tickets: Ticket[]; plaques: string[]; t: Tableau; peutChercher: boolean }) {
  const [lu, setLu] = useState<Lu | null>(null);
  const [attente, setAttente] = useState("");
  const [r, setR] = useState<Comparaison | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function lire(f: File[]) {
    setR(null);
    setLu(null);
    setErreur(null);
    try {
      const x = await ouvrirReleves(f, [...new Set([...plaques, ...tickets.map((t) => t.plaque)])], setAttente);
      setLu(x);
      if (x.paiements.length) setR(comparer(x.paiements, tickets, tickets.length < MAX_TICKETS));
      else setErreur(T("Aucun plein n'a été reconnu dans ce relevé. Demandez à votre fournisseur le même relevé en Excel ou en CSV."));
    } catch (e) {
      setErreur(e instanceof Error ? S(e.message) : T("Ce fichier ne peut pas être lu."));
    } finally {
      setAttente("");
    }
  }

  const alertes = r ? r.sansTicket.length + r.ecarts.length + r.sansPaiement.length : 0;
  return (
    <Bloc titre={T("Contrôle anti-vol de carburant")} range>
      <div className={carte}>
        <p>{T("Importez le relevé de vos cartes carburant (TotalEnergies, DKV, AS 24, UTA, Shell…) : PDF, photo, capture d'écran, Excel, Word ou CSV. Chaque paiement est comparé aux tickets de l'équipe.")}</p>
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg bg-asphalte px-4 text-center font-semibold text-white focus-within:outline-3 focus-within:outline-route">
          {attente ? T("Un instant…") : T("Choisir le relevé")}
          <input
            type="file"
            multiple
            accept=".pdf,.xlsx,.xls,.docx,.csv,.txt,.html,application/pdf,text/csv,image/*"
            disabled={attente !== ""}
            className="sr-only"
            onChange={(e) => {
              const f = [...(e.currentTarget.files ?? [])];
              e.currentTarget.value = "";
              if (f.length) lire(f);
            }}
          />
        </label>
        {attente && <p role="status">{attente}</p>}
        <p className="text-sm text-gris">{T("Le relevé est lu sur votre appareil. Il n'est ni envoyé ni gardé.")}</p>
        {erreur && <p role="alert" className="text-perte">{erreur}</p>}
        {!r && <Incompris lignes={lu?.incompris ?? []} />}
        {r && (
          <div className="space-y-4" role="status">
            {r.du ? (
              <p>{T("Du {a} au {b}.", { a: enJour(r.du), b: enJour(r.au) })}{" "}<strong className="font-extrabold text-gain">{T("Pleins qui correspondent : {a}.", { a: r.bons })}</strong>{" "}
                <strong className="font-semibold">{alertes === 0 ? T("Rien à vérifier.") : T("À vérifier : {a}.", { a: alertes })}</strong>
              </p>
            ) : (
              <p>{T("Ce relevé est plus ancien que les tickets affichés.")}</p>
            )}
            {r.ignores > 0 && <p className="text-sm text-gris">{T("{a} paiements plus anciens que les {b} derniers tickets n'ont pas été comparés.", { a: r.ignores, b: MAX_TICKETS })}</p>}
            {lu && (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">{T("Voir les pleins lus dans le relevé ({a})", { a: lu.paiements.length })}</summary>
                <ul className="divide-y divide-trait">
                  {lu.paiements.map((p, i) => (
                    <li key={i} className="py-2"><LignePaiement p={p} /></li>
                  ))}
                </ul>
              </details>
            )}
            {lu?.photo && <p>{T("Ce relevé est une image : des chiffres peuvent être mal lus. Comparez la liste avec le papier.")}</p>}
            <Groupe titre={T("Payé, mais aucun ticket")} aide={T("La carte a servi, et personne n'a noté ce plein.")} nombre={r.sansTicket.length}>
              {r.sansTicket.map((p) => (
                <li key={`${p.jour}${p.ligne}`} className="py-2"><LignePaiement p={p} /></li>
              ))}
            </Groupe>
            {peutChercher && r.sansTicket.length > 0 && <Manquants key={r.du + r.sansTicket.length} t={t} paiements={r.sansTicket} />}
            <Groupe titre={T("Les litres ne correspondent pas")} aide={T("La quantité payée n'est pas celle du ticket.")} nombre={r.ecarts.length}>
              {r.ecarts.map((e) => (
                <li key={e.paiement.ligne} className="py-2">
                  <LignePaiement p={e.paiement} />
                  <p>{T("Ticket de {a} : {b}.", { a: e.ticket.nom, b: enLitres(e.ticket.litres) })}{" "}<strong className="font-semibold">{e.litres > 0 ? T("{a} de plus sur la carte.", { a: enLitres(Math.abs(e.litres)) }) : T("{a} de moins sur la carte.", { a: enLitres(Math.abs(e.litres)) })}</strong>
                  </p>
                </li>
              ))}
            </Groupe>
            <Groupe titre={T("Ticket noté, mais absent du relevé")} aide={T("Le plein a pu être payé autrement, ou la plaque est mal écrite.")} nombre={r.sansPaiement.length}>
              {r.sansPaiement.map((t) => (
                <li key={t.id} className="py-2">
                  <p className="font-semibold">{t.plaque} : {enLitres(t.litres)}, {argent(t.montant)}</p>
                  <p className="text-sm text-gris">{[dateHeure(t.quand), t.nom, t.station].filter(Boolean).join(", ")}</p>
                </li>
              ))}
            </Groupe>
            <Incompris lignes={lu?.incompris ?? []} />
            {alertes > 0 && <p className="text-sm text-gris">{T("Un écart n'est pas une preuve de vol : un ticket oublié ou une erreur de saisie donne le même résultat. Parlez-en d'abord avec le conducteur.")}</p>}
          </div>
        )}
      </div>
    </Bloc>
  );
}
