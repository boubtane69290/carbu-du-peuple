"use client";
// Paquet 16 : l'équipe. Annuaire avec appel en un geste, solde de congés, calendrier des absences,
// frais par catégorie, heures supplémentaires de la semaine, et le rappel du soir quand la journée n'est pas finie.
import { useState } from "react";
import { Bloc, Bouton, Texte } from "@/components/pro/ui";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { FRAIS, type Frais, type Pointage, type PropsPro, type Tableau } from "@/lib/pro";

const ROLES: Record<string, string> = { patron: "Responsable", conducteur: "Salarié" };
const minutes = (p: Pointage, maintenant = Date.now()) => Math.max(0, Math.round(((p.fin ? Date.parse(p.fin) : maintenant) - Date.parse(p.debut)) / 60000) - p.pause);
const enHeures = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
const jourCourt = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long" });
const nombre = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 });

// ---------------- Annuaire ----------------

/** Toute l'équipe, avec appel, SMS et WhatsApp en un geste. Chacun peut donner son numéro. */
export function Annuaire({ t, faire }: PropsPro) {
  const liste = t.annuaire ?? [];
  const moi = liste.find((x) => x.id === t.moi.id);
  const [tel, setTel] = useState<string | null>(null);
  if (liste.length < 2) return null;
  return (
    <Bloc titre={T("Annuaire de l'équipe")} range nombre={liste.length}>
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {liste.map((m) => (
          <li key={m.id} className="space-y-1 px-3 py-2">
            <p><span className="font-semibold">{m.nom}</span> <span className="text-sm text-gris">· {T(ROLES[m.role] ?? m.role)}</span></p>
            {m.tel && telValable(m.tel) ? (
              <div className="flex flex-wrap gap-2">
                <a href={`tel:${m.tel}`} className="inline-flex min-h-11 items-center rounded-lg bg-asphalte px-4 font-semibold text-white">{T("Appeler")}</a>
                <a href={lienSms(m.tel, "")} className="inline-flex min-h-11 items-center rounded-lg border-2 border-asphalte px-4 font-semibold">{T("SMS")}</a>
                <a href={lienWhatsApp(m.tel, "")} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border-2 border-asphalte px-4 font-semibold">WhatsApp</a>
              </div>
            ) : <p className="text-sm text-gris">{T("Pas de numéro.")}</p>}
          </li>
        ))}
      </ul>
      {moi && (tel === null ? (
        <button type="button" onClick={() => setTel(moi.tel)} className="min-h-11 text-sm font-semibold underline underline-offset-4">{moi.tel ? T("Changer mon numéro") : T("Ajouter mon numéro")}</button>
      ) : (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Texte nom={T("Mon numéro de téléphone")} type="tel" inputMode="tel" maxLength={30} valeur={tel} changer={setTel} /></div>
          <Bouton onClick={async () => { if (await faire("telephone_membre", { p_membre: t.moi.id, p_tel: tel }, T("Numéro enregistré."))) setTel(null); }}>{T("Enregistrer")}</Bouton>
        </div>
      ))}
      <p className="text-sm text-gris">{T("Les numéros ne sont visibles que par votre équipe.")}</p>
    </Bloc>
  );
}

/** Dans la fiche d'une personne : son téléphone et ses jours de congés par an. */
export function FicheEquipe({ t, faire, droit, membre }: PropsPro & { membre: string }) {
  const a = (t.annuaire ?? []).find((x) => x.id === membre);
  const c = (t.conges ?? []).find((x) => x.membre === membre);
  const [tel, setTel] = useState(a?.tel ?? "");
  const [jours, setJours] = useState(c?.an != null ? String(c.an).replace(".", ",") : "");
  return (
    <section className="space-y-2">
      <h4 className="font-extrabold">{T("Téléphone et congés")}</h4>
      {droit("equipe") && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Texte nom={T("Téléphone")} type="tel" inputMode="tel" maxLength={30} valeur={tel} changer={setTel} /></div>
          <Bouton style="clair" onClick={() => faire("telephone_membre", { p_membre: membre, p_tel: tel }, T("Numéro enregistré."))}>{T("Enregistrer")}</Bouton>
        </div>
      )}
      {(droit("equipe") || droit("trajets")) && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Texte nom={T("Jours de congés par an")} inputMode="decimal" placeholder={T("Pas de suivi")} valeur={jours} changer={setJours} /></div>
          <Bouton style="clair" onClick={() => {
            const n = jours.trim() ? Number(jours.replace(",", ".")) : null;
            if (n !== null && !(n >= 0 && n <= 60)) return;
            faire("conges_an", { p_membre: membre, p_jours: n }, T("Congés enregistrés."));
          }}>{T("Enregistrer")}</Bouton>
        </div>
      )}
      {c?.an != null && <p>{T("{a} jour(s) pris sur {b} depuis le {c}, reste {d}.", { a: c.pris, b: nombre(c.an), c: jourCourt(c.debut), d: nombre(c.an - c.pris) })}</p>}
    </section>
  );
}

/** Le solde de congés de la personne connectée, en tête de « Mes congés ». */
export function MonSolde({ t }: { t: Tableau }) {
  const c = (t.conges ?? []).find((x) => x.membre === t.moi.id);
  if (c?.an == null) return null;
  const reste = c.an - c.pris;
  return (
    <p className="rounded-lg bg-brume p-3 font-semibold">{T("Il vous reste {a} jour(s) de congés ({b} pris sur {c} depuis le {d}).", { a: nombre(reste), b: c.pris, c: nombre(c.an), d: jourCourt(c.debut) })}</p>
  );
}

/** Pour le responsable : le solde de congés de chacun. */
export function SoldesConges({ t }: { t: Tableau }) {
  const l = (t.conges ?? []).filter((c) => c.an != null);
  if (!l.length) return null;
  const nom = new Map(t.membres.map((m) => [m.id, m.nom]));
  return (
    <section className="space-y-1" aria-label={T("Solde de congés")}>
      <h3 className="text-lg font-extrabold">{T("Solde de congés")}</h3>
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {l.map((c) => (
          <li key={c.membre} className="flex justify-between gap-3 px-3 py-2">
            <span className="font-semibold">{nom.get(c.membre) ?? ""}</span>
            <span className={c.an! - c.pris < 0 ? "font-semibold text-perte" : ""}>{T("reste {a} / {b}", { a: nombre(c.an! - c.pris), b: nombre(c.an!) })}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------- Calendrier des absences ----------------

export function CalendrierAbsences({ t }: { t: Tableau }) {
  const [decalage, setDecalage] = useState(0);
  const [jourVu, setJourVu] = useState("");
  const d0 = new Date(); d0.setDate(1); d0.setMonth(d0.getMonth() + decalage);
  const an = d0.getFullYear(), mo = d0.getMonth();
  const nbJours = new Date(an, mo + 1, 0).getDate();
  const vide = (new Date(an, mo, 1).getDay() + 6) % 7;
  const iso = (j: number) => `${an}-${String(mo + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
  const nom = new Map((t.annuaire ?? t.membres).map((m) => [m.id, m.nom]));
  const absents = (j: string) => t.absences.filter((a) => (a.statut ?? "acceptee") === "acceptee" && a.du <= j && a.au >= j).map((a) => nom.get(a.membre) ?? "");
  const semaine = [1, 2, 3, 4, 5, 6, 7].map((i) => new Date(2024, 0, i).toLocaleDateString(locale(), { weekday: "narrow" }));
  const auj = new Date().toLocaleDateString("sv-SE");
  return (
    <section className="space-y-2" aria-label={T("Calendrier des absences")}>
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label={T("Mois précédent")} disabled={decalage <= 0} onClick={() => setDecalage(decalage - 1)} className="min-h-11 min-w-11 rounded-lg border-2 border-trait font-bold disabled:opacity-30">‹</button>
        <h3 className="text-lg font-extrabold first-letter:uppercase">{d0.toLocaleDateString(locale(), { month: "long", year: "numeric" })}</h3>
        <button type="button" aria-label={T("Mois suivant")} disabled={decalage >= 11} onClick={() => setDecalage(decalage + 1)} className="min-h-11 min-w-11 rounded-lg border-2 border-trait font-bold disabled:opacity-30">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm" role="grid">
        {semaine.map((s, i) => <span key={i} className="font-semibold text-gris" aria-hidden="true">{s}</span>)}
        {Array.from({ length: vide }, (_, i) => <span key={`v${i}`} />)}
        {Array.from({ length: nbJours }, (_, i) => {
          const j = iso(i + 1), n = absents(j).length;
          return (
            <button key={j} type="button" onClick={() => setJourVu(jourVu === j ? "" : j)} aria-label={n ? T("{a} : {b} absent(s)", { a: jourCourt(j), b: n }) : jourCourt(j)} aria-pressed={jourVu === j}
              className={`min-h-11 rounded-lg ${n ? "bg-signal font-extrabold" : "bg-white"} ${j === auj ? "ring-2 ring-asphalte" : ""} ${jourVu === j ? "outline outline-2 outline-asphalte" : ""}`}>
              {i + 1}{n > 0 && <span className="block text-xs">{n}</span>}
            </button>
          );
        })}
      </div>
      {jourVu && <p role="status">{absents(jourVu).length ? T("Absent(s) le {a} : {b}", { a: jourCourt(jourVu), b: absents(jourVu).join(", ") }) : T("Personne n'est absent le {a}.", { a: jourCourt(jourVu) })}</p>}
    </section>
  );
}

// ---------------- Frais par catégorie ----------------

export function FraisParCategorie({ frais, carburant }: { frais: Frais[]; carburant: number }) {
  if (!frais.length) return null;
  const parType = [...frais.reduce((m, x) => m.set(x.type, (m.get(x.type) ?? 0) + x.montant), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  return (
    <section className="space-y-1" aria-label={T("Dépenses par catégorie")}>
      <h3 className="font-extrabold">{T("Dépenses par catégorie")}</h3>
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white text-sm">
        {carburant > 0 && <li className="flex justify-between gap-3 px-3 py-1.5"><span>{T("Carburant")}</span><span>{argent(carburant)}</span></li>}
        {parType.map(([k, v]) => <li key={k} className="flex justify-between gap-3 px-3 py-1.5"><span>{FRAIS[k] ?? k}</span><span>{argent(v)}</span></li>)}
      </ul>
    </section>
  );
}

// ---------------- Heures supplémentaires ----------------

/** Lundi de la semaine d'une date, au format AAAA-MM-JJ. */
const lundi = (iso: string) => { const d = new Date(iso); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toLocaleDateString("sv-SE"); };

export function HeuresSup({ t, faire, droit }: PropsPro) {
  const contrat = Number(t.heures_semaine ?? 35);
  const [reglage, setReglage] = useState<string | null>(null);
  const pts = t.pointages ?? [];
  if (!pts.length) return null;
  const semaines = [...new Set(pts.map((p) => lundi(p.debut)))].sort().reverse().slice(0, 4);
  const lignes = semaines.map((s) => {
    const parQui = new Map<string, number>();
    for (const p of pts.filter((x) => lundi(x.debut) === s)) parQui.set(p.nom, (parQui.get(p.nom) ?? 0) + minutes(p));
    return { s, l: [...parQui].map(([nom, m]) => ({ nom, m, sup: Math.max(0, m - contrat * 60) })).sort((a, b) => b.sup - a.sup) };
  });
  return (
    <section className="space-y-2" aria-label={T("Heures supplémentaires")}>
      <h3 className="text-lg font-extrabold">{T("Heures supplémentaires")}</h3>
      <p className="text-sm">{T("Au-delà de {a} h par semaine.", { a: nombre(contrat) })} {(droit("equipe") || droit("comptabilite")) && reglage === null && <button type="button" onClick={() => setReglage(String(contrat).replace(".", ","))} className="min-h-11 font-semibold underline underline-offset-4">{T("Changer")}</button>}</p>
      {reglage !== null && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Texte nom={T("Heures par semaine au contrat")} inputMode="decimal" valeur={reglage} changer={setReglage} /></div>
          <Bouton onClick={async () => { if (await faire("heures_semaine", { p_structure: t.structure.id, p_heures: Number(reglage.replace(",", ".")) }, T("Enregistré."))) setReglage(null); }}>{T("Enregistrer")}</Bouton>
        </div>
      )}
      {lignes.map(({ s, l }) => (
        <div key={s} className="rounded-lg border border-trait bg-white">
          <p className="border-b border-trait px-3 py-1.5 text-sm font-semibold">{T("Semaine du {a}", { a: jourCourt(s) })}</p>
          <ul className="divide-y divide-trait text-sm">
            {l.map((x) => (
              <li key={x.nom} className="flex justify-between gap-3 px-3 py-1.5">
                <span>{x.nom} · {enHeures(x.m)}</span>
                <span className={x.sup > 0 ? "font-extrabold" : "text-gris"}>{x.sup > 0 ? T("+{a} sup.", { a: enHeures(x.sup) }) : "—"}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-sm text-gris">{T("Calcul indicatif d'après les heures notées. Les règles de votre convention collective s'appliquent.")}</p>
    </section>
  );
}

// ---------------- Rappel du soir ----------------

/** Journées commencées et pas finies le soir (après 19 h) ou depuis plus de 11 heures. */
export function journeesOubliees(t: Tableau, maintenant = new Date()) {
  return (t.pointages ?? []).filter((p) => !p.fin && Date.parse(p.debut) > maintenant.getTime() - 20 * 3600_000 && (maintenant.getHours() >= 19 || maintenant.getTime() - Date.parse(p.debut) > 11 * 3600_000));
}

export function RappelSoir({ t }: { t: Tableau }) {
  const mienne = journeesOubliees(t).find((p) => p.membre === t.moi.id);
  if (!mienne) return null;
  return (
    <p role="alert" className="rounded-lg border-s-8 border-s-signal bg-white p-3 font-semibold">
      {T("Votre journée n'est pas finie (commencée à {a}). Pensez à toucher « Finir ma journée ».", { a: new Date(mienne.debut).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) })}
    </p>
  );
}
