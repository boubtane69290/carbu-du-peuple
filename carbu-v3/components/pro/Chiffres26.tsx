"use client";
// Paquet 26 : les chiffres du mois. Facturé sur 6 mois, taux de signature des devis, devis en attente, meilleurs clients.
// Tout est calculé sur le téléphone à partir des devis et factures déjà enregistrés.
import { ChantiersRentables } from "@/components/pro/Rentable43";
import { cache } from "@/components/pro/Roles18";
import { Bloc } from "@/components/pro/ui";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import type { Tableau } from "@/lib/pro";

const moisIso = (d: number) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() + d); return x.toLocaleDateString("sv-SE").slice(0, 7); };
const nomMois = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString(locale(), { month: "short" });

export function ChiffresDuMois({ t }: { t: Tableau }) {
  const v = (t.ventes ?? []).filter((x) => x.statut !== "brouillon");
  if (!v.length) return null;
  const montant = (x: (typeof v)[number]) => (x.type === "avoir" ? -Math.abs(x.ht) : x.ht);
  const six = [-5, -4, -3, -2, -1, 0].map((d) => { const m = moisIso(d); return { m, total: v.filter((x) => x.type !== "devis" && (x.emis ?? "").slice(0, 7) === m).reduce((s, x) => s + montant(x), 0) }; });
  const max = Math.max(1, ...six.map((x) => x.total));
  const depuis = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const devis = v.filter((x) => x.type === "devis" && (x.emis ?? "") >= depuis);
  const signes = devis.filter((x) => x.statut === "accepte").length;
  const refuses = devis.filter((x) => x.statut === "refuse").length;
  const attente = v.filter((x) => x.type === "devis" && x.statut === "emis");
  const an = String(new Date().getFullYear());
  const parClient = new Map<string, number>();
  for (const x of v.filter((y) => y.type !== "devis" && (y.emis ?? "").startsWith(an))) {
    const nom = x.client?.nom?.trim() || T("Client sans nom");
    parClient.set(nom, (parClient.get(nom) ?? 0) + montant(x));
  }
  const top = [...parClient].filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <Bloc titre={T("Les chiffres")} range>
      <section aria-label={T("Facturé sur 6 mois (HT)")} className="space-y-2">
        <h3 className="font-extrabold">{T("Facturé sur 6 mois (HT)")}</h3>
        <div className="flex h-36 items-end gap-2" role="img" aria-label={six.map((x) => `${nomMois(x.m)} ${argent(x.total)}`).join(", ")}>
          {six.map((x, i) => (
            <div key={x.m} className="flex h-full min-w-0 flex-1 flex-col justify-end text-center">
              <span className="text-[0.7rem] leading-tight">{x.total ? argent(x.total).replace(/[,.]\d{2}(?=\D*$)/, "") : ""}</span>
              <div className={`rounded-t ${i === 5 ? "bg-asphalte" : "bg-gris/40"}`} style={{ height: `${Math.max(2, (Math.max(0, x.total) / max) * 100)}%` }} />
              <span className="text-xs text-gris first-letter:uppercase">{nomMois(x.m)}</span>
            </div>
          ))}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-brume p-3">
          <p className="text-sm text-gris">{T("Devis signés (90 jours)")}</p>
          <p className="text-2xl font-extrabold">{devis.length ? `${Math.round((signes / devis.length) * 100)} %` : "—"}</p>
          <p className="text-sm">{T("{a} signé(s), {b} refusé(s) sur {c}", { a: signes, b: refuses, c: devis.length })}</p>
        </div>
        <div className="rounded-lg bg-brume p-3">
          <p className="text-sm text-gris">{T("Devis en attente de réponse")}</p>
          <p className="text-2xl font-extrabold">{argent(attente.reduce((s, x) => s + x.ht, 0))}</p>
          <p className="text-sm">{T("{a} devis HT", { a: attente.length })}</p>
        </div>
      </div>
      {top.length > 0 && (
        <section aria-label={T("Meilleurs clients de l'année")} className="space-y-1">
          <h3 className="font-extrabold">{T("Meilleurs clients de l'année")}</h3>
          <ol className="divide-y divide-trait rounded-lg border border-trait bg-white text-sm">
            {top.map(([nom, s], i) => <li key={nom} className="flex justify-between gap-3 px-3 py-2"><span className="min-w-0 wrap-anywhere">{i + 1}. {nom}</span><span className="shrink-0 font-semibold">{argent(s)}</span></li>)}
          </ol>
        </section>
      )}
      {!cache(t, "prix") && !cache(t, "marges") && <ChantiersRentables t={t} />}
    </Bloc>
  );
}
