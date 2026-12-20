"use client";

import Tiroir from "@/components/Tiroir";
import { type FormEvent, useState } from "react";
import { locale, t } from "@/lib/langue";
import { usePays } from "@/lib/ou";
import { partager } from "@/lib/partage";
import { useStocke } from "@/lib/stockage";
import { deKm, tk, versKm } from "@/lib/unites";
import { lireNombre } from "@/lib/format";

export interface Pret {
  id: number;
  nom: string;
  debut: string; // AAAA-MM-JJTHH:MM, heure du téléphone
  fin: string; // vide tant que la voiture n'est pas rendue
  kmDebut: number | null;
  kmFin: number | null;
}
const AUCUN: Pret[] = [];
const MAX = 300;
const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";
const lien = "min-h-11 font-semibold text-route underline underline-offset-4";
const maintenant = () => new Date().toLocaleString("sv-SE").slice(0, 16).replace(" ", "T");
const enDate = (d: string) => new Date(d).toLocaleString(locale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const periode = (p: Pret) => (p.fin ? t("Du {a} au {b}", { a: enDate(p.debut), b: enDate(p.fin) }) : t("Depuis le {a}", { a: enDate(p.debut) }));
const enKm = (n: number) => tk("{n} km", { n: Math.round(deKm(n)).toLocaleString(locale()) });
const VIDE = { nom: "", debut: "", fin: "", kmDebut: "", kmFin: "" };
const champKm = (n: number | null) => (n === null ? "" : String(Math.round(deKm(n))));

/** Compteur facultatif : null si vide, NaN si illisible. */
function lireKm(s: string) {
  if (!s.trim()) return null;
  const n = lireNombre(s);
  return n >= 0 && n < 2_000_000 ? versKm(n) : NaN;
}

/** À qui la voiture a été prêtée, et quand : pour savoir qui conduisait le jour d'une amende. */
export default function Prets() {
  const [prets, setPrets] = useStocke<Pret[]>("prets", AUCUN);
  const [pays] = usePays();
  const [edite, setEdite] = useState<number | "neuf" | null>(null);
  const [f, setF] = useState(VIDE);
  const [erreur, setErreur] = useState("");
  const [amende, setAmende] = useState("");
  const [tout, setTout] = useState(false);

  const tries = [...prets].sort((a, b) => b.debut.localeCompare(a.debut));
  const ici = maintenant();
  const trouves = amende ? tries.filter((p) => p.debut <= amende && (!p.fin || amende <= p.fin)) : [];

  function ouvrir(p?: Pret) {
    setErreur("");
    setEdite(p ? p.id : "neuf");
    setF(p ? { nom: p.nom, debut: p.debut, fin: p.fin, kmDebut: champKm(p.kmDebut), kmFin: champKm(p.kmFin) } : { ...VIDE, debut: maintenant() });
  }

  function enregistrer(e: FormEvent) {
    e.preventDefault();
    const [a, b] = [lireKm(f.kmDebut), lireKm(f.kmFin)];
    const nouveau: Pret = { id: edite === "neuf" ? Date.now() : (edite as number), nom: f.nom.trim().slice(0, 60), debut: f.debut, fin: f.fin, kmDebut: a, kmFin: b };
    const refus = !nouveau.nom
      ? t("Écrivez le nom de la personne.")
      : !f.debut
        ? t("Indiquez la date.")
        : f.fin && f.fin <= f.debut
          ? t("Le retour doit être après le départ.")
          : Number.isNaN(a) || Number.isNaN(b) || (a !== null && b !== null && b < a)
            ? t("Vérifiez les nombres.")
            : prets.some((p) => p.id !== nouveau.id && p.debut < (nouveau.fin || "9") && nouveau.debut < (p.fin || "9"))
              ? t("La voiture est déjà prêtée à ces dates. Notez d'abord le retour.")
              : "";
    setErreur(refus);
    if (refus) return;
    setPrets([...prets.filter((p) => p.id !== nouveau.id), nouveau].slice(-MAX));
    setEdite(null);
  }

  const formulaire = (
    <form onSubmit={enregistrer} noValidate className="mt-3 space-y-3 rounded-lg border border-trait bg-white p-4">
      <label className="block">{t("Prêtée à")}<input className={champ} autoComplete="off" maxLength={60} value={f.nom} onChange={(e) => setF({ ...f, nom: e.currentTarget.value })} /></label>
      <label className="block">{t("Départ")}<input className={champ} type="datetime-local" value={f.debut} onChange={(e) => setF({ ...f, debut: e.currentTarget.value })} /></label>
      <label className="block">{t("Retour (vide si elle n'est pas rendue)")}<input className={champ} type="datetime-local" value={f.fin} onChange={(e) => setF({ ...f, fin: e.currentTarget.value })} /></label>
      <div className="grid grid-cols-2 items-end gap-3">
        <label>{tk("Km au départ")}<input className={champ} inputMode="numeric" autoComplete="off" placeholder={t("Facultatif")} value={f.kmDebut} onChange={(e) => setF({ ...f, kmDebut: e.currentTarget.value })} /></label>
        <label>{tk("Km au retour")}<input className={champ} inputMode="numeric" autoComplete="off" placeholder={t("Facultatif")} value={f.kmFin} onChange={(e) => setF({ ...f, kmFin: e.currentTarget.value })} /></label>
      </div>
      {erreur && <p role="alert" className="text-perte">{erreur}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setEdite(null)} className="h-12 rounded-lg border border-gris/60 font-semibold">{t("Annuler")}</button>
        <button type="submit" className="h-12 rounded-lg bg-route font-semibold text-white">{t("Enregistrer")}</button>
      </div>
    </form>
  );

  return (
    <Tiroir titre={t("J'ai prêté ma voiture")} sous={tries.filter((p) => p.debut <= ici && (!p.fin || p.fin > ici)).map((p) => p.nom).join(", ")}>
      <p className="mt-1">{t("Notez à qui et à quelles dates. Si une amende arrive, vous savez qui conduisait.")}</p>
      {tries.length > 0 && (
        <ul className="mt-3 space-y-2">
          {tries.slice(0, tout ? undefined : 3).map((p) =>
            edite === p.id ? (
              <li key={p.id}>{formulaire}</li>
            ) : (
              <li key={p.id} className={`rounded-lg border border-trait bg-white p-4 ${!p.fin || p.fin > ici ? "border-s-8 border-s-signal" : ""}`}>
                <h3 className="text-lg leading-tight font-semibold wrap-anywhere">{p.nom}</h3>
                <p>{periode(p)}</p>
                <p className="font-semibold">{p.debut > ici ? t("Prêt prévu") : !p.fin || p.fin > ici ? t("En ce moment") : ""}</p>
                {p.kmDebut !== null && p.kmFin !== null && <p className="text-gris">{t("{km} parcourus", { km: enKm(p.kmFin - p.kmDebut) })}</p>}
                <div className="flex flex-wrap gap-x-5">
                  {!p.fin && p.debut <= ici && <button type="button" className={lien} onClick={() => setPrets(prets.map((x) => (x.id === p.id ? { ...x, fin: maintenant() > x.debut ? maintenant() : x.debut } : x)))}>{t("Rendue maintenant")}</button>}
                  <button type="button" className={lien} onClick={() => ouvrir(p)}>{t("Modifier")}</button>
                  <button type="button" className={lien} onClick={() => partager(`${t("Prêt de ma voiture à {nom}.", { nom: p.nom })} ${periode(p)}. ${t("Les amendes de cette période sont pour la personne qui conduit.")}`)}>{t("Lui envoyer")}</button>
                  <button type="button" className={`${lien} text-perte`} onClick={() => confirm(t("Supprimer ce prêt ?")) && setPrets(prets.filter((x) => x.id !== p.id))}>{t("Supprimer")}</button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      {!tout && tries.length > 3 && <button type="button" className={lien} onClick={() => setTout(true)}>{t("Voir tous les prêts ({n})", { n: tries.length })}</button>}
      {edite === "neuf" ? formulaire : <button type="button" onClick={() => ouvrir()} className="mt-3 min-h-12 w-full rounded-lg border-2 border-route bg-white px-3 font-semibold text-route">{t("Noter un prêt")}</button>}
      {tries.length > 0 && (
        <div className="mt-3 rounded-lg bg-white p-4">
          <label className="block font-semibold">
            {t("Une amende ? Date et heure inscrites sur l'avis")}
            <input className={champ} type="datetime-local" value={amende} onChange={(e) => setAmende(e.currentTarget.value)} />
          </label>
          <div role="status">
            {amende && trouves.length === 0 && <p className="mt-2 font-semibold">{t("Vous n'aviez prêté la voiture à personne à ce moment-là.")}</p>}
            {trouves.map((p) => (
              <div key={p.id} className="mt-2">
                <p>{t("La voiture était prêtée à :")}</p>
                <p className="text-2xl font-extrabold wrap-anywhere">{p.nom}</p>
                <p>{periode(p)}</p>
              </div>
            ))}
          </div>
          {trouves.length > 0 && pays === "FR" && (
            <p className="mt-2">
              {t("Ne payez pas avant : désignez d'abord la personne qui conduisait, dans les 45 jours, sur le site officiel.")}{" "}
              <a className="font-semibold text-route underline underline-offset-4" href="https://www.antai.gouv.fr" target="_blank" rel="noopener noreferrer">antai.gouv.fr</a>
            </p>
          )}
        </div>
      )}
    </Tiroir>
  );
}
