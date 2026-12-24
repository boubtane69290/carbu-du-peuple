"use client";

import Partager from "@/components/Partager";
import ScanFacture from "@/components/pro/ScanFacture";
import { BoutonPlus } from "@/components/Tiroir";
import { useState } from "react";
import Garages, { Passees } from "@/components/pro/Garages";
import { Envoyer, Fichier } from "@/components/pro/Messages";
import { maintenantLocal, Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, nomVehicule, SousOnglets, Texte } from "@/components/pro/ui";
import { delai, niveauEntretien, texteDate } from "@/lib/echeances";
import { CarnetPdf, Pneus } from "@/components/pro/Vehicules13";
import { argent, avecSigne, lireArgent } from "@/lib/monnaie-pro";
import { ECHEANCES, ECHEANCES_FR, type Entretien, type PropsPro, type Vehicule } from "@/lib/pro";
import { locale, serveur as S, t as T } from "@/lib/langue";

const SUGGESTIONS = ["Vidange", "Pneus", "Freins", "Courroie ou kit chaîne", "AdBlue", "Pneus hiver"];
const CADRES = ["border-s-8 border-s-perte", "border-s-8 border-s-perte", "border-s-8 border-s-signal", ""];
/** « dans 12 mois », à partir d'aujourd'hui. Un 31 devient le dernier jour du mois s'il le faut. */
const dansMois = (n: number) => {
  const d = new Date();
  const jour = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(jour, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.toLocaleDateString("sv-SE");
};

function Echeance({ e, v, t, faire }: { e: Entretien; v: Vehicule | undefined; t: PropsPro["t"]; faire: PropsPro["faire"] }) {
  const [cout, setCout] = useState("");
  const [garage, setGarage] = useState("");
  const [fait, setFait] = useState(false);
  const [numero, setNumero] = useState("");
  const [tva, setTva] = useState("");
  const [facture, setFacture] = useState(() => maintenantLocal().slice(0, 10));
  const [le, setLe] = useState("");
  const [km, setKm] = useState("");
  const n = niveauEntretien(e, v);
  return (
    <article className={`${carte} ${CADRES[n]}`}>
      <div>
        <h3 className="text-lg font-semibold">{S(e.libelle)}</h3>
        <p>{v && nomVehicule(v)}</p>
        <p className="text-gris first-letter:uppercase">
          {[e.km !== null && T("À {a}", { a: enKmPro(e.km) }), e.le && T("avant le {a}", { a: texteDate(e.le) })].filter(Boolean).join(` ${T("ou")} `)}
          {e.mois && T(", tous les {a} mois", { a: e.mois })}
          {e.jours && T(", tous les {a} jours", { a: e.jours })}
          {e.tous_km && T(", tous les {a}", { a: enKmPro(e.tous_km) })}
          {e.cout !== null && T(", environ {a}", { a: argent(e.cout) })}
        </p>
        {n < 3 && (
          <p className={`font-semibold ${n < 2 ? "text-perte" : ""}`}>
            {/* La date n'explique pas tout : l'échéance peut venir du kilométrage. */}
            {e.le && (e.km === null || niveauEntretien({ ...e, km: null }, v) === n) ? delai(e.le) : n === 0 ? T("Kilométrage dépassé") : T("Dans {a}", { a: enKmPro(e.km! - v!.km) })}
          </p>
        )}
      </div>
      {fait ? (
        <Formulaire
          bouton={T("Confirmer")}
          annuler={() => setFait(false)}
          envoyer={async () => {
            if (km.trim() && entier(km) === null) return T("Le kilométrage doit être un nombre.");
            if (cout.trim() && !(lireArgent(cout) >= 0)) return T("Vérifiez le prix payé.");
            if (tva.trim() && !(lireArgent(tva) >= 0 && lireArgent(tva) < lireArgent(cout))) return T("La TVA doit être plus petite que le montant.");
            if (await faire("entretien_fait", { p_entretien: e.id, p_le: le || null, p_km: entier(km), p_cout: cout.trim() ? lireArgent(cout) : null, p_fournisseur: garage || null, p_numero: numero, p_fait: facture || null, p_tva: tva.trim() ? lireArgent(tva) : null }, le || km ? T("C'est noté. La prochaine échéance est enregistrée.") : T("C'est noté."))) setFait(false);
          }}
        >
          <ScanFacture
            plaques={[]}
            lu={(r) => {
              const texte = (x: number) => String(x).replace(".", ",");
              if (r.montant !== undefined) {
                setCout(texte(r.montant));
                setTva(r.tva !== undefined ? texte(r.tva) : "");
              }
              if (r.numero) setNumero(r.numero);
              if (r.quand) setFacture(r.quand.slice(0, 10));
              // Le garage reconnu par son nom sur la facture.
              const nom = (r.vendeur ?? "").toLowerCase();
              const f = nom.length >= 3 && t.fournisseurs.find((x) => x.nom.length >= 3 && (nom.includes(x.nom.toLowerCase()) || x.nom.toLowerCase().includes(nom)));
              if (f) setGarage(f.id);
            }}
          />
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={avecSigne(T("Prix payé (€)"))} inputMode="decimal" placeholder={T("Facultatif")} valeur={cout} changer={setCout} />
            <Texte nom={avecSigne(T("Dont TVA (€)"))} inputMode="decimal" placeholder={T("Facultatif")} valeur={tva} changer={setTva} />
          </div>
          <Texte nom={T("Numéro de facture")} placeholder={T("Facultatif")} maxLength={40} valeur={numero} changer={setNumero} />
          <Texte nom={T("Date de la facture")} type="date" max={maintenantLocal().slice(0, 10)} valeur={facture} changer={setFacture} />
          {t.fournisseurs.length > 0 && <Choix nom={T("Fait par")} valeur={garage} changer={setGarage} vide={T("Non précisé")} options={t.fournisseurs.map((f) => [f.id, f.nom])} />}
          <p>{T("Indiquez la prochaine échéance, ou laissez vide s'il n'y en a pas.")}</p>
          <Texte nom={T("Prochaine date")} type="date" valeur={le} changer={setLe} />
          <Texte nom={T("Prochain kilométrage")} inputMode="numeric" placeholder={T("Facultatif")} valeur={km} changer={setKm} />
        </Formulaire>
      ) : (
        <Bouton
          style="clair"
          onClick={() => {
            setLe(e.jours ? new Date(Date.now() + e.jours * 86_400_000).toLocaleDateString("sv-SE") : e.mois ? dansMois(e.mois) : "");
            setFait(true);
          }}
        >{T("C'est fait")}</Bouton>
      )}
      {!fait && <Partager texte={() => [S(e.libelle), v && nomVehicule(v), [e.km !== null && T("À {a}", { a: enKmPro(e.km) }), e.le && T("avant le {a}", { a: texteDate(e.le) })].filter(Boolean).join(` ${T("ou")} `)]} />}
    </article>
  );
}

/** L/100 km réels de chaque véhicule, les anormaux d'abord. */
function Consommations({ t }: PropsPro) {
  const parId = new Map(t.vehicules.map((v) => [v.id, v]));
  const liste = [...t.consos].sort((a, b) => Number(b.alerte) - Number(a.alerte));
  return (
    <Bloc titre={T("Consommation réelle")} range nombre={liste.length}>
      {liste.length === 0 && <p>{T("Elle s'affiche dès qu'un véhicule a deux pleins notés avec le kilométrage.")}</p>}
      {liste.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {liste.map((c) => {
            const v = parId.get(c.vehicule)!;
            const u = v.carburant === "Électrique" ? T("kWh/100 km") : T("L/100 km");
            const f = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1 });
            return (
              <li key={c.vehicule} className={`px-4 py-3 ${c.alerte ? "border-s-8 border-s-signal" : ""}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="min-w-0 font-semibold">{nomVehicule(v)}</h3>
                  <p className="text-lg font-extrabold whitespace-nowrap">{f(c.recente ?? c.moyenne)} {u}</p>
                </div>
                {c.alerte ? (
                  <p className="font-semibold">{T("{a} % de plus que d'habitude ({b} {c}). À vérifier : pneus, charge, fuite, trajets ou carburant manquant.", { a: Math.round((c.recente! / c.habituelle! - 1) * 100), b: f(c.habituelle!), c: u })}</p>
                ) : (
                  <p className="text-gris">{c.habituelle !== null ? T("D'habitude : {a} {b}", { a: f(c.habituelle), b: u }) : T("Pas encore assez de pleins pour comparer.")}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-gris">{T("Calcul sur les pleins notés avec le kilométrage. Les trois derniers sont comparés aux précédents.")}</p>
    </Bloc>
  );
}

export default function Suivi(p: PropsPro) {
  const { t, droit, faire } = p;
  const entretien = droit("entretien");
  const [ajout, setAjout] = useState(false);
  const [a, setA] = useState("");
  const [texte, setTexte] = useState("");
  const [vehicule, setVehicule] = useState("");
  const [libelle, setLibelle] = useState("");
  const [km, setKm] = useState("");
  const [le, setLe] = useState("");
  const [type, setType] = useState("controle_technique");
  const [mois, setMois] = useState("");
  const [cout, setCout] = useState("");
  const [tousKm, setTousKm] = useState("");
  const [vue, setVue] = useState<"faire" | "garages" | "passe">("faire");
  const aVenir = (jours: number) => t.entretiens.filter((e) => e.cout && e.le && Date.parse(e.le) < Date.now() + jours * 86_400_000).reduce((s, e) => s + e.cout!, 0);

  const parId = new Map(t.vehicules.map((v) => [v.id, v]));
  const problemes = t.messages.filter((m) => m.type === "probleme" && !m.regle);
  const entretiens = t.entretiens
    .map((e) => ({ e, v: parId.get(e.vehicule), u: niveauEntretien(e, parId.get(e.vehicule)) }))
    .sort((x, y) => x.u - y.u || (x.e.le ?? "9").localeCompare(y.e.le ?? "9"));
  const choixVehicules = t.vehicules.map((v): [string, string] => [v.id, nomVehicule(v)]);

  const echeances = (
        <Bloc titre={T("À renouveler et à entretenir")} range nombre={entretiens.length} ouvert={entretiens.some((x) => x.u < 2)}>
          {aVenir(90) > 0 && <p>{T("À prévoir : {a} sous 30 jours, {b} sous 90 jours.", { a: argent(aVenir(30)), b: argent(aVenir(90)) })}</p>}
          {entretiens.length === 0 && <p>{T("Rien de prévu pour le moment.")}</p>}
          {entretiens.map(({ e, v }) => (
            <Echeance key={e.id} e={e} v={v} t={t} faire={faire} />
          ))}
          <BoutonPlus nom={T("Ajouter un rappel")} ouvert={ajout} basculer={() => setAjout(!ajout)} style="w-full justify-between text-route" />
          <div hidden={!ajout}>
            <div className={carte}>
              <Formulaire
                bouton={T("Ajouter le rappel")}
                envoyer={async () => {
                  if (!vehicule) return T("Choisissez le véhicule.");
                  if (km.trim() && entier(km) === null) return T("Le kilométrage doit être un nombre.");
                  if (tousKm.trim() && !(entier(tousKm)! >= 500)) return T("Indiquez un nombre de kilomètres entre 500 et 200 000.");
                  if (await faire(tousKm.trim() ? "rappel" : "entretien", { ...(tousKm.trim() ? { p_tous_km: entier(tousKm) } : {}), p_vehicule: vehicule, p_libelle: type === "entretien" || (type === "visite" && libelle.trim()) ? libelle : ECHEANCES_FR[type], p_km: entier(km), p_le: le || null, p_type: type, p_mois: mois && !mois.startsWith("j") ? Number(mois) : null, p_jours: mois.startsWith("j") ? Number(mois.slice(1)) : null, p_cout: cout.trim() ? lireArgent(cout) : null }, T("Rappel ajouté."))) {
                    setCout("");
                    setLibelle("");
                    setKm("");
                    setLe("");
                  }
                }}
              >
                <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={choixVehicules} />
                <Choix nom={T("Type d'échéance")} valeur={type} changer={(x) => { setType(x); if (x === "telechargement") setMois("j90"); else if (mois.startsWith("j")) setMois(""); }} options={Object.entries(ECHEANCES)} />
                {(type === "entretien" || type === "visite") && <Texte nom={type === "visite" ? T("Quelle visite ?") : T("Entretien")} list="entretiens" placeholder={type === "visite" ? T("Visite du hayon") : T("Vidange")} maxLength={120} valeur={libelle} changer={setLibelle} />}
                <datalist id="entretiens">
                  {SUGGESTIONS.map((x) => T(x)).map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <Texte nom={T("Avant quelle date ?")} type="date" valeur={le} changer={setLe} />
                <Choix nom={T("Se répète")} valeur={mois} changer={setMois} vide={T("Non")} options={[...(type === "telechargement" ? [["j90", T("Tous les 90 jours (au plus, par la loi)")] as [string, string]] : []), ["6", T("Tous les 6 mois")], ["12", T("Tous les ans")], ["24", T("Tous les 2 ans")], ["48", T("Tous les 4 ans")]]} />
                <Texte nom={avecSigne(T("Coût prévu (€)"))} inputMode="decimal" placeholder={T("Facultatif")} valeur={cout} changer={setCout} />
                <Texte nom={T("À quel kilométrage ?")} inputMode="numeric" placeholder={T("Facultatif")} valeur={km} changer={setKm} />
                {type === "entretien" && <Texte nom={T("Revient tous les … km")} aide={T("Vidange tous les 20 000 km, par exemple : le rappel suivant se crée tout seul.")} inputMode="numeric" placeholder={T("Facultatif")} valeur={tousKm} changer={setTousKm} />}
              </Formulaire>
            </div>
          </div>
        </Bloc>
  );

  return (
    <div className="space-y-2.5">
      {entretien && <SousOnglets nom={T("Suivi")} valeur={vue} changer={setVue} choix={[["faire", T("À faire")], ["garages", T("Garages et sinistres")], ["passe", T("Déjà fait")]]} />}
      {vue === "garages" && <Garages {...p} />}
      {vue === "passe" && <Passees {...p} />}
      {vue === "faire" && (
      <>
      <Bloc titre={T("Problèmes signalés")} range nombre={problemes.length} ouvert={problemes.length > 0}>
        {problemes.length === 0 && <p>{T("Aucun problème en cours.")}</p>}
        {problemes.map((m) => (
          <article key={m.id} className={`${carte} border-s-8 border-s-perte`}>
            {m.hs && <p className="font-semibold text-perte">{T("Hors service")}</p>}
            <p className="whitespace-pre-line">{m.texte}</p>
            <p className="text-sm text-gris">
              {[S(m.categorie), m.plaque, m.de, dateHeure(m.quand)].filter(Boolean).join(", ")}
            </p>
            <Fichier m={m} />
            <Partager texte={() => [m.plaque, S(m.categorie), m.texte, dateHeure(m.quand)]} />
            {entretien && (
              <Bouton style="clair" onClick={() => faire("probleme_regle", { p_message: m.id }, T("Problème réglé."))}>{T("C'est réglé")}</Bouton>
            )}
          </article>
        ))}
      </Bloc>

      <Envoyer {...p} />

      {entretien && echeances}
      <Consommations {...p} />
      {entretien && <Pneus {...p} />}
      {entretien && <CarnetPdf {...p} />}

      </>
      )}
    </div>
  );
}
