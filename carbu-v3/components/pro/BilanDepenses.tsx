"use client";
// Bilan des dépenses en PDF, pour le comptable : par semaine ou par mois, pour toute l'entreprise ou un salarié.
import { useState } from "react";
import { Bloc, Bouton, Choix } from "@/components/pro/ui";
import { type DocumentDessin, partagerFichier, versPdf } from "@/lib/dessin-document";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { FRAIS, type PropsPro } from "@/lib/pro";

const iso = (d: Date) => d.toLocaleDateString("sv-SE");
/** Lundi de la semaine, et premier jour du mois, en heure locale. */
function debut(p: "semaine" | "mois", decalage: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  if (p === "mois") { d.setDate(1); d.setMonth(d.getMonth() - decalage); return d; }
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7 * decalage);
  return d;
}
function fin(p: "semaine" | "mois", d: Date) {
  const f = new Date(d);
  if (p === "mois") f.setMonth(f.getMonth() + 1); else f.setDate(f.getDate() + 7);
  return f;
}

export function BilanDepenses({ t }: PropsPro) {
  const [periode, setPeriode] = useState<"semaine" | "mois">("mois");
  const [quand, setQuand] = useState("0");
  const [qui, setQui] = useState("");
  const [etat, setEtat] = useState("");
  const d0 = debut(periode, Number(quand)), d1 = fin(periode, d0);
  const dedans = (x: string) => x >= iso(d0) && x < iso(d1);
  const personnes = [...new Set([...t.tickets.map((x) => x.nom), ...t.frais.map((x) => x.nom)])].sort();
  const lignes = [
    ...t.tickets.filter((x) => dedans(x.quand.slice(0, 10)) && (!qui || x.nom === qui)).map((x) => ({ quand: x.quand, nom: x.nom, type: T("Carburant"), detail: [x.plaque, x.station, x.projet].filter(Boolean).join(", "), montant: x.montant, tva: null as number | null })),
    ...t.frais.filter((x) => dedans(x.quand.slice(0, 10)) && (!qui || x.nom === qui)).map((x) => ({ quand: x.quand, nom: x.nom, type: FRAIS[x.type] ?? x.type, detail: [x.detail, x.plaque, x.convives && T("Pour : {a}", { a: x.convives }), x.projet].filter(Boolean).join(", "), montant: x.montant, tva: x.tva })),
  ].sort((a, b) => a.quand.localeCompare(b.quand));
  const total = lignes.reduce((s, l) => s + l.montant, 0);
  const parType = [...lignes.reduce((m, l) => m.set(l.type, (m.get(l.type) ?? 0) + l.montant), new Map<string, number>())];
  const libellePeriode = periode === "mois"
    ? d0.toLocaleDateString(locale(), { month: "long", year: "numeric" })
    : T("Semaine du {a} au {b}", { a: d0.toLocaleDateString(locale()), b: new Date(d1.getTime() - 86_400_000).toLocaleDateString(locale()) });
  const pdf = async () => {
    setEtat(T("Un instant…"));
    try {
      const d: DocumentDessin = {
        logo: t.facturation?.logo || undefined,
        vendeur: [t.facturation?.raison || t.structure.nom],
        client: [],
        titre: T("Bilan des dépenses"),
        infos: [{ texte: libellePeriode, gras: true }, { texte: qui ? T("Salarié : {a}", { a: qui }) : T("Toute l'entreprise") }, { texte: T("{a} dépenses", { a: lignes.length }) }],
        entetes: [T("Date"), T("Qui"), T("Type"), T("Montant")],
        lignes: lignes.map((l) => [`${new Date(l.quand).toLocaleDateString(locale())}${l.detail ? `\n${l.detail}` : ""}`, l.nom, l.type, argent(l.montant)]),
        totaux: [...parType.map(([k, v]) => ({ libelle: k, valeur: argent(v) })), { libelle: T("Total"), valeur: argent(total), gras: true }],
        mentions: [{ texte: T("Montants payés, taxes comprises. Les justificatifs sont dans l'application.") }],
        rtl: document.documentElement.dir === "rtl",
      };
      const nom = `depenses-${iso(d0)}${qui ? `-${qui.normalize("NFD").replace(/[^\w]+/g, "-")}` : ""}.pdf`;
      const ok = await partagerFichier(nom, await versPdf(d), T("Bilan des dépenses"));
      setEtat(ok ? "" : T("Votre téléphone ne peut pas partager ce fichier : il est enregistré. Envoyez-le depuis vos fichiers."));
    } catch {
      setEtat(T("Le fichier n'a pas pu être créé. Réessayez."));
    }
  };
  return (
    <Bloc titre={T("Bilan des dépenses (PDF)")} range>
      <div className="grid grid-cols-2 gap-2">
        <Choix nom={T("Période")} valeur={periode} changer={(x) => { setPeriode(x as "semaine" | "mois"); setQuand("0"); }} options={[["mois", T("Par mois")], ["semaine", T("Par semaine")]]} />
        <Choix nom={T("Laquelle ?")} valeur={quand} changer={setQuand} options={[0, 1, 2, 3, 4, 5].map((i) => [String(i), i === 0 ? (periode === "mois" ? T("Ce mois-ci") : T("Cette semaine")) : i === 1 ? (periode === "mois" ? T("Le mois dernier") : T("La semaine dernière")) : debut(periode, i).toLocaleDateString(locale(), periode === "mois" ? { month: "long", year: "numeric" } : { day: "numeric", month: "short" })])} />
      </div>
      <Choix nom={T("Pour qui ?")} valeur={qui} changer={setQui} vide={T("Toute l'entreprise")} options={personnes.map((n) => [n, n])} />
      <p className="font-semibold">{libellePeriode} : {T("{a} dépenses", { a: lignes.length })}, {argent(total)}</p>
      <Bouton onClick={pdf}>{T("Créer le PDF")}</Bouton>
      {etat && <p role="status" className="font-semibold">{etat}</p>}
    </Bloc>
  );
}
