"use client";
// Paquet 48 : la comptabilité sur demande. On choisit la période (du jour à l'année, ou d'une date à une autre),
// ce qu'on veut voir (recettes, dépenses, TVA, résultat…) et comment c'est regroupé (une par une, par jour, par mois…).
// Le rapport est calculé seulement quand on le demande, puis s'affiche, s'imprime ou part en tableur. Rien n'est envoyé.
import { useState } from "react";
import { Bloc, Bouton, Choix, Texte } from "@/components/pro/ui";
import { Coche } from "@/components/pro/Accueil";
import { telecharger, versTableur } from "@/lib/export-pro";
import { locale, serveur as S, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { base, FRAIS, type Tableau } from "@/lib/pro";
import { texteMode } from "@/components/pro/Ventes";
import { useStocke } from "@/lib/stockage";

interface Donnees {
  ventes: { id: string; type: "facture" | "avoir"; numero: string; le: string; client: string | null; client_id: string | null; objet: string; ht: number; tva: number; ttc: number; statut: string; echeance: string | null; mode: string | null; acompte: string | null; projet: string | null }[];
  devis: { id: string; numero: string; le: string; client: string | null; ht: number; ttc: number; statut: string; accepte: string | null }[];
  carburant: { id: string; le: string; montant: number; litres: number; taux: number | null; recup: number; carburant: string; station: string; numero: string | null; plaque: string | null; membre: string | null; projet: string | null }[];
  frais: { id: string; le: string; type: string; montant: number; tva: number | null; detail: string; numero: string | null; plaque: string | null; membre: string | null; projet: string | null }[];
  avances: { id: string; le: string; montant: number; detail: string; membre: string | null }[];
}
/** Une ligne du rapport : recette (+) ou dépense (−). */
interface Mouvement { le: string; sens: 1 | -1; famille: string; libelle: string; qui: string; ht: number; tva: number; ttc: number; client: string; chantier: string; salarie: string; vehicule: string; mode: string; payee: boolean }

const iso = (d: Date) => d.toLocaleDateString("sv-SE");
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Les périodes toutes prêtes : [code, libellé, du, au]. */
export function periodes(maintenant = new Date()): [string, string, string, string][] {
  const j = (n: number) => { const d = new Date(maintenant); d.setDate(d.getDate() + n); return iso(d); };
  const lundi = new Date(maintenant); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7));
  const lu = (n: number) => { const d = new Date(lundi); d.setDate(d.getDate() + n); return iso(d); };
  const an = maintenant.getFullYear(), mo = maintenant.getMonth(), tri = Math.floor(mo / 3);
  const mois = (a: number, m: number) => [iso(new Date(a, m, 1, 12)), iso(new Date(a, m + 1, 0, 12))];
  return [
    ["jour", "Aujourd'hui", j(0), j(0)],
    ["hier", "Hier", j(-1), j(-1)],
    ["semaine", "Cette semaine", lu(0), lu(6)],
    ["semaine-1", "La semaine dernière", lu(-7), lu(-1)],
    ["7j", "Les 7 derniers jours", j(-6), j(0)],
    ["mois", "Ce mois-ci", ...mois(an, mo)] as [string, string, string, string],
    ["mois-1", "Le mois dernier", ...mois(an, mo - 1)] as [string, string, string, string],
    ["30j", "Les 30 derniers jours", j(-29), j(0)],
    ["trimestre", "Ce trimestre", iso(new Date(an, tri * 3, 1, 12)), iso(new Date(an, tri * 3 + 3, 0, 12))],
    ["trimestre-1", "Le trimestre dernier", iso(new Date(an, tri * 3 - 3, 1, 12)), iso(new Date(an, tri * 3, 0, 12))],
    ["an", "Cette année", `${an}-01-01`, `${an}-12-31`],
    ["debut-an", "Depuis le 1er janvier", `${an}-01-01`, j(0)],
    ["an-1", "L'année dernière", `${an - 1}-01-01`, `${an - 1}-12-31`],
    ["12m", "Les 12 derniers mois", iso(new Date(an, mo - 11, 1, 12)), j(0)],
    ["libre", "D'une date à une autre", "", ""],
  ];
}

const CONTENUS: [string, string][] = [
  ["recettes", "Factures (recettes)"], ["avoirs", "Avoirs"], ["carburant", "Carburant"], ["frais", "Autres dépenses (péage, repas, matériel…)"],
  ["avances", "Avances aux salariés"], ["devis", "Devis envoyés et signés"], ["tva", "TVA : facturée, récupérable, à payer"], ["resultat", "Résultat : recettes moins dépenses"],
  ["impayees", "Factures en retard de paiement"], ["moyenne", "Moyennes (par jour, par facture)"],
];
const GROUPES: [string, string][] = [
  ["detail", "Une par une"], ["jour", "Par jour"], ["semaine", "Par semaine"], ["mois", "Par mois"], ["trimestre", "Par trimestre"], ["an", "Par année"],
  ["famille", "Par sorte (factures, carburant, péage…)"], ["client", "Par client"], ["chantier", "Par chantier"], ["salarie", "Par salarié"], ["vehicule", "Par véhicule"],
  ["mode", "Par mode de paiement"], ["total", "Tout regroupé (un seul total)"],
];

export function mouvements(d: Donnees, t: Tableau): Mouvement[] {
  const chantier = (id: string | null) => (id ? t.projets.find((p) => p.id === id)?.nom ?? "" : "");
  const auj = iso(new Date());
  const l: Mouvement[] = [];
  for (const v of d.ventes) {
    const s = v.type === "avoir" ? -1 : 1;
    l.push({ le: v.le.slice(0, 10), sens: 1, famille: v.type === "avoir" ? "Avoirs" : "Factures", libelle: `${v.type === "avoir" ? T("Avoir") : T("Facture")} ${v.numero}${v.objet ? ` · ${v.objet}` : ""}`, qui: v.client ?? "",
      ht: s * Math.abs(v.ht), tva: s * Math.abs(v.tva), ttc: s * Math.abs(v.ttc), client: v.client ?? "", chantier: chantier(v.projet), salarie: "", vehicule: "", mode: v.mode ? texteMode(v.mode) : "", payee: v.type === "avoir" || v.statut !== "emis" || !v.echeance || v.echeance >= auj });
  }
  for (const c of d.carburant) {
    const taux = c.taux ?? 20, tva = r2((c.montant * taux) / (100 + taux));
    l.push({ le: c.le.slice(0, 10), sens: -1, famille: "Carburant", libelle: [T("Plein"), c.carburant, c.station, c.litres ? `${c.litres.toLocaleString(locale())} L` : ""].filter(Boolean).join(" · "), qui: c.membre ?? "",
      ht: r2(c.montant - tva), tva: r2((tva * c.recup) / 100), ttc: c.montant, client: "", chantier: chantier(c.projet), salarie: c.membre ?? "", vehicule: c.plaque ?? "", mode: "", payee: true });
  }
  for (const f of d.frais) {
    const tva = f.tva ?? 0;
    l.push({ le: f.le.slice(0, 10), sens: -1, famille: FRAIS[f.type] ?? f.type, libelle: [FRAIS[f.type] ?? f.type, f.detail].filter(Boolean).join(" · "), qui: f.membre ?? "",
      ht: r2(f.montant - tva), tva, ttc: f.montant, client: "", chantier: chantier(f.projet), salarie: f.membre ?? "", vehicule: f.plaque ?? "", mode: "", payee: true });
  }
  return l.sort((a, b) => a.le.localeCompare(b.le));
}

function cle(m: Mouvement, g: string): string {
  const d = new Date(`${m.le}T12:00`);
  if (g === "jour") return d.toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  if (g === "semaine") { const l = new Date(d); l.setDate(l.getDate() - ((l.getDay() + 6) % 7)); return T("Semaine du {a}", { a: l.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }) }); }
  if (g === "mois") return d.toLocaleDateString(locale(), { month: "long", year: "numeric" });
  if (g === "trimestre") return T("Trimestre {a} de {b}", { a: Math.floor(d.getMonth() / 3) + 1, b: d.getFullYear() });
  if (g === "an") return String(d.getFullYear());
  if (g === "famille") return T(m.famille);
  if (g === "client") return m.client || (m.sens < 0 ? T("Dépenses") : T("Client sans nom"));
  if (g === "chantier") return m.chantier || T("Sans chantier");
  if (g === "salarie") return m.salarie || (m.sens > 0 ? T("Recettes") : T("Sans salarié"));
  if (g === "vehicule") return m.vehicule || T("Sans véhicule");
  if (g === "mode") return m.mode || (m.sens < 0 ? T("Dépenses") : T("Mode non écrit"));
  return T("Total");
}

export function Comptabilite({ t }: { t: Tableau }) {
  const P = periodes();
  const [periode, setPeriode] = useState("mois");
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [contenus, setContenus] = useState<string[]>(["recettes", "avoirs", "carburant", "frais", "tva", "resultat"]);
  const [groupe, setGroupe] = useState("mois");
  const [d, setD] = useState<Donnees | null>(null);
  const [payees] = useStocke<string[]>("pro-payees", []);
  const [vu, setVu] = useState<{ du: string; au: string } | null>(null);
  const [etat, setEtat] = useState("");
  const choisie = P.find(([c]) => c === periode)!;
  const [pdu, pau] = periode === "libre" ? [du, au] : [choisie[2], choisie[3]];
  const a = (c: string) => contenus.includes(c);
  const faire = async () => {
    if (!pdu || !pau || pau < pdu) return setEtat(T("Choisissez les deux dates, la deuxième après la première."));
    setEtat(T("Un instant…"));
    try { setD(await base<Donnees>("compta", { p_structure: t.structure.id, p_du: pdu, p_au: pau })); setVu({ du: pdu, au: pau }); setEtat(""); }
    catch (e) { setEtat(e instanceof Error ? S(e.message) : T("L'action n'a pas abouti. Réessayez.")); }
  };
  const jourCourt = (x: string) => new Date(`${x}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });

  let rapport: React.ReactNode = null, csv: () => void = () => {};
  if (d && vu) {
    const tous = mouvements(d, t).filter((m) => (m.famille === "Factures" ? a("recettes") : m.famille === "Avoirs" ? a("avoirs") : m.famille === "Carburant" ? a("carburant") : a("frais")));
    const rec = tous.filter((m) => m.sens > 0), dep = tous.filter((m) => m.sens < 0);
    const somme = (l: Mouvement[], k: "ht" | "tva" | "ttc") => r2(l.reduce((s, m) => s + m[k], 0));
    const groupes = new Map<string, Mouvement[]>();
    for (const m of tous) { const k = cle(m, groupe); groupes.set(k, [...(groupes.get(k) ?? []), m]); }
    const jours = Math.max(1, Math.round((Date.parse(vu.au) - Date.parse(vu.du)) / 86_400_000) + 1);
    const nbFact = d.ventes.filter((v) => v.type === "facture").length;
    const auj = iso(new Date());
    const impayees = d.ventes.filter((v) => v.type === "facture" && v.statut === "emis" && v.echeance && v.echeance < auj && !payees.includes(v.id));
    const ligne = (nom: string, val: string, fort = false, rouge = false) => (
      <p key={nom} className={`flex justify-between gap-3 ${fort ? "text-lg font-extrabold" : ""} ${rouge ? "text-perte" : ""}`}><span>{nom}</span><span className="shrink-0">{val}</span></p>
    );
    csv = () => telecharger(`comptabilite-${vu.du}-${vu.au}.csv`, versTableur([T("Date"), T("Sorte"), T("Libellé"), T("Client ou salarié"), T("Chantier"), T("Véhicule"), T("Mode de paiement"), T("HT"), T("TVA"), T("TTC")],
      tous.map((m) => [m.le, T(m.famille), m.libelle, m.qui, m.chantier, m.vehicule, m.mode, m.sens * m.ht, m.sens * m.tva, m.sens * m.ttc])));
    rapport = (
      <div className="space-y-4" id="rapport-compta">
        <h3 className="text-lg font-extrabold">{T("Comptabilité du {a} au {b}", { a: jourCourt(vu.du), b: jourCourt(vu.au) })}</h3>
        <div className="space-y-1 rounded-lg bg-brume p-3">
          {(a("recettes") || a("avoirs")) && ligne(T("Recettes HT"), argent(somme(rec, "ht")))}
          {(a("carburant") || a("frais")) && ligne(T("Dépenses HT"), argent(somme(dep, "ht")))}
          {a("resultat") && ligne(T("Résultat HT (recettes moins dépenses)"), argent(r2(somme(rec, "ht") - somme(dep, "ht"))), true, somme(rec, "ht") < somme(dep, "ht"))}
          {a("tva") && <>
            {ligne(T("TVA facturée aux clients"), argent(somme(rec, "tva")))}
            {ligne(T("TVA récupérable sur les dépenses"), argent(somme(dep, "tva")))}
            {ligne(T("TVA à payer (estimation)"), argent(r2(somme(rec, "tva") - somme(dep, "tva"))), true)}
          </>}
          {a("avances") && ligne(T("Avances versées aux salariés"), argent(r2(d.avances.reduce((s, x) => s + Number(x.montant), 0))))}
          {a("devis") && ligne(T("Devis envoyés"), T("{a} · {b} HT", { a: d.devis.length, b: argent(r2(d.devis.reduce((s, x) => s + Number(x.ht), 0))) }))}
          {a("devis") && ligne(T("Devis signés"), String(d.devis.filter((x) => x.statut === "accepte").length))}
          {a("impayees") && ligne(T("Factures en retard de paiement"), T("{a} · {b} TTC", { a: impayees.length, b: argent(r2(impayees.reduce((s, x) => s + Number(x.ttc), 0))) }), false, impayees.length > 0)}
          {a("moyenne") && ligne(T("Recettes HT par jour"), argent(r2(somme(rec, "ht") / jours)))}
          {a("moyenne") && nbFact > 0 && ligne(T("Montant moyen d'une facture HT"), argent(r2(somme(rec.filter((m) => m.famille === "Factures"), "ht") / nbFact)))}
        </div>
        {tous.length === 0 ? <p className="text-gris">{T("Rien sur cette période.")}</p> : groupe === "detail" ? (
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white text-sm">
            {tous.map((m, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 px-3 py-2">
                <span className="min-w-0 wrap-anywhere"><span className="text-gris">{new Date(`${m.le}T12:00`).toLocaleDateString(locale())}</span> · {m.libelle}{m.qui ? ` · ${m.qui}` : ""}</span>
                <span className={`shrink-0 font-semibold ${m.sens < 0 ? "text-perte" : ""}`}>{m.sens < 0 ? "− " : ""}{argent(m.ttc)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="border-b-2 border-asphalte text-start"><th className="py-1 text-start">{T(GROUPES.find(([g]) => g === groupe)![1])}</th><th className="py-1 text-end">{T("Recettes HT")}</th><th className="py-1 text-end">{T("Dépenses HT")}</th><th className="py-1 text-end">{T("Reste")}</th></tr></thead>
            <tbody>
              {[...groupes].map(([k, l]) => {
                const re = somme(l.filter((m) => m.sens > 0), "ht"), de = somme(l.filter((m) => m.sens < 0), "ht");
                return <tr key={k} className="border-b border-trait"><td className="py-1 pe-2 wrap-anywhere">{k}</td><td className="py-1 text-end">{argent(re)}</td><td className="py-1 text-end">{argent(de)}</td><td className={`py-1 text-end font-semibold ${re - de < 0 ? "text-perte" : ""}`}>{argent(r2(re - de))}</td></tr>;
              })}
            </tbody>
          </table>
        )}
        {a("avances") && d.avances.length > 0 && (
          <div className="space-y-1 text-sm">
            <p className="font-semibold">{T("Avances aux salariés")}</p>
            {d.avances.map((x) => <p key={x.id} className="flex justify-between gap-3"><span>{new Date(`${x.le}T12:00`).toLocaleDateString(locale())} · {x.membre ?? ""}{x.detail ? ` · ${x.detail}` : ""}</span><span>{argent(Number(x.montant))}</span></p>)}
          </div>
        )}
        <p className="text-xs text-gris">{T("Calculé à partir des factures, avoirs, tickets et frais enregistrés. La TVA à payer est une estimation : vérifiez avec votre comptable.")}</p>
      </div>
    );
  }

  return (
    <Bloc titre={T("Comptabilité")} range>
      <p className="text-sm text-gris">{T("Choisissez la période, ce que vous voulez voir et comment le regrouper, puis touchez « Faire le rapport ».")}</p>
      <Choix nom={T("Période")} valeur={periode} changer={(x) => { setPeriode(x); setD(null); }} options={P.map(([c, n, x, y]) => [c, c === "libre" ? T(n) : `${T(n)} (${x === y ? x.split("-").reverse().join("/") : `${x.split("-").reverse().join("/")} → ${y.split("-").reverse().join("/")}`})`])} />
      {periode === "libre" && (
        <div className="grid grid-cols-2 gap-2">
          <Texte nom={T("Du")} type="date" valeur={du} changer={setDu} />
          <Texte nom={T("Au")} type="date" valeur={au} changer={setAu} />
        </div>
      )}
      <fieldset className="space-y-1">
        <legend className="font-semibold">{T("Ce que vous voulez voir")}</legend>
        {CONTENUS.map(([c, n]) => <Coche key={c} coche={a(c)} changer={(b) => setContenus(b ? [...contenus, c] : contenus.filter((x) => x !== c))}>{T(n)}</Coche>)}
        <div className="flex gap-4">
          <button type="button" onClick={() => setContenus(CONTENUS.map(([c]) => c))} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Tout cocher")}</button>
          <button type="button" onClick={() => setContenus([])} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Tout décocher")}</button>
        </div>
      </fieldset>
      <Choix nom={T("Regrouper")} valeur={groupe} changer={setGroupe} options={GROUPES.map(([g, n]) => [g, T(n)])} />
      <Bouton onClick={faire}>{T("Faire le rapport")}</Bouton>
      {etat && <p role="status" className="font-semibold">{etat}</p>}
      {rapport}
      {d && (
        <div className="grid grid-cols-2 gap-2 print:hidden">
          <Bouton style="clair" onClick={csv}>{T("Télécharger pour Excel (CSV)")}</Bouton>
          <Bouton style="clair" onClick={() => window.print()}>{T("Imprimer ou PDF")}</Bouton>
        </div>
      )}
    </Bloc>
  );
}
