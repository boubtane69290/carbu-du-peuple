"use client";

import { type FormEvent, useState } from "react";
import { nomCarburant } from "@/components/ChoixCarburant";
import { statut } from "@/lib/calculs";
import { ilYA, lireNombre, prixLitre, symbole } from "@/lib/format";
import { t } from "@/lib/langue";
import { auGallon } from "@/lib/unites";
import { CARTES, CODES_CARTES, type Carte } from "@/lib/services";
import { type Avis, conteste, type Envoi, signalementsActifs, trouver, useAvis, useSignaler } from "@/lib/signalements";
import type { Carburant } from "@/lib/types";

const conducteurs = (n: number) => (n === 1 ? t("1 conducteur") : t("{n} conducteurs", { n }));

function Alerte({ a, sur, doute }: { a: Avis | undefined; sur: string; doute: string }) {
  const etat = conteste(a);
  if (!etat) return null;
  const detail = t("D'après {qui}, {quand}", { qui: conducteurs(a!.contre), quand: ilYA(a!.quand) });
  return (
    <div className={`rounded-lg px-3 py-2 ${etat === "sur" ? "bg-perte text-white" : "border-2 border-perte"}`}>
      <p className={`font-extrabold ${etat === "sur" ? "" : "text-perte"}`}>{etat === "sur" ? sur : doute}</p>
      <p className="text-sm">{detail}</p>
    </div>
  );
}

/** Ce que les conducteurs disent de cette station. */
export function AvisStation({ id, carburant, pays, sansPrix = false, maj }: { id: string; carburant: Carburant; pays: string; sansPrix?: boolean; maj?: string | null }) {
  const liste = useAvis(id);
  if (liste.length === 0) return null;
  const nom = nomCarburant(carburant, pays);
  const c = trouver(liste, "carburant", carburant);
  const prix = trouver(liste, "prix", carburant);
  const cartes = liste.filter((a) => a.sujet === "carte" && a.pour > a.contre && a.objet in CARTES).map((a) => CARTES[a.objet as Carte][0]);
  const adblue = trouver(liste, "adblue");
  return (
    <div className="space-y-2">
      <Alerte a={trouver(liste, "station")} sur={t("Station fermée")} doute={t("Station peut-être fermée")} />
      <Alerte a={c} sur={t("Rupture de {carburant} ici", { carburant: nom })} doute={t("Rupture possible de {carburant} ici", { carburant: nom })} />
      {c && c.pour > 0 && c.pour >= c.contre && (
        <p className="font-semibold text-gain">{t("{carburant} disponible d'après {qui}, {quand}", { carburant: nom, qui: conducteurs(c.pour), quand: ilYA(c.quand) })}</p>
      )}
      {!sansPrix && prix?.prix && prix.devise && !(maj && Date.parse(prix.quand) < Date.parse(maj)) && (
        <p>
          <strong className="text-lg font-extrabold">{prixLitre(Number(prix.prix))} {symbole(prix.devise)}{auGallon(pays) && "/gal"}</strong>{" "}
          <span className="text-gris">{t("{carburant}, vu par {qui}, {quand}", { carburant: nom, qui: conducteurs(prix.pour), quand: ilYA(prix.quand) })}</span>
        </p>
      )}
      {adblue && adblue.pour > adblue.contre && <p className="text-sm text-gris">{t("AdBlue à la pompe, d'après {qui}", { qui: conducteurs(adblue.pour) })}</p>}
      {cartes.length > 0 && <p className="text-sm text-gris">{t("Acceptés d'après les conducteurs : {liste}", { liste: cartes.join(", ") })}</p>}
    </div>
  );
}

/** Le prix donné par les conducteurs, juste sous celui de l'application, et le bouton pour le corriger, bien visible. */
export function PrixSignale({ id, carburant, pays, devise, affiche, maj }: { id: string; carburant: Carburant; pays: string; devise: string; affiche: number; maj?: string | null }) {
  const liste = useAvis(id);
  const [ouvert, setOuvert] = useState(false);
  const p = trouver(liste, "prix", carburant);
  // Un prix signalé avant la dernière mise à jour officielle est remplacé par celle-ci : on ne le montre plus.
  const perime = !!(p && maj && Date.parse(p.quand) < Date.parse(maj));
  const vu = p?.prix && p.devise === devise && !perime ? Number(p.prix) : null;
  const ecart = vu === null ? 0 : Math.round((vu - affiche) * 1000) / 1000;
  if (!signalementsActifs) return null;
  return (
    <div className="space-y-2">
      {vu !== null && (
        <div className={`rounded-lg border-2 px-3 py-2 ${Math.abs(ecart) >= 0.005 ? "border-signal bg-signal/20" : "border-gain/40"}`}>
          <p>
            <span className="font-semibold">{t("Prix signalé par les conducteurs :")}</span>{" "}
            <strong className="text-lg font-extrabold">{prixLitre(vu)} {symbole(devise)}{auGallon(pays) && "/gal"}</strong>
          </p>
          <p className="text-sm">
            {[Math.abs(ecart) >= 0.005 ? t(ecart > 0 ? "{a} de plus que le prix de l'application" : "{a} de moins que le prix de l'application", { a: `${prixLitre(Math.abs(ecart))} ${symbole(devise)}` }) : t("Le même que le prix de l'application"), t("{qui}, {quand}", { qui: conducteurs(p!.pour), quand: ilYA(p!.quand) })].join(" · ")}
          </p>
        </div>
      )}
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="inline-flex min-h-11 items-center gap-2 rounded-3xl border-2 border-asphalte bg-signal px-4 font-semibold">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 21V4h11l-1 4h6v9h-9l1-4H4" /></svg>
        {t("Signaler le bon prix")}
      </button>
      {ouvert && <PanneauSignaler id={id} carburant={carburant} pays={pays} devise={devise} affiche={affiche} compact />}
    </div>
  );
}

/** Boutons de signalement. Un appui suffit : pas de compte, pas de texte à écrire. */
export function PanneauSignaler({ id, carburant, pays, devise, courriel, prixSeul = false, compact = false, affiche }: { affiche?: number; id: string; carburant: Carburant; pays: string; devise: string; courriel?: string; prixSeul?: boolean; compact?: boolean }) {
  const [envoyer] = useSignaler();
  const [etat, setEtat] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [attente, setAttente] = useState(false);
  const [prix, setPrix] = useState("");
  const [detail, setDetail] = useState<"" | "prix" | "carte">(prixSeul || compact ? "prix" : "");
  if (!signalementsActifs) return null;
  const nom = nomCarburant(carburant, pays);
  const bouton = "min-h-12 rounded-lg bg-white px-3 py-2 text-start font-semibold leading-tight active:bg-brume disabled:opacity-50";
  const neutre = `${bouton} border border-gris/60`;

  async function dire(e: Omit<Envoi, "station">) {
    setAttente(true);
    setEtat(null);
    try {
      const n = await envoyer({ station: id, ...e });
      setEtat({ texte: n === 1 ? t("Merci ! Votre signalement aide les autres conducteurs.") : t("Merci ! C'est votre {n}e coup de main.", { n }) + (statut(n) ? ` ${t("Votre niveau : {niveau}.", { niveau: t(statut(n)!) })}` : ""), erreur: false });
      setDetail(compact ? "prix" : "");
      setPrix("");
    } catch (x) {
      setEtat({ texte: t(x instanceof Error ? x.message : "Le service ne répond pas. Réessayez dans une minute."), erreur: true });
    } finally {
      setAttente(false);
    }
  }

  function envoyerPrix(e: FormEvent) {
    e.preventDefault();
    const p = lireNombre(prix);
    if (!(p > 0 && p < 1_000_000) || (devise === "EUR" && !(p >= 0.4 && p <= 4)) || (pays === "US" && !(p >= 1 && p <= 15))) return setEtat({ texte: auGallon(pays) ? t("Indiquez le prix au gallon.") : t("Indiquez le prix au litre, par exemple 1,649."), erreur: true });
    dire({ sujet: "prix", objet: carburant, oui: true, prix: p, devise });
  }

  return (
    <div className="space-y-3 rounded-lg bg-brume p-3">
      <p className="font-extrabold">{compact ? t("Quel prix voyez-vous à la pompe ?") : t("Que voyez-vous sur place ?")}</p>
      {compact && affiche !== undefined && (
        <button type="button" disabled={attente} className={`w-full ${bouton} border-2 border-gain text-gain`} onClick={() => dire({ sujet: "prix", objet: carburant, oui: true, prix: affiche, devise })}>
          {t("Le prix est bon : {prix}", { prix: `${prixLitre(affiche)} ${symbole(devise)}` })}
        </button>
      )}
      <div hidden={compact} className="grid grid-cols-2 gap-2">
        {affiche !== undefined && (
          <button type="button" disabled={attente} className={`col-span-2 ${bouton} border-2 border-gain text-gain`} onClick={() => dire({ sujet: "prix", objet: carburant, oui: true, prix: affiche, devise })}>
            {t("Le prix est bon : {prix}", { prix: `${prixLitre(affiche)} ${symbole(devise)}` })}
          </button>
        )}
        <button type="button" disabled={attente} className={`${bouton} border-2 border-perte text-perte`} onClick={() => dire({ sujet: "carburant", objet: carburant, oui: false })}>
          {t("Rupture de {carburant}", { carburant: nom })}
        </button>
        <button type="button" disabled={attente} className={`${bouton} border-2 border-gain text-gain`} onClick={() => dire({ sujet: "carburant", objet: carburant, oui: true })}>
          {t("{carburant} disponible", { carburant: nom })}
        </button>
        <button type="button" disabled={attente} className={neutre} onClick={() => dire({ sujet: "station", oui: false })}>{t("Station fermée")}</button>
        <button type="button" disabled={attente} className={neutre} onClick={() => dire({ sujet: "station", oui: true })}>{t("Station ouverte")}</button>
        <button type="button" disabled={attente} className={neutre} aria-expanded={detail === "prix"} onClick={() => setDetail(detail === "prix" ? "" : "prix")}>{t("Donner le prix")}</button>
        <button type="button" disabled={attente} className={neutre} aria-expanded={detail === "carte"} onClick={() => setDetail(detail === "carte" ? "" : "carte")}>{t("Carte acceptée")}</button>
        <button type="button" disabled={attente} className={`col-span-2 ${neutre}`} onClick={() => dire({ sujet: "adblue", oui: true })}>{t("AdBlue à la pompe")}</button>
      </div>
      {detail === "prix" && (
        <form onSubmit={envoyerPrix} noValidate>
          <label htmlFor={`prix-${id}`}>{t(auGallon(pays) ? "Prix affiché pour 1 gallon de {carburant} ({devise})" : "Prix affiché pour 1 litre de {carburant} ({devise})", { carburant: nom, devise: symbole(devise) })}</label>
          <div className="mt-1 flex gap-2">
            <input id={`prix-${id}`} inputMode="decimal" autoComplete="off" value={prix} onChange={(e) => setPrix(e.currentTarget.value)} className="h-12 w-full min-w-0 flex-1 rounded-lg border border-gris/60 bg-white px-3 text-lg font-semibold" />
            <button type="submit" disabled={attente} className="h-12 rounded-lg bg-route px-4 font-semibold text-white disabled:opacity-50">{t("Envoyer")}</button>
          </div>
        </form>
      )}
      {detail === "carte" && (
        <div className="flex flex-wrap gap-2">
          {CODES_CARTES.map((c) => (
            <button key={c} type="button" disabled={attente} className={neutre} onClick={() => dire({ sujet: "carte", objet: c, oui: true })}>{t(CARTES[c][0])}</button>
          ))}
        </div>
      )}
      <p role="status" className={etat ? (etat.erreur ? "text-perte" : "font-semibold text-gain") : "sr-only"}>{etat?.texte ?? (attente ? t("Un instant…") : "")}</p>
      <p className="text-sm text-gris">{t("Anonyme et sans compte. Signalez seulement ce que vous voyez, et jamais en conduisant.")}</p>
      {courriel && <a className="flex min-h-11 items-center font-semibold text-route underline underline-offset-4" href={courriel}>{t("Un autre problème ? Écrivez-nous")}</a>}
    </div>
  );
}
