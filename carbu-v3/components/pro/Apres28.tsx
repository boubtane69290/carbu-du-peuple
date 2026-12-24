"use client";
// Paquet 28 : après les travaux. L'historique du logement (tout ce qui a été fait chez ce client, à cette adresse),
// les garanties des travaux à partir de la facture, l'intervention sous garantie reliée à la facture d'origine,
// et la demande d'avis avec votre propre lien (Google ou autre). Rien n'est envoyé tout seul.
import { useEffect, useState } from "react";
import { Bouton, Formulaire, Texte } from "@/components/pro/ui";
import { partager } from "@/lib/partage";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { base, type ClientPro, type PropsPro, type Tableau } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";

const jourCourt = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
const plusAns = (iso: string, n: number) => { const d = new Date(iso.length === 10 ? `${iso}T12:00` : iso); d.setFullYear(d.getFullYear() + n); return d.toLocaleDateString("sv-SE"); };
const auj = () => new Date().toLocaleDateString("sv-SE");
const meme = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase().replace(/\s+/g, " ") === b.trim().toLowerCase().replace(/\s+/g, " ");

interface Ligne { quand: string; texte: string; detail?: string }

/** Tout ce qui a été fait pour ce client, du plus récent au plus ancien. */
type Passage = { jour: string; heure: string; detail: string; fait: string | null; note: string };
export function historique(t: Tableau, c: ClientPro, passages: Passage[] = []): Ligne[] {
  const l: Ligne[] = [];
  for (const v of (t.ventes ?? []).filter((x) => x.statut !== "brouillon" && x.emis && (x.client_id === c.id || (!x.client_id && meme(x.client.adresse, c.adresse) && !!c.adresse))))
    l.push({ quand: v.emis!, texte: `${v.type === "facture" ? T("Facture") : v.type === "avoir" ? T("Avoir") : T("Devis")} ${v.numero ?? ""}`.trim(), detail: [v.objet, argent(v.ht ?? 0)].filter(Boolean).join(" · ") });
  for (const p of t.projets.filter((x) => x.client === c.id || meme(x.adresse, c.adresse))) l.push({ quand: p.cree ?? "", texte: T("Chantier : {a}", { a: p.nom }), detail: p.adresse || undefined });
  for (const m of passages) l.push({ quand: m.jour, texte: m.fait ? T("Intervention faite") : T("Intervention prévue"), detail: [m.heure, m.detail, m.note].filter(Boolean).join(" · ") || undefined });
  for (const x of (t.contrats_entretien ?? []).filter((y) => y.client === c.id && y.fait)) l.push({ quand: x.fait!, texte: T("Entretien fait"), detail: x.libelle || undefined });
  for (const e of (t.equipements ?? []).filter((y) => y.client === c.id && y.pose)) l.push({ quand: e.pose!, texte: T("Appareil posé"), detail: [e.modele, e.emplacement].filter(Boolean).join(" · ") || undefined });
  return l.filter((x) => x.quand).sort((a, b) => b.quand.localeCompare(a.quand));
}

/** Les garanties des travaux du bâtiment, comptées depuis la date de la facture. */
export function garanties(emis: string): [string, string][] {
  return [["Parfait achèvement (1 an)", plusAns(emis, 1)], ["Bon fonctionnement (2 ans)", plusAns(emis, 2)], ["Décennale (10 ans)", plusAns(emis, 10)]];
}

export function ApresTravaux({ t, faire, c }: { t: Tableau; faire: PropsPro["faire"]; c: ClientPro }) {
  const [ouvert, setOuvert] = useState(false);
  const [garantie, setGarantie] = useState("");
  const [jour, setJour] = useState("");
  const [quoi, setQuoi] = useState("");
  const [demandes, setDemandes] = useStocke<Record<string, string>>("avis-demandes", {});
  const [passages, setPassages] = useState<Passage[]>([]);
  useEffect(() => { if (ouvert) base<Passage[]>("historique_client", { p_client: c.id }).then(setPassages, () => setPassages([])); }, [ouvert, c.id, t]);
  const h = historique(t, c, passages);
  const factures = (t.ventes ?? []).filter((v) => v.type === "facture" && v.statut !== "brouillon" && v.emis && v.client_id === c.id);
  const btp = t.structure.secteur === "Artisan ou BTP";
  const lienAvis = t.facturation?.avis;
  const entreprise = t.facturation?.raison || t.structure.nom;
  if (h.length === 0 && factures.length === 0 && !(t.missions ?? []).some((m) => m.client === c.id)) return null;
  return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="flex min-h-11 w-full items-center justify-between gap-2 text-start font-semibold">
        <span>{T("Historique et garanties")}</span><span aria-hidden="true">{ouvert ? "−" : "+"}</span>
      </button>
      {ouvert && (
        <>
          <ol className="space-y-1 border-s-2 border-trait ps-3">
            {h.slice(0, 40).map((x, i) => (
              <li key={i}><span className="text-sm text-gris">{jourCourt(x.quand)}</span> · <span className="font-semibold">{x.texte}</span>{x.detail ? <span className="block text-sm wrap-anywhere">{x.detail}</span> : null}</li>
            ))}
          </ol>
          {factures.map((v) => {
            const g = btp ? garanties(v.emis!) : [];
            const enCours = g.filter(([, fin]) => fin >= auj());
            return (
              <div key={v.id} className="space-y-2 rounded-lg bg-white p-3">
                <p className="font-semibold">{T("Facture")} {v.numero} · {jourCourt(v.emis!)}{v.objet ? ` · ${v.objet}` : ""}</p>
                {btp && (enCours.length > 0
                  ? <ul className="text-sm">{enCours.map(([n, fin]) => <li key={n}>{T("{a} : jusqu'au {b}", { a: T(n), b: jourCourt(fin) })}</li>)}</ul>
                  : <p className="text-sm text-gris">{T("Plus aucune garantie en cours.")}</p>)}
                {garantie === v.id ? (
                  <Formulaire bouton={T("Mettre au planning")} annuler={() => setGarantie("")} envoyer={async () => {
                    if (!jour) return T("Choisissez le jour.");
                    if (quoi.trim().length < 2) return T("Écrivez le problème.");
                    const detail = `${T("Sous garantie, facture {a} du {b}", { a: v.numero ?? "", b: jourCourt(v.emis!) })} : ${quoi.trim()}`;
                    if (await faire("rdv", { p_structure: t.structure.id, p_jour: jour, p_membre: null, p_vehicule: null, p_titre: c.nom, p_adresse: c.adresse, p_detail: detail.slice(0, 500), p_heure: "", p_ordre: 0, p_client: c.id }, T("Intervention sous garantie mise au planning."))) { setGarantie(""); setQuoi(""); setJour(""); }
                  }}>
                    <Texte nom={T("Jour")} type="date" min={auj()} valeur={jour} changer={setJour} />
                    <Texte nom={T("Le problème")} valeur={quoi} changer={setQuoi} maxLength={300} />
                  </Formulaire>
                ) : (
                  <Bouton style="clair" onClick={() => setGarantie(v.id)}>{T("Intervention sous garantie")}</Bouton>
                )}
              </div>
            );
          })}
          {factures.length > 0 && (lienAvis ? (
            <div className="space-y-1">
              <Bouton style="clair" onClick={async () => {
                await partager([T("Bonjour {a},", { a: c.nom }), T("Merci pour votre confiance."), T("Si vous êtes satisfait, un avis nous aide beaucoup :"), lienAvis, entreprise].join("\n"));
                setDemandes({ ...demandes, [c.id]: auj() });
              }}>{T("Demander un avis au client")}</Bouton>
              {demandes[c.id] && <p className="text-sm text-gris">{T("Avis déjà demandé le {a}.", { a: jourCourt(demandes[c.id]) })}</p>}
            </div>
          ) : <p className="text-sm text-gris">{T("Pour demander un avis, ajoutez votre lien d'avis (Google ou autre) dans Devis, « Modifier mes informations de facturation ».")}</p>)}
        </>
      )}
    </div>
  );
}
