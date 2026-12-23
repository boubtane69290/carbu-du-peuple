"use client";
// Heures de travail : un bouton pour commencer et finir la journée, sans GPS. La feuille d'heures du mois pour le responsable.
import { useState } from "react";
import { Bloc, Bouton, carte, Choix, Formulaire, SousOnglets, Texte } from "@/components/pro/ui";
import { ChoixLibre } from "@/components/pro/Ventes";
import { telecharger, versTableur } from "@/lib/export-pro";
import { locale, t as T } from "@/lib/langue";
import type { Pointage, PropsPro } from "@/lib/pro";

const minutes = (p: Pointage, maintenant = Date.now()) => Math.max(0, Math.round(((p.fin ? Date.parse(p.fin) : maintenant) - Date.parse(p.debut)) / 60000) - p.pause);
export const enHeures = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
const heure = (iso: string) => new Date(iso).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
const jour = (iso: string) => new Date(iso).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
const mois = (iso: string) => iso.slice(0, 7);
const ceMois = (decalage = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + decalage); return d.toLocaleDateString("sv-SE").slice(0, 7); };
const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

/** En haut de « Ma journée » : commencer ou finir sa journée. */
export function MaJourneeTravail({ t, faire }: PropsPro) {
  const miens = (t.pointages ?? []).filter((p) => p.membre === t.moi.id);
  const ouvert = miens.find((p) => !p.fin && Date.parse(p.debut) > Date.now() - 16 * 3600_000);
  const [finir, setFinir] = useState(false);
  const [pause, setPause] = useState("0");
  const total = miens.filter((p) => mois(p.debut) === ceMois()).reduce((s, p) => s + minutes(p), 0);
  // Le patron ne pointe pas d'office : la carte apparaît s'il l'a commencé depuis la feuille d'heures.
  if (t.moi.role === "patron" && miens.length === 0) return null;
  return (
    <section className={`${carte} border-s-8 ${ouvert ? "border-s-gain" : "border-s-trait"}`} aria-label={T("Mes heures")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">{ouvert ? T("Journée commencée à {a}", { a: heure(ouvert.debut) }) : T("Journée pas commencée")}</p>
        <p className="text-sm text-gris">{T("Ce mois : {a}", { a: enHeures(total) })}</p>
      </div>
      {!ouvert && <Bouton onClick={() => faire("pointer", { p_structure: t.structure.id, p_pause: 0, p_quand: new Date().toISOString() }, T("Bonne journée. L'heure de début est notée."))}>{T("Commencer ma journée")}</Bouton>}
      {ouvert && !finir && <Bouton style="clair" onClick={() => setFinir(true)}>{T("Finir ma journée")}</Bouton>}
      {ouvert && finir && (
        <Formulaire bouton={T("Confirmer la fin de journée")} annuler={() => setFinir(false)} envoyer={async () => {
          const n = Number(pause.replace(",", "."));
          if (!Number.isFinite(n) || n < 0 || n > 600) return T("Écrivez la pause en minutes.");
          if (await faire("pointer", { p_structure: t.structure.id, p_pause: Math.round(n), p_quand: new Date().toISOString() }, T("Journée finie. Bonne soirée."))) setFinir(false);
        }}>
          <ChoixLibre nom={T("Pause (minutes)")} valeur={pause} changer={setPause} type="nombre" max={600} options={[["0", T("Pas de pause")], ["30", "30 min"], ["45", "45 min"], ["60", "1 h"], ["90", "1 h 30"]]} />
        </Formulaire>
      )}
      <p className="text-sm text-gris">{T("Seules l'heure de début et l'heure de fin sont notées. Votre position n'est pas lue.")}</p>
    </section>
  );
}

/** Dans Gestion : la feuille d'heures de l'équipe, mois par mois, avec correction et export. */
export function FeuilleHeures({ t, faire }: PropsPro) {
  const [m, setM] = useState(ceMois());
  const [qui, setQui] = useState("");
  const [corrige, setCorrige] = useState<Pointage | "nouveau" | null>(null);
  const tous = (t.pointages ?? []).filter((p) => mois(p.debut) === m);
  const parMembre = t.membres.map((x) => ({ x, l: tous.filter((p) => p.membre === x.id) })).filter((y) => y.l.length || y.x.id === qui);
  const liste = qui ? tous.filter((p) => p.membre === qui) : [];
  const exporter = () => telecharger(`heures-${m}.csv`, versTableur([T("Personne"), T("Jour"), T("Début"), T("Fin"), T("Pause (minutes)"), T("Heures"), T("Corrigé")],
    [...tous].reverse().map((p) => [p.nom, new Date(p.debut).toLocaleDateString(locale()), heure(p.debut), p.fin ? heure(p.fin) : "", p.pause, enHeures(minutes(p)), p.corrige ? T("oui") : ""])));
  return (
    <Bloc titre={T("Heures de l'équipe")} range>
      <SousOnglets nom={T("Mois")} valeur={m} changer={setM} choix={[[ceMois(-1), T("Mois dernier")], [ceMois(), T("Ce mois")]]} />
      {parMembre.length === 0 ? <p className="text-gris">{T("Aucune heure notée ce mois. Chacun touche « Commencer ma journée » dans Ma journée.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {parMembre.map(({ x, l }) => (
            <li key={x.id}>
              <button type="button" aria-expanded={qui === x.id} onClick={() => setQui(qui === x.id ? "" : x.id)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-start">
                <span className="font-semibold">{x.nom}</span>
                <span>{T("{a} jours, {b}", { a: new Set(l.map((p) => p.debut.slice(0, 10))).size, b: enHeures(l.reduce((s, p) => s + minutes(p), 0)) })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {qui && (
        <ul className="space-y-1">
          {liste.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1">
              <span>{jour(p.debut)} · {heure(p.debut)} – {p.fin ? heure(p.fin) : T("en cours")}{p.pause ? ` · ${T("pause {a} min", { a: p.pause })}` : ""} · <b>{enHeures(minutes(p))}</b>{p.corrige && <span className="text-sm text-gris"> ({T("corrigé")})</span>}</span>
              <button type="button" onClick={() => setCorrige(p)} className="min-h-11 shrink-0 font-semibold underline underline-offset-4">{T("Corriger")}</button>
            </li>
          ))}
          <li><Bouton style="clair" onClick={() => setCorrige("nouveau")}>{T("Ajouter une journée oubliée")}</Bouton></li>
        </ul>
      )}
      {corrige && <Correction p={corrige === "nouveau" ? null : corrige} membre={qui} t={t} faire={faire} fermer={() => setCorrige(null)} />}
      {tous.length > 0 && <Bouton style="clair" onClick={exporter}>{T("Télécharger les heures pour Excel (CSV)")}</Bouton>}
      <p className="text-sm text-gris">{T("Le salarié voit ses propres heures. Une correction est marquée « corrigé ».")}</p>
      {t.moi.role === "patron" && !(t.pointages ?? []).some((p) => p.membre === t.moi.id) && (
        <button type="button" onClick={() => faire("pointer", { p_structure: t.structure.id, p_pause: 0, p_quand: new Date().toISOString() }, T("Bonne journée. L'heure de début est notée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Noter aussi mes heures")}</button>
      )}
    </Bloc>
  );
}

function Correction({ p, membre, t, faire, fermer }: Pick<PropsPro, "t" | "faire"> & { p: Pointage | null; membre: string; fermer: () => void }) {
  const [debut, setDebut] = useState(p ? local(p.debut) : "");
  const [fin, setFin] = useState(p?.fin ? local(p.fin) : "");
  const [pause, setPause] = useState(String(p?.pause ?? 0));
  const [qui, setQui] = useState(membre);
  return (
    <div className={carte}>
      <Formulaire bouton={T("Enregistrer")} annuler={fermer} envoyer={async () => {
        if (!debut) return T("Indiquez l'heure de début.");
        const d = new Date(debut), f = fin ? new Date(fin) : null;
        if (f && f <= d) return T("La fin doit être après le début.");
        if (await faire("corriger_pointage", { p_id: p?.id ?? null, p_membre: qui, p_debut: d.toISOString(), p_fin: f?.toISOString() ?? null, p_pause: Math.round(Number(pause) || 0) }, T("Heures enregistrées."))) fermer();
      }}>
        {!p && <Choix nom={T("Pour qui ?")} valeur={qui} changer={setQui} options={t.membres.map((m) => [m.id, m.nom])} />}
        <Texte nom={T("Début")} type="datetime-local" valeur={debut} changer={setDebut} />
        <Texte nom={T("Fin")} type="datetime-local" valeur={fin} changer={setFin} />
        <Texte nom={T("Pause (minutes)")} inputMode="numeric" valeur={pause} changer={setPause} />
      </Formulaire>
    </div>
  );
}
