"use client";

import { CalendrierAbsences, MonSolde, SoldesConges } from "@/components/pro/Equipe16";
import { useState } from "react";
import { Bloc, Bouton, carte, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { texteDate } from "@/lib/echeances";
import { absencesValides, type PropsPro } from "@/lib/pro";
import { t as T } from "@/lib/langue";

/** Présents et absents, puis « Qui peut prendre la tournée ? » pour un jour donné. */
export default function Absences({ t, faire }: PropsPro) {
  const aujourdhui = new Date().toLocaleDateString("sv-SE");
  const [jour, setJour] = useState(aujourdhui);
  const [ouvert, setOuvert] = useState(false);
  const [membre, setMembre] = useState("");
  const [du, setDu] = useState(aujourdhui);
  const [au, setAu] = useState(aujourdhui);
  const noms = new Map(t.membres.map((m) => [m.id, m.nom]));
  const absents = new Set(absencesValides(t.absences).filter((a) => a.du <= jour && a.au >= jour).map((a) => a.membre));
  const [a, b] = [Date.parse(`${jour}T00:00`), Date.parse(`${jour}T23:59`)];
  const pris = new Set([
    ...(jour === aujourdhui ? t.vehicules.flatMap((v) => (v.trajet?.nom ? [v.trajet.nom] : [])) : []),
    ...t.reservations.filter((r) => r.statut !== "demandee" && Date.parse(r.debut) < b && Date.parse(r.fin) > a).flatMap((r) => (r.nom ? [r.nom] : [])),
  ]);
  const libres = t.membres.filter((m) => !absents.has(m.id) && !pris.has(m.nom) && m.inscrit);
  return (
    <>
      <Bloc titre={T("Qui peut prendre la tournée ?")} range>
        <div className={carte}>
          <Texte nom={T("Jour")} type="date" min={aujourdhui} valeur={jour} changer={(v) => setJour(v || aujourdhui)} />
          {libres.length === 0 ? <p>{T("Personne n'est libre ce jour-là.")}</p> : <p className="font-semibold">{libres.map((m) => m.nom).join(", ")}</p>}
          <p className="text-sm text-gris">{T("Ni absents, ni déjà prévus sur un véhicule.")}</p>
        </div>
      </Bloc>
      <Bloc titre={T("Absences")} range nombre={absencesValides(t.absences).length}>
        <DemandesConges t={t} faire={faire} />
        <CalendrierAbsences t={t} />
        <SoldesConges t={t} />
        {absencesValides(t.absences).length > 0 && (
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {absencesValides(t.absences).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-1">
                <span className="py-2"><strong className="font-semibold">{noms.get(x.membre)}</strong>, {x.du === x.au ? T("le {a}", { a: texteDate(x.du) }) : T("du {a} au {b}", { a: texteDate(x.du), b: texteDate(x.au) })}</span>
                <button type="button" className="h-11 shrink-0 font-semibold text-perte underline underline-offset-4" onClick={() => faire("annuler_absence", { p_absence: x.id }, T("Absence retirée."))}>{T("Retirer")}</button>
              </li>
            ))}
          </ul>
        )}
        {ouvert ? (
          <div className={carte}>
            <Formulaire
              bouton={T("Enregistrer l'absence")}
              annuler={() => setOuvert(false)}
              envoyer={async () => {
                if (!membre) return T("Choisissez la personne.");
                if (!du || !au || au < du) return T("La fin doit être après le début.");
                if (await faire("absence", { p_membre: membre, p_du: du, p_au: au }, T("Absence enregistrée."))) setOuvert(false);
              }}
            >
              <Choix nom={T("Personne")} valeur={membre} changer={setMembre} vide={T("Choisir")} options={t.membres.map((m) => [m.id, m.nom])} />
              <div className="grid grid-cols-2 gap-3">
                <Texte nom={T("Du")} type="date" valeur={du} changer={setDu} />
                <Texte nom={T("Au")} type="date" valeur={au} changer={setAu} />
              </div>
              <p className="text-sm text-gris">{T("Les dates seulement. N'écrivez nulle part la raison, surtout un arrêt maladie.")}</p>
            </Formulaire>
          </div>
        ) : (
          <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Ajouter une absence")}</Bouton>
        )}
      </Bloc>
    </>
  );
}

const periode = (du: string, au: string) => (du === au ? T("le {a}", { a: texteDate(du) }) : T("du {a} au {b}", { a: texteDate(du), b: texteDate(au) }));

/** Pour le responsable : les congés demandés, à accepter ou refuser. */
export function DemandesConges({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const demandes = t.absences.filter((a) => a.statut === "demandee" && a.au >= new Date().toLocaleDateString("sv-SE"));
  if (!demandes.length) return null;
  const noms = new Map(t.membres.map((m) => [m.id, m.nom]));
  return (
    <div className={`${carte} border-s-8 border-s-signal`}>
      <h3 className="text-lg font-extrabold">{T("Congés demandés ({a})", { a: demandes.length })}</h3>
      <ul className="space-y-2">
        {demandes.map((a) => (
          <li key={a.id} className="space-y-1 rounded-lg bg-brume p-3">
            <p><b>{noms.get(a.membre)}</b>, {periode(a.du, a.au)}</p>
            <div className="grid grid-cols-2 gap-2">
              <Bouton onClick={() => faire("repondre_conge", { p_id: a.id, p_accepte: true }, T("Congés acceptés."))}>{T("Accepter")}</Bouton>
              <Bouton style="clair" onClick={() => faire("repondre_conge", { p_id: a.id, p_accepte: false }, T("Congés refusés."))}>{T("Refuser")}</Bouton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pour chacun : demander des congés, et voir la réponse. */
export function MesConges({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const aujourdhui = new Date().toLocaleDateString("sv-SE");
  const [ouvert, setOuvert] = useState(false);
  const [du, setDu] = useState(aujourdhui);
  const [au, setAu] = useState(aujourdhui);
  const miens = t.absences.filter((a) => a.membre === t.moi.id && a.au >= aujourdhui);
  const ETATS = { demandee: ["En attente", "bg-signal"], acceptee: ["Accepté", "bg-gain text-white"], refusee: ["Refusé", "bg-perte text-white"] } as const;
  return (
    <Bloc titre={T("Mes congés")} range nombre={miens.filter((a) => a.statut === "demandee").length || undefined}>
      <MonSolde t={t} />
      {miens.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {miens.map((a) => {
            const [nom, couleur] = ETATS[a.statut ?? "acceptee"];
            return (
              <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>{periode(a.du, a.au)}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${couleur}`}>{T(nom)}</span>
                  {a.statut === "demandee" && <button type="button" onClick={() => faire("annuler_absence", { p_absence: a.id }, T("Demande retirée."))} className="min-h-11 text-sm underline underline-offset-4">{T("Retirer")}</button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {ouvert ? (
        <div className={carte}>
          <Formulaire bouton={T("Envoyer la demande")} annuler={() => setOuvert(false)} envoyer={async () => {
            if (!du || !au || au < du) return T("La fin doit être après le début.");
            if (await faire("demander_conge", { p_structure: t.structure.id, p_du: du, p_au: au }, T("Demande envoyée à votre responsable."))) setOuvert(false);
          }}>
            <div className="grid grid-cols-2 gap-3">
              <Texte nom={T("Du")} type="date" min={aujourdhui} valeur={du} changer={setDu} />
              <Texte nom={T("Au")} type="date" min={du} valeur={au} changer={setAu} />
            </div>
            <p className="text-sm text-gris">{T("Les dates seulement. Pour un arrêt maladie, voyez directement votre responsable.")}</p>
          </Formulaire>
        </div>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Demander des congés")}</Bouton>
      )}
    </Bloc>
  );
}
