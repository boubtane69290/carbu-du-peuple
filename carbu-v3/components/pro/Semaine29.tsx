"use client";
// Paquet 29 : le bilan de la semaine, en un coup d'œil (pour l'artisan seul ou avec un salarié).
// Heures, facturé, devis, factures en retard, rendez-vous de la semaine prochaine. Rien n'est envoyé tout seul.
import { entretiensProches } from "@/components/pro/Fidelite21";
import { Bloc, Bouton } from "@/components/pro/ui";
import { partager } from "@/lib/partage";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { type Pointage, type PropsPro, type Tableau } from "@/lib/pro";

const minutes = (p: Pointage, maintenant = Date.now()) => Math.max(0, Math.round(((p.fin ? Date.parse(p.fin) : maintenant) - Date.parse(p.debut)) / 60000) - p.pause);
const iso = (d: Date) => d.toLocaleDateString("sv-SE");
const heures = (m: number) => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;

/** Lundi et dimanche de la semaine en cours, et ceux de la suivante. */
export function semaines(maintenant = new Date()) {
  const l = new Date(maintenant); l.setHours(12, 0, 0, 0); l.setDate(l.getDate() - ((l.getDay() + 6) % 7));
  const d = (n: number) => { const x = new Date(l); x.setDate(x.getDate() + n); return iso(x); };
  return { debut: d(0), fin: d(6), suivDebut: d(7), suivFin: d(13) };
}

export function bilanSemaine(t: Tableau, maintenant = new Date()) {
  const s = semaines(maintenant);
  const dans = (j: string | null | undefined) => !!j && j.slice(0, 10) >= s.debut && j.slice(0, 10) <= s.fin;
  const ventes = (t.ventes ?? []).filter((v) => v.statut !== "brouillon");
  const factures = ventes.filter((v) => v.type !== "devis" && dans(v.emis));
  const facture = factures.reduce((a, v) => a + (v.type === "avoir" ? -1 : 1) * Math.abs(Number(v.ht) || 0), 0);
  const devis = ventes.filter((v) => v.type === "devis" && dans(v.emis));
  const signes = ventes.filter((v) => v.type === "devis" && v.statut === "accepte" && dans(v.accepte));
  const auj = iso(maintenant);
  const retard = ventes.filter((v) => v.type === "facture" && v.statut === "emis" && v.echeance && v.echeance < auj);
  const parQui = new Map<string, number>();
  for (const p of (t.pointages ?? []).filter((x) => dans(iso(new Date(x.debut))))) parQui.set(p.nom, (parQui.get(p.nom) ?? 0) + minutes(p, maintenant.getTime()));
  const rdv = (t.missions ?? []).filter((m) => m.jour >= s.suivDebut && m.jour <= s.suivFin).sort((a, b) => (a.jour + a.heure).localeCompare(b.jour + b.heure));
  return {
    s, facture, nbFactures: factures.length, devis: devis.length, devisHt: devis.reduce((a, v) => a + (Number(v.ht) || 0), 0), signes: signes.length,
    retard: retard.length, retardTtc: retard.reduce((a, v) => a + (Number(v.ttc) || 0), 0),
    heures: [...parQui].sort((a, b) => b[1] - a[1]), rdv, entretiens: entretiensProches(t).length,
  };
}

export function BilanSemaine({ t, droit }: PropsPro) {
  const argentOk = droit("comptabilite");
  const b = bilanSemaine(t);
  const jour = (j: string) => new Date(`${j}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
  const court = (j: string) => new Date(`${j}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long" });
  const lignes: [string, string][] = [
    ...(argentOk ? [
      [T("Facturé cette semaine (HT)"), `${argent(b.facture)} · ${T("{a} facture(s)", { a: b.nbFactures })}`] as [string, string],
      [T("Devis envoyés"), b.devis ? `${b.devis} · ${argent(b.devisHt)} HT` : "0"] as [string, string],
      [T("Devis signés"), String(b.signes)] as [string, string],
      [T("Factures en retard de paiement"), b.retard ? `${b.retard} · ${argent(b.retardTtc)} TTC` : "0"] as [string, string],
    ] : []),
    ...b.heures.map(([nom, m]) => [T("Heures de {a}", { a: nom }), heures(m)] as [string, string]),
    [T("Rendez-vous la semaine prochaine"), String(b.rdv.length)],
    ...(b.entretiens ? [[T("Entretiens clients à prévoir"), String(b.entretiens)] as [string, string]] : []),
  ];
  const texte = [T("Bilan de la semaine du {a} au {b}", { a: court(b.s.debut), b: court(b.s.fin) }), ...lignes.map(([a, v]) => `• ${a} : ${v}`),
    ...b.rdv.map((m) => `  - ${jour(m.jour)}${m.heure ? ` ${m.heure}` : ""} : ${m.titre}`)].join("\n");
  return (
    <Bloc titre={T("Le bilan de la semaine")} range>
      <p className="text-sm text-gris">{T("Du {a} au {b}.", { a: court(b.s.debut), b: court(b.s.fin) })}</p>
      <dl className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {lignes.map(([a, v]) => (
          <div key={a} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2">
            <dt>{a}</dt><dd className={`font-semibold ${a === T("Factures en retard de paiement") && b.retard ? "text-perte" : ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
      {b.rdv.length > 0 && (
        <ul className="space-y-1">
          {b.rdv.slice(0, 15).map((m) => <li key={m.id}><span className="font-semibold first-letter:uppercase">{jour(m.jour)}</span>{m.heure ? ` · ${m.heure}` : ""} · {m.titre}</li>)}
        </ul>
      )}
      <Bouton style="clair" onClick={() => partager(texte)}>{T("Partager le bilan")}</Bouton>
    </Bloc>
  );
}
