"use client";
// Petits calculateurs, chargés seulement quand on les ouvre.
import { type ReactNode, useEffect, useState } from "react";
import { alarme, coutsAnnuels, minutesCharge, telechargerTexte, vitesse } from "@/lib/calculs";
import { type Vehicule, VOITURE } from "@/lib/economie";
import { enDecimal, enDuree, enEuros, lireNombre } from "@/lib/format";
import { locale, t } from "@/lib/langue";
import { usePays } from "@/lib/ou";
import { deviseDe } from "@/lib/pays";
import { useStocke } from "@/lib/stockage";
import { auGallon, convertirConso, deKm, tk, uniteConso, versKm, versPrixLitre } from "@/lib/unites";

const champ = "mt-1 h-12 w-full min-w-0 rounded-lg border border-gris/60 bg-white px-3 text-lg";
const affiche = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

function Nombre({ nom, valeur, changer }: { nom: string; valeur: string; changer: (v: string) => void }) {
  return (
    <label className="block">
      {nom}
      <input className={champ} inputMode="decimal" autoComplete="off" value={valeur} onChange={(e) => changer(e.currentTarget.value)} />
    </label>
  );
}
/** Plusieurs nombres et un résultat, affiché dès que tout est rempli. */
function Outil({ champs, resultat, note }: { champs: [string, string][]; resultat: (n: number[]) => ReactNode; note?: string }) {
  const [v, setV] = useState(champs.map(([, d]) => d));
  const n = v.map((x) => (x.trim() ? lireNombre(x) : NaN));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 items-end gap-3">
        {champs.map(([nom], i) => (
          <Nombre key={nom} nom={nom} valeur={v[i]} changer={(x) => setV(v.map((y, k) => (k === i ? x : y)))} />
        ))}
      </div>
      <div role="status" className="text-lg font-semibold">{n.every((x) => x >= 0) && resultat(n)}</div>
      {note && <p className="text-sm text-gris">{note}</p>}
    </div>
  );
}

function Conversion() {
  const [d, setD] = useState<{ date: string; taux: Record<string, number> } | null>(null);
  const [panne, setPanne] = useState(false);
  const [pays] = usePays();
  const [devise, setDevise] = useState(deviseDe(pays) === "EUR" ? "CHF" : deviseDe(pays));
  const [montant, setMontant] = useState("");
  useEffect(() => {
    fetch("/api/change").then((r) => (r.ok ? r.json() : Promise.reject())).then(setD, () => setPanne(true));
  }, []);
  if (panne) return <p role="alert" className="text-perte">{t("Les taux de change ne répondent pas. Réessayez plus tard.")}</p>;
  if (!d) return <p role="status">{t("Un instant…")}</p>;
  const choix = d.taux[devise] ? devise : "CHF";
  const n = lireNombre(montant);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 items-end gap-3">
        <Nombre nom={t("Montant")} valeur={montant} changer={setMontant} />
        <label>
          {t("Monnaie")}
          <select className={champ} value={choix} onChange={(e) => setDevise(e.currentTarget.value)}>
            {Object.keys(d.taux).filter((x) => x !== "EUR").sort().map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
      </div>
      <p role="status" className="text-lg font-semibold">{n > 0 && enEuros(n / d.taux[choix], "EUR")}</p>
      <p className="text-sm text-gris">{t("Taux de la Banque centrale européenne du {date}. Votre banque peut ajouter des frais.", { date: new Date(`${d.date}T12:00`).toLocaleDateString(locale()) })}</p>
    </div>
  );
}

function Charge() {
  const [fin, setFin] = useState(0);
  return (
    <Outil
      champs={[[t("Batterie (kWh)"), "50"], [t("Puissance de la borne (kW)"), "50"], [t("Charge actuelle (%)"), "20"], [t("Charge voulue (%)"), "80"]]}
      resultat={([b, kw, de, a]) => {
        const m = b > 0 && kw > 0 && a > de && a <= 100 ? minutesCharge(b, de, a, kw) : 0;
        return m > 0 && (
          <div className="space-y-2">
            <p>{t("Environ {duree}", { duree: enDuree(m) })}</p>
            <button type="button" className="h-12 w-full rounded-lg border-2 border-route bg-white text-base text-route" onClick={() => { const q = new Date(Date.now() + m * 60_000); telechargerTexte("charge.ics", alarme(t("Débrancher la voiture"), q), "text/calendar"); setFin(q.getTime()); }}>
              {t("Me rappeler de débrancher")}
            </button>
            {fin > 0 && <p className="text-base font-normal">{t("Ouvrez le fichier : votre calendrier sonnera à {heure}.", { heure: new Date(fin).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) })}</p>}
          </div>
        );
      }}
      note={t("Estimation. La voiture limite parfois la puissance, surtout par temps froid.")}
    />
  );
}

const VERIFIER = ["Pression des pneus, à froid", "Niveau d'huile et lave-glace", "Phares et clignotants", "Triangle et gilets", "Permis, carte grise et assurance", "Eau, chargeur et trousse de secours", "Une pause toutes les 2 heures"];
function Depart() {
  const [faits, setFaits] = useState<string[]>([]);
  return (
    <div>
      {VERIFIER.map((x) => (
        <label key={x} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-6 shrink-0 accent-route" checked={faits.includes(x)} onChange={() => setFaits(faits.includes(x) ? faits.filter((y) => y !== x) : [...faits, x])} />
          {t(x)}
        </label>
      ))}
      {faits.length === VERIFIER.length && <p role="status" className="font-semibold text-gain">{t("Tout est prêt. Bonne route !")}</p>}
    </div>
  );
}

const MOTS: [string, string][] = [
  ["AdBlue", "Liquide ajouté aux diesels récents pour réduire la pollution. Il va dans un réservoir à part, jamais dans le gazole."],
  ["FAP", "Filtre à particules des diesels. Il se nettoie tout seul sur un trajet assez long et rapide."],
  ["EGR", "Vanne qui renvoie une partie des gaz vers le moteur. Elle s'encrasse surtout en ville."],
  ["Crit'Air", "Vignette française selon la pollution du véhicule. Certaines villes l'exigent."],
  ["SP95-E10", "Essence avec 10 % d'éthanol au plus. La plupart des voitures essence depuis 2000 l'acceptent."],
  ["E85", "Carburant avec beaucoup d'éthanol. Il faut une voiture prévue pour, ou un boîtier homologué."],
  ["LOA, LLD", "Locations longue durée. La LOA permet d'acheter la voiture à la fin."],
];

/** Chaque outil est replié ; son contenu n'existe que s'il est ouvert. */
function Pli({ nom, children }: { nom: string; children: () => ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <li>
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2 text-start font-semibold">
        {nom}
        <span aria-hidden="true" className="text-2xl text-route">{ouvert ? "−" : "+"}</span>
      </button>
      {ouvert && <div className="px-4 pb-5">{children()}</div>}
    </li>
  );
}

export default function Calculs() {
  const [vehicule] = useStocke<Vehicule>("vehicule", VOITURE);
  const [pays] = usePays();
  const devise = deviseDe(pays);
  const e = (n: number) => enEuros(n, devise);
  const conso: [string, string] = [uniteConso(), affiche(convertirConso(vehicule.conso))];
  const prix: [string, string] = [auGallon() ? t("Prix au gallon") : t("Prix au litre"), ""];
  const L = (n: number) => convertirConso(n); // vers L/100 km
  return (
    <section>
      <h2 className="text-xl font-extrabold">{t("Calculs et aide")}</h2>
      <ul className="mt-3 divide-y divide-trait rounded-lg border border-trait bg-white">
        <Pli nom={tk("Que coûtent 100 km ?")}>
          {() => <Outil champs={[conso, prix]} resultat={([c, p]) => c > 0 && p > 0 && e((versKm(100) / 100) * L(c) * versPrixLitre(p))} />}
        </Pli>
        <Pli nom={t("Rouler à 110 au lieu de 130")}>
          {() => (
            <Outil
              champs={[[tk("Trajet (km)"), affiche(Math.round(deKm(300)))], conso, prix]}
              resultat={([km, c, p]) => {
                const r = vitesse(versKm(km), L(c), versPrixLitre(p));
                return c > 0 && r.gain > 0 && t("Vous gagnez {montant} et vous mettez {duree} de plus.", { montant: e(r.gain), duree: enDuree(r.minutes) });
              }}
              note={tk("En km/h, sur autoroute. Environ 20 % de carburant en moins : cela dépend de la voiture.")}
            />
          )}
        </Pli>
        <Pli nom={t("Combien j'économise en un an ?")}>
          {() => (
            <Outil
              champs={[[t("Prix de ma station"), ""], [t("Prix de la moins chère"), ""], [t("Pleins par mois"), "2"], [auGallon() ? t("Gallons") : t("Litres"), affiche(auGallon() ? vehicule.reservoir / 3.785 : vehicule.reservoir)]]}
              resultat={([a, b, n, l]) => a > 0 && b > 0 && t("{montant} par an", { montant: e((a - b) * n * 12 * l) })}
            />
          )}
        </Pli>
        <Pli nom={t("Plein complet ou moitié ?")}>
          {() => (
            <Outil
              champs={[[t("Prix ici"), ""], [t("Prix où je vais"), ""], [auGallon() ? t("Gallons") : t("Litres"), affiche(auGallon() ? vehicule.reservoir / 3.785 : vehicule.reservoir)]]}
              resultat={([a, b, l]) => a > 0 && b > 0 && (a > b ? t("Mettez la moitié ici : vous gagnez {montant}.", { montant: e((a - b) * l * 0.5) }) : t("Faites le plein complet ici : vous gagnez {montant}.", { montant: e((b - a) * l * 0.5) }))}
            />
          )}
        </Pli>
        <Pli nom={t("Quelle distance avec ce carburant ?")}>
          {() => <Outil champs={[[auGallon() ? t("Gallons") : t("Litres"), ""], conso]} resultat={([l, c]) => l > 0 && c > 0 && tk("{n} km", { n: Math.round(deKm(((auGallon() ? l * 3.785 : l) / L(c)) * 100)).toLocaleString(locale()) })} />}
        </Pli>
        <Pli nom={t("Diesel, essence ou E85 ?")}>
          {() => (
            <Outil
              champs={[[tk("Km par an"), affiche(Math.round(deKm(12000)))], [t("Consommation en diesel"), affiche(convertirConso(5.5))], [t("Prix du diesel"), ""], [t("Prix de l'essence"), ""], [t("Prix de l'E85"), "0"]]}
              resultat={([km, c, d, s, x]) => c > 0 && d > 0 && s > 0 && (
                <ul>{coutsAnnuels(versKm(km), L(c), { diesel: versPrixLitre(d), essence: versPrixLitre(s), e85: versPrixLitre(x) }).map(([nom, n]) => <li key={nom}>{t(nom)} : {t("{montant} par an", { montant: e(n) })}</li>)}</ul>
              )}
              note={t("Carburant seulement. Comparez aussi le prix d'achat, l'assurance et l'entretien.")}
            />
          )}
        </Pli>
        <Pli nom={t("Temps de charge électrique")}>{() => <Charge />}</Pli>
        <Pli nom={t("Réparer ou changer de voiture ?")}>
          {() => (
            <Outil
              champs={[[t("Prix de la réparation"), ""], [t("Valeur de la voiture"), ""]]}
              resultat={([r, v]) => r > 0 && v > 0 && (r > v ? t("La réparation coûte plus que la voiture. Comparez avec une autre voiture.") : r > v / 2 ? t("La réparation coûte plus de la moitié de la voiture. Demandez un deuxième devis.") : t("Réparer semble raisonnable si le reste est en bon état."))}
              note={t("C'est un repère, pas un conseil de mécanicien.")}
            />
          )}
        </Pli>
        <Pli nom={t("Convertir un prix en euros")}>{() => <Conversion />}</Pli>
        <Pli nom={t("Avant un long trajet")}>{() => <Depart />}</Pli>
        <Pli nom={t("Les mots de la voiture")}>
          {() => (
            <dl className="space-y-2">
              {MOTS.map(([mot, sens]) => (
                <div key={mot}><dt className="font-semibold" dir="ltr">{mot}</dt><dd>{t(sens)}</dd></div>
              ))}
            </dl>
          )}
        </Pli>
        {pays === "FR" && (
          <li>
            <a className="flex min-h-13 items-center justify-between gap-3 px-4 py-2 font-semibold" href="https://www.service-public.gouv.fr/particuliers/vosdroits/F19211" target="_blank" rel="noopener noreferrer">
              {t("Prix de la carte grise, sur le site officiel")}
              <span aria-hidden="true" className="text-route">↗</span>
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}
