"use client";
// Bilan de l'année : carburant, autres frais et entretien dans un seul total. Chargé seulement à la demande.
import { useState } from "react";
import { createPortal } from "react-dom";
import Partager from "@/components/Partager";
import { Bloc, Bouton, carte, Choix } from "@/components/pro/ui";
import config from "@/data/config.json";
import { telecharger, versTableur } from "@/lib/export-pro";
import { locale, serveur as S, t as T } from "@/lib/langue";
import { argent, monnaie } from "@/lib/monnaie-pro";
import { fichierTexte, partagerFichiers } from "@/lib/partage";
import { base, type PropsPro } from "@/lib/pro";
import { CV, type Perso } from "@/components/pro/FraisPerso";
import { CRITAIR } from "@/components/pro/InfosVehicule";
import { parPersonne } from "@/lib/ik";

export interface LigneAn {
  mois: string;
  plaque: string;
  nom: string;
  genre: string; // carburant, entretien, ou le type du frais (« garage » compte en entretien)
  nombre: number;
  montant: number;
  tva: number;
  recuperable: number;
  litres: number;
  kwh: number;
}
interface Somme {
  carburant: number;
  frais: number;
  entretien: number;
  total: number;
  recuperable: number;
  tvaFactures: number;
  litres: number;
  kwh: number;
  nombre: number;
}

const c2 = (n: number) => Math.round(n * 100) / 100;

export function somme(lignes: LigneAn[]): Somme {
  const s: Somme = { carburant: 0, frais: 0, entretien: 0, total: 0, recuperable: 0, tvaFactures: 0, litres: 0, kwh: 0, nombre: 0 };
  for (const l of lignes) {
    const poste = l.genre === "carburant" || l.genre === "recharge" ? "carburant" : l.genre === "entretien" || l.genre === "garage" ? "entretien" : "frais";
    s[poste] += l.montant;
    s.total += l.montant;
    s.recuperable += l.recuperable;
    if (poste !== "carburant") s.tvaFactures += l.tva;
    s.litres += l.litres;
    s.kwh += l.kwh;
    s.nombre += l.nombre;
  }
  for (const k of Object.keys(s) as (keyof Somme)[]) s[k] = c2(s[k]);
  return s;
}

/** Les 12 mois, puis les véhicules du plus cher au moins cher. */
export function bilan(lignes: LigneAn[], annee: number) {
  const de = (a: number) => lignes.filter((l) => l.mois.startsWith(`${a}-`));
  const ici = de(annee);
  const mois = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}`).map((m) => ({ nom: m, ...somme(ici.filter((l) => l.mois === m)) }));
  const parPlaque = new Map<string, LigneAn[]>();
  for (const l of ici) parPlaque.set(l.plaque, [...(parPlaque.get(l.plaque) ?? []), l]);
  const vehicules = [...parPlaque].map(([plaque, l]) => ({ nom: [l[0].nom, plaque].filter(Boolean).join(", "), ...somme(l) })).sort((a, b) => b.total - a.total);
  return { mois, vehicules, total: somme(ici), avant: de(annee - 1) };
}

const nomDuMois = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString(locale(), { month: "long" });

type Rang = { nom: string } & Somme;

function Tableau({ titre, lignes, total, avecTva, papier }: { titre: string; lignes: Rang[]; total: Somme; avecTva: boolean; papier?: boolean }) {
  const c = "border-b border-trait py-1.5 pe-3 text-start align-top";
  const n = `${c} whitespace-nowrap tabular-nums`;
  const cases = (x: Somme) => [...(papier ? [] : [x.total]), x.carburant, x.frais, x.entretien, ...(papier ? [x.total] : []), ...(avecTva ? [x.recuperable] : [])];
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr>{[titre, ...(papier ? [] : [T("Total")]), T("Carburant"), T("Autres frais"), T("Entretien"), ...(papier ? [T("Total")] : []), ...(avecTva ? [T("TVA récupérable")] : [])].map((x) => <th key={x} className={`${c} border-b-2 border-asphalte font-semibold`}>{x}</th>)}</tr>
      </thead>
      <tbody>
        {lignes.map((l, i) => (
          <tr key={i} className="break-inside-avoid">
            <td className={`${c} font-semibold first-letter:uppercase`}>{l.nom}</td>
            {cases(l).map((x, j) => <td key={j} className={n}>{x > 0 ? argent(x) : ""}</td>)}
          </tr>
        ))}
        <tr className="break-inside-avoid font-extrabold">
          <td className={c}>{T("Total")}</td>
          {cases(total).map((x, j) => <td key={j} className={n}>{argent(x)}</td>)}
        </tr>
      </tbody>
    </table>
  );
}

function Annexes({ perso, ik, nomCv, energie, critair }: { perso: Perso; ik: ReturnType<typeof parPersonne>; nomCv: (cv: number) => string; energie: (u: NonNullable<Perso["usage"]>[number]) => string; critair: (c: string | null) => string }) {
  const c = "border-b border-trait py-1.5 pe-3 text-start align-top";
  const tab = (titre: string, entete: string[], lignes: (string | number | null)[][]) =>
    lignes.length > 0 && (
      <div className="break-inside-avoid">
        <h3 className="mt-4 font-semibold">{titre}</h3>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={titre}>
          <table className="w-full border-collapse">
            <thead><tr>{entete.map((x) => <th key={x} className={`${c} border-b-2 border-asphalte font-semibold`}>{x}</th>)}</tr></thead>
            <tbody>{lignes.map((l, i) => <tr key={i}>{l.map((x, j) => <td key={j} className={`${c} ${j ? "whitespace-nowrap tabular-nums" : ""}`}>{x ?? ""}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>
    );
  const km = (n: number | null) => (n === null ? "" : `${Number(n).toLocaleString(locale())} km`);
  return (
    <>
      {tab(T("Indemnités kilométriques"), [T("Personne"), T("Kilomètres"), T("Puissance fiscale"), T("Montant")], ik.map((x) => [x.nom, km(x.km), nomCv(x.cv) + (x.electrique ? `, ${T("électrique")}` : ""), argent(x.montant)]))}
      {tab(T("Kilomètres personnels"), [T("Personne"), T("Véhicule"), T("Kilomètres")], perso.perso.map((x) => [x.nom, x.plaque, km(x.km)]))}
      {perso.perso.length > 0 && <p className="text-sm text-gris">{T("L'usage personnel d'un véhicule de l'entreprise peut être un avantage en nature. Votre comptable vous dira comment le déclarer.")}</p>}
      {tab(T("Usage des véhicules (taxes annuelles)"), [T("Véhicule"), T("Énergie"), T("Vignette Crit'Air"), T("Jours d'utilisation"), T("Kilomètres")], (perso.usage ?? []).map((u) => [[u.nom, u.plaque].filter(Boolean).join(", "), energie(u), critair(u.critair), u.jours, km(u.km)]))}
      {(perso.usage ?? []).length > 0 && <p className="text-sm text-gris">{T("Pour préparer les taxes annuelles sur les véhicules de l'entreprise. Le calcul dépend du type de véhicule et de ses émissions : votre comptable le fait avec ces informations.")}</p>}
    </>
  );
}

export default function BilanAnnee({ t }: PropsPro) {
  const cetteAnnee = new Date().getFullYear();
  const [annee, setAnnee] = useState(cetteAnnee);
  const [d, setD] = useState<{ annee: number; premiere: number | null; lignes: LigneAn[]; perso: Perso | null } | null>(null);
  const [attente, setAttente] = useState(false);
  const [erreur, setErreur] = useState("");

  async function charger(a: number) {
    setAnnee(a);
    setAttente(true);
    setErreur("");
    try {
      const [r, perso] = await Promise.all([
        base<{ premiere: number | null; lignes: LigneAn[] }>("annee", { p_structure: t.structure.id, p_annee: a, p_fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" }),
        base<Perso>("perso", { p_structure: t.structure.id, p_annee: a }).catch(() => null),
      ]);
      setD({ annee: a, ...r, perso });
    } catch (e) {
      setD(null);
      setErreur((e as Error).message);
    }
    setAttente(false);
  }

  const b = d && bilan(d.lignes, d.annee);
  const avecTva = t.structure.tva !== 0 || (b?.total.recuperable ?? 0) > 0;
  // L'année en cours se compare aux mêmes mois de l'année d'avant, pas à une année entière.
  const enCours = d?.annee === cetteAnnee;
  const limite = String(new Date().getMonth() + 1).padStart(2, "0");
  const avant = b ? somme(b.avant.filter((l) => !enCours || l.mois.slice(5) <= limite)) : null;
  const ecart = b && avant && avant.total > 0 ? Math.round((b.total.total / avant.total - 1) * 100) : null;
  const lignesMois = b ? b.mois.filter((m) => !enCours || m.nom.slice(5) <= limite).map((m) => ({ ...m, nom: nomDuMois(m.nom) })) : [];
  const annees = d ? Array.from({ length: Math.max(1, cetteAnnee - Math.min(d.premiere ?? cetteAnnee, cetteAnnee) + 1) }, (_, i) => cetteAnnee - i) : [];

  function csv() {
    if (!b) return "";
    const suite = monnaie() === "EUR" ? [] : [monnaie()];
    const entete = [T("Mois"), T("Véhicule"), T("Carburant"), T("Litres"), "kWh", T("Autres frais"), T("Entretien"), T("Total"), ...(avecTva ? [T("TVA récupérable"), T("TVA des factures")] : []), ...(suite.length ? [T("Monnaie")] : [])];
    const rang = (m: string, v: string, s: Somme) => [m, v, s.carburant, s.litres, s.kwh, s.frais, s.entretien, s.total, ...(avecTva ? [s.recuperable, s.tvaFactures] : []), ...suite];
    const vide = entete.map(() => null);
    return versTableur(entete, [
      ...lignesMois.map((m) => rang(m.nom, T("Tous"), m)),
      rang(T("Total"), T("Tous"), b.total),
      vide,
      ...b.vehicules.map((v) => rang(T("Total"), v.nom, v)),
      ...autres(),
    ]);
  }
  // Pour le comptable : indemnités, kilomètres personnels et usage de chaque véhicule (taxes annuelles).
  const ik = d?.perso ? parPersonne(d.perso.ik) : [];
  const nomCv = (cv: number) => T(CV.find(([k]) => Number(k) === Math.max(3, Math.min(7, cv)))![1]);
  const energie = (u: NonNullable<Perso["usage"]>[number]) => [u.carburant, u.carburant2].filter(Boolean).map((c) => S(c!)).join(" + ");
  const critair = (c: string | null) => (c ? T(CRITAIR.find(([k]) => k === c)![1]) : "");
  const usage = d?.perso?.usage ?? [];
  const autres = () => {
    if (!d?.perso) return [];
    const vide = [null];
    return [
      vide,
      [T("Indemnités kilométriques"), T("Kilomètres"), T("Puissance fiscale"), T("Montant")],
      ...ik.map((x) => [x.nom, x.km, nomCv(x.cv) + (x.electrique ? `, ${T("électrique")}` : ""), x.montant]),
      vide,
      [T("Kilomètres personnels"), T("Véhicule"), T("Kilomètres")],
      ...d.perso.perso.map((x) => [x.nom, x.plaque, x.km]),
      vide,
      [T("Usage des véhicules (taxes annuelles)"), T("Énergie"), T("Vignette Crit'Air"), T("Jours d'utilisation"), T("Kilomètres")],
      ...usage.map((u) => [[u.nom, u.plaque].filter(Boolean).join(", "), energie(u), critair(u.critair), u.jours, u.km]),
    ];
  };
  const fichier = `${T("bilan")}-${d?.annee}.csv`;
  const phrases = b && (
    <>
      <p>{T("Carburant {a}, frais {b}, entretien {c}", { a: argent(b.total.carburant), b: argent(b.total.frais), c: argent(b.total.entretien) })}</p>
      {avecTva && <p>{T("TVA récupérable sur le carburant : {a}", { a: argent(b.total.recuperable) })}</p>}
      {avecTva && b.total.tvaFactures > 0 && <p>{T("TVA notée sur les factures (frais et entretien) : {a}", { a: argent(b.total.tvaFactures) })}</p>}
      {ecart !== null && (
        <p>
          {enCours ? T("Les mêmes mois, un an avant") : T("L'année d'avant")} : {argent(avant!.total)}{" "}
          <strong className={`font-semibold whitespace-nowrap ${ecart > 0 ? "text-perte" : "text-gain"}`}>({ecart > 0 ? "+" : ""}{ecart} %)</strong>
        </p>
      )}
    </>
  );
  const note = [T("Entretiens et réparations comptés au prix payé noté dans l'application."), T("À faire valider par votre comptable.")].filter(Boolean).join(" ");

  return (
    <Bloc titre={T("Bilan de l'année")} range>
      {!d && <p className="text-gris">{T("Carburant, frais et entretien des 12 mois, dans un seul total.")}</p>}
      {d && annees.length > 1 && <Choix nom={T("Année")} valeur={String(annee)} changer={(v) => charger(Number(v))} options={annees.map((a) => [String(a), String(a)])} />}
      {erreur && <p role="alert" className="text-perte">{S(erreur)}</p>}
      {attente && <p role="status">{T("Un instant…")}</p>}
      {!d && !attente && <Bouton onClick={() => charger(annee)}>{erreur ? T("Réessayer") : T("Voir le bilan de {a}", { a: annee })}</Bouton>}
      {b && !attente && b.total.nombre === 0 && <p>{T("Rien de noté en {a}.", { a: d!.annee })}</p>}
      {b && !attente && b.total.nombre > 0 && (
        <div className={carte}>
          <p className="text-lg">{d!.annee} : <strong className="font-extrabold">{argent(b.total.total)}</strong></p>
          {phrases}
          {[[T("Mois"), lignesMois], [T("Véhicule"), b.vehicules]].map(([titre, lignes]) => (
            <div key={titre as string} className="overflow-x-auto text-[0.95rem]" tabIndex={0} role="region" aria-label={titre as string}>
              <Tableau titre={titre as string} lignes={lignes as Rang[]} total={b.total} avecTva={avecTva} />
            </div>
          ))}
          {d!.perso && <Annexes perso={d!.perso} ik={ik} nomCv={nomCv} energie={energie} critair={critair} />}
          <p className="text-sm text-gris">{note}</p>
          <Bouton onClick={() => telecharger(fichier, csv())}>{T("Télécharger pour Excel (CSV)")}</Bouton>
          <Partager large nom={T("Envoyer au comptable")} faire={() => partagerFichiers([fichierTexte(fichier, csv())])} />
          <Bouton
            style="clair"
            onClick={() => {
              document.body.dataset.rapport = "annee";
              window.print();
            }}
          >
            {T("Bilan de l'année (PDF)")}
          </Bouton>
          <p className="text-sm text-gris">{T("Dans la fenêtre d'impression, choisissez « Enregistrer en PDF ».")}</p>
          {createPortal(
            <div className="rapport rapport-annee" aria-hidden="true">
              <p className="text-[20pt] font-extrabold">{t.structure.nom}</p>
              <p className="text-[14pt]">{T("Bilan de l'année")} {d!.annee}{enCours && `, ${new Date().toLocaleDateString(locale())}`}</p>
              <p className="mt-4 text-[14pt] font-extrabold">{argent(b.total.total)}</p>
              <div className="text-[11pt]">{phrases}</div>
              <div className="mt-5 text-[10pt]"><Tableau titre={T("Mois")} papier lignes={lignesMois} total={b.total} avecTva={avecTva} /></div>
              <div className="mt-6 text-[10pt]"><Tableau titre={T("Véhicule")} papier lignes={b.vehicules} total={b.total} avecTva={avecTva} /></div>
              {d!.perso && <div className="mt-6 text-[10pt]"><Annexes perso={d!.perso} ik={ik} nomCv={nomCv} energie={energie} critair={critair} /></div>}
              <p className="mt-6 text-[10pt]">{note} {new Date().toLocaleDateString(locale())}, {config.nom}</p>
            </div>,
            document.body,
          )}
        </div>
      )}
    </Bloc>
  );
}
