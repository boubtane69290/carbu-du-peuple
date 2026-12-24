"use client";
// Paquet 14 : carburant moins cher. La station la moins chère près de soi ou sur la route du jour,
// l'économie possible sur chaque plein, les prix près des dépôts pour le carburant de chaque véhicule,
// un plafond par conducteur et les stations les plus utilisées. Les prix viennent des données officielles.
import { useState } from "react";
import { Itineraire, NomStation } from "@/components/CarteStation";
import { Bloc, Bouton, Choix, Texte } from "@/components/pro/ui";
import { arrondi, chercherAdresse, demanderPosition } from "@/lib/lieux";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { base, type Membre, type PropsPro, type Tableau, type Ticket } from "@/lib/pro";
import type { Carburant, ReponseStations, ReponseTrajet, StationResultat } from "@/lib/types";

/** Le carburant d'un véhicule de la flotte, tel que les prix officiels le nomment. */
export function versPrix(c: string): Carburant | null {
  const m: Record<string, Carburant> = { Gazole: "Gazole", "SP95-E10": "E10", "SP95-E5": "SP95", SP98: "SP98", E85: "E85", GPL: "GPLc" };
  return m[c] ?? null;
}
const litre = (n: number) => n.toLocaleString(locale(), { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const prixPaye = (x: Ticket) => (x.litres > 0 ? x.montant / x.litres : 0);
const debutMois = () => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); };

async function autour(lat: number, lng: number, carburant: Carburant, rayon = 10): Promise<ReponseStations> {
  const q = new URLSearchParams({ lat: String(arrondi(lat)), lng: String(arrondi(lng)), carburant, rayon: String(rayon), limite: "40" });
  const r = await fetch(`/api/stations?${q}`);
  if (!r.ok) throw new Error(T("Les prix n'ont pas pu être chargés. Vérifiez votre réseau."));
  return r.json();
}
const sansAutoroute = (l: StationResultat[]) => l.filter((x) => !x.autoroute).sort((a, b) => a.prix - b.prix)[0] ?? l[0] ?? null;

/** Les carburants des véhicules, sans l'électrique ni le GNR (pas de prix publics). */
function carburantsFlotte(t: Tableau): Carburant[] {
  return [...new Set(t.vehicules.flatMap((v) => [v.carburant, v.carburant2 ?? ""]).map(versPrix).filter((c): c is Carburant => !!c))];
}

// ---------- Pour le conducteur : où faire le plein ----------

export function PleinMoinsCher({ t }: PropsPro) {
  const mien = t.vehicules.find((v) => v.trajet?.membre === t.moi.id);
  const choix = carburantsFlotte(t);
  const [carburant, setCarburant] = useState<string>((mien && versPrix(mien.carburant)) || choix[0] || "");
  const [vers, setVers] = useState("");
  const [etat, setEtat] = useState<"" | "attente" | { s: StationResultat; route?: boolean } | { erreur: string } | "rien">("");
  if (!choix.length) return null;
  const chercher = async (route: boolean) => {
    setEtat("attente");
    try {
      const { coords } = await demanderPosition(T("Autorisez la position, ou écrivez où vous allez."));
      if (!route) {
        const s = sansAutoroute((await autour(coords.latitude, coords.longitude, carburant as Carburant, 15)).stations);
        return setEtat(s ? { s } : "rien");
      }
      const lieu = (await chercherAdresse(vers))[0]?.centre?.coordinates;
      if (!lieu) return setEtat({ erreur: T("Adresse introuvable. Écrivez la ville, ou la rue et la ville.") });
      const q = new URLSearchParams({ de: `${arrondi(coords.latitude)},${arrondi(coords.longitude)}`, vers: `${arrondi(lieu[1])},${arrondi(lieu[0])}`, carburant, ecart: "2" });
      const r = await fetch(`/api/trajet?${q}`);
      if (!r.ok) throw new Error(T("Le calcul d'itinéraire ne répond pas. Réessayez dans une minute."));
      const s = ((await r.json()) as ReponseTrajet).stations[0];
      setEtat(s ? { s, route: true } : "rien");
    } catch (e) {
      setEtat({ erreur: e instanceof Error ? e.message : T("Les prix n'ont pas pu être chargés. Vérifiez votre réseau.") });
    }
  };
  const s = typeof etat === "object" && "s" in etat ? etat : null;
  return (
    <Bloc titre={T("Faire le plein moins cher")} range>
      {choix.length > 1 && <Choix nom={T("Carburant")} valeur={carburant} changer={setCarburant} options={choix.map((c) => [c, c])} />}
      <Bouton onClick={() => chercher(false)}>{etat === "attente" ? T("Recherche des prix…") : T("Le moins cher près de moi")}</Bouton>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><Texte nom={T("Ou sur ma route vers")} placeholder={T("Ville ou adresse du chantier")} valeur={vers} changer={setVers} /></div>
        <Bouton style="clair" onClick={() => vers.trim().length > 2 && chercher(true)}>{T("Chercher")}</Bouton>
      </div>
      <div aria-live="polite">
        {s && (
          <div className="space-y-2 rounded-lg bg-brume p-3">
            <p className="text-2xl font-extrabold"><span dir="ltr" className="tabular-nums">{litre(s.s.prix)}</span> €/L <span className="text-base font-semibold">{s.route ? T("sur votre route") : T("à {a} km", { a: s.s.distanceKm.toLocaleString(locale(), { maximumFractionDigits: 1 }) })}</span></p>
            <NomStation station={s.s} />
            <Itineraire lat={s.s.lat} lng={s.s.lng} />
          </div>
        )}
        {etat === "rien" && <p>{T("Pas de prix connu autour de vous.")}</p>}
        {typeof etat === "object" && "erreur" in etat && <p role="alert" className="text-perte">{etat.erreur}</p>}
      </div>
    </Bloc>
  );
}

/** Juste après un plein : on note le prix le plus bas à 5 km, pour l'économie possible. Sans réseau ou sans position, rien ne se passe. */
export async function noterPrixMin(t: Tableau, carburantPro: string): Promise<{ min: number; station: string } | null> {
  const c = versPrix(carburantPro);
  if (!c || !navigator.geolocation) return null;
  try {
    const p = await new Promise<GeolocationPosition>((ok, ko) => navigator.geolocation.getCurrentPosition(ok, ko, { timeout: 8000, maximumAge: 300_000 }));
    const s = sansAutoroute((await autour(p.coords.latitude, p.coords.longitude, c, 5)).stations);
    if (!s) return null;
    await base("ticket_prix_min", { p_structure: t.structure.id, p_prix: s.prix });
    return { min: s.prix, station: s.enseigne || s.ville || "" };
  } catch {
    return null;
  }
}

// ---------- Pour le responsable ----------

export default function CarburantMoinsCher(p: PropsPro) {
  const { t } = p;
  if (!t.vehicules.length) return null;
  return (
    <Bloc titre={T("Carburant moins cher")} range>
      <PrixDepots t={t} />
      <Economie t={t} />
      <StationsHabituelles t={t} />
      <Plafonds {...p} />
    </Bloc>
  );
}

/** Le prix du jour, près de chaque dépôt, pour le carburant de chaque véhicule. */
function PrixDepots({ t }: { t: Tableau }) {
  const [res, setRes] = useState<{ depot: string; carburant: Carburant; s: StationResultat | null; moyenne: number | null }[] | null>(null);
  const [etat, setEtat] = useState("");
  const carburants = carburantsFlotte(t);
  if (!carburants.length) return null;
  const voir = async () => {
    setEtat(T("Recherche des prix…"));
    try {
      const lieux = t.depots.length ? t.depots.map((d) => ({ nom: d.nom, lat: d.lat, lng: d.lng })) : await demanderPosition(T("Autorisez la position, ou ajoutez un dépôt.")).then((x) => [{ nom: T("Près de vous"), lat: x.coords.latitude, lng: x.coords.longitude }]);
      const out = [];
      for (const d of lieux.slice(0, 5)) for (const c of carburants) {
        const r = await autour(d.lat, d.lng, c, 10);
        out.push({ depot: d.nom, carburant: c, s: sansAutoroute(r.stations), moyenne: r.moyenne?.prix ?? null });
      }
      setRes(out);
      setEtat("");
    } catch (e) {
      setEtat(e instanceof Error ? e.message : "");
    }
  };
  return (
    <section className="space-y-2" aria-label={T("Prix du jour près de vos dépôts")}>
      <h3 className="text-lg font-extrabold">{T("Prix du jour près de vos dépôts")}</h3>
      <p className="text-sm">{T("Pour le carburant de vos véhicules : {a}.", { a: carburants.join(", ") })}</p>
      {!res && <Bouton style="clair" onClick={voir}>{T("Voir les prix")}</Bouton>}
      {etat && <p role="status">{etat}</p>}
      {res && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {res.map((x, i) => (
            <li key={i} className="px-3 py-2">
              <p className="font-semibold">{x.depot} · {x.carburant}</p>
              {x.s ? <p>{T("Le moins cher : {a} €/L à {b}", { a: litre(x.s.prix), b: x.s.enseigne || x.s.ville || "" })}{x.moyenne ? ` · ${T("moyenne {a} €/L", { a: litre(x.moyenne) })}` : ""}</p> : <p className="text-gris">{T("Pas de prix connu autour.")}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Ce que l'équipe aurait pu économiser ce mois-ci, quand une station moins chère était à moins de 5 km. */
function Economie({ t }: { t: Tableau }) {
  const mois = t.tickets.filter((x) => Date.parse(x.quand) >= debutMois() && x.prix_min && x.litres > 0);
  if (!mois.length) return <p className="text-sm text-gris">{T("L'économie possible s'affiche dès que les conducteurs enregistrent leurs pleins avec la position autorisée.")}</p>;
  const perte = (x: Ticket) => Math.max(0, (prixPaye(x) - Number(x.prix_min)) * x.litres);
  const total = mois.reduce((s, x) => s + perte(x), 0);
  const parQui = [...mois.reduce((m, x) => m.set(x.nom, (m.get(x.nom) ?? 0) + perte(x)), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  return (
    <section className="space-y-1" aria-label={T("Économie possible ce mois-ci")}>
      <h3 className="text-lg font-extrabold">{T("Économie possible ce mois-ci")}</h3>
      <p className="font-semibold">{T("{a} sur {b} plein(s) : une station moins chère était à moins de 5 km.", { a: argent(total), b: mois.length })}</p>
      <ul className="text-sm">{parQui.filter(([, v]) => v > 0.5).map(([n, v]) => <li key={n}>{n} : {argent(v)}</li>)}</ul>
    </section>
  );
}

/** Les stations où l'équipe fait le plus souvent le plein, sur les tickets visibles. */
function StationsHabituelles({ t }: { t: Tableau }) {
  const parStation = new Map<string, { n: number; litres: number; montant: number }>();
  for (const x of t.tickets) {
    const nom = x.station.trim();
    if (!nom || !(x.litres > 0)) continue;
    const s = parStation.get(nom) ?? { n: 0, litres: 0, montant: 0 };
    parStation.set(nom, { n: s.n + 1, litres: s.litres + x.litres, montant: s.montant + x.montant });
  }
  const liste = [...parStation].sort((a, b) => b[1].n - a[1].n).slice(0, 8);
  if (!liste.length) return null;
  return (
    <section className="space-y-1" aria-label={T("Stations les plus utilisées")}>
      <h3 className="text-lg font-extrabold">{T("Stations les plus utilisées")}</h3>
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white text-sm">
        {liste.map(([nom, s]) => (
          <li key={nom} className="flex justify-between gap-3 px-3 py-2">
            <span className="min-w-0 wrap-anywhere"><span className="font-semibold">{nom}</span> · {T("{a} plein(s)", { a: s.n })}</span>
            <span className="shrink-0">{T("{a} €/L en moyenne", { a: litre(s.montant / s.litres) })}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Ce que chacun a dépensé ce mois-ci (carburant et frais), et son plafond. */
export function depenseMois(t: Tableau, m: Membre) {
  const d = debutMois();
  return t.tickets.filter((x) => (x.membre ? x.membre === m.id : x.nom === m.nom) && Date.parse(x.quand) >= d).reduce((s, x) => s + x.montant, 0)
    + t.frais.filter((x) => x.nom === m.nom && Date.parse(x.quand) >= d).reduce((s, x) => s + x.montant, 0);
}

function Plafonds({ t, faire, droit }: PropsPro) {
  const [ouvert, setOuvert] = useState("");
  const [valeur, setValeur] = useState("");
  if (!(droit("equipe") || droit("comptabilite"))) return null;
  return (
    <section className="space-y-2" aria-label={T("Plafond par personne")}>
      <h3 className="text-lg font-extrabold">{T("Plafond par personne")}</h3>
      <p className="text-sm">{T("Carburant et frais de chaque personne ce mois-ci. Au-dessus du plafond, une alerte vous prévient.")}</p>
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {t.membres.map((m) => {
          const dep = depenseMois(t, m);
          const plaf = m.plafond ?? null;
          return (
            <li key={m.id} className="space-y-1 px-3 py-2">
              <p className="flex justify-between gap-3"><span className="font-semibold">{m.nom}</span><span className={plaf !== null && dep > plaf ? "font-extrabold text-perte" : ""}>{argent(dep)}{plaf !== null ? ` / ${argent(plaf)}` : ""}</span></p>
              {ouvert === m.id ? (
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1"><Texte nom={T("Plafond par mois")} inputMode="decimal" placeholder={T("Aucun")} valeur={valeur} changer={setValeur} /></div>
                  <Bouton onClick={async () => {
                    const n = valeur.trim() ? Number(valeur.replace(",", ".")) : null;
                    if (n !== null && !(n >= 1)) return;
                    if (await faire("plafond", { p_membre: m.id, p_plafond: n }, n === null ? T("Plafond retiré.") : T("Plafond enregistré."))) setOuvert("");
                  }}>{T("Enregistrer")}</Bouton>
                </div>
              ) : <button type="button" onClick={() => { setOuvert(m.id); setValeur(plaf !== null ? String(plaf).replace(".", ",") : ""); }} className="min-h-11 text-sm font-semibold underline underline-offset-4">{plaf !== null ? T("Changer le plafond") : T("Fixer un plafond")}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
