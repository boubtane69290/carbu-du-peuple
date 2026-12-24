"use client";
// Paquet 13 : véhicules. Relevé du kilométrage chaque semaine, coût par véhicule et par mois,
// changement de pneus, carnet d'entretien en PDF.
import { useEffect, useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { Bloc, Bouton, carte, Choix, entier, enKmPro, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { type DocumentDessin, partagerFichier, versPdf } from "@/lib/dessin-document";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { base, type PropsPro, type Vehicule } from "@/lib/pro";

const SEMAINE = 7 * 86_400_000;
const NOMS_PNEUS: Record<string, string> = { ete: "Pneus été", hiver: "Pneus hiver", quatre_saisons: "Pneus 4 saisons" };
const nombre = (s: string) => (s.trim() ? Number(s.replace(/\s/g, "").replace(",", ".")) : null);

/** À relever : le véhicule que j'ai, dont le kilométrage date de plus d'une semaine. */
export const aRelever = (v: Vehicule, moi: string) => v.trajet?.membre === moi && (!v.km_le || Date.now() - Date.parse(v.km_le) > SEMAINE);

/** Dans Ma journée : le relevé de la semaine, si l'entreprise le demande. */
export function ReleveKm({ t, faire }: PropsPro) {
  if (!t.structure.releve_km) return null;
  const liste = t.vehicules.filter((v) => aRelever(v, t.moi.id));
  if (!liste.length) return null;
  return (
    <Bloc titre={T("Relevé du kilométrage de la semaine")}>
      {liste.map((v) => <UnReleve key={v.id} v={v} faire={faire} />)}
    </Bloc>
  );
}

function UnReleve({ v, faire }: { v: Vehicule; faire: PropsPro["faire"] }) {
  const [km, setKm] = useState("");
  return (
    <Formulaire bouton={T("Enregistrer le kilométrage")} envoyer={async () => {
      const n = entier(km);
      if (n === null) return T("Le kilométrage doit être un nombre.");
      if (await faire("releve_km", { p_vehicule: v.id, p_km: n }, T("Merci, le kilométrage est noté."))) setKm("");
    }}>
      <p className="font-semibold">{nomVehicule(v)}</p>
      <Texte nom={T("Kilométrage affiché au compteur")} aide={T("Dernier relevé : {a}", { a: enKmPro(v.km) })} inputMode="numeric" valeur={km} changer={setKm} />
    </Formulaire>
  );
}

/** Réglage du responsable : demander le kilométrage chaque semaine. */
export function ReglageReleve({ t, faire, droit }: PropsPro) {
  if (!droit("trajets") || !t.vehicules.length) return null;
  const retard = t.vehicules.filter((v) => !v.km_le || Date.now() - Date.parse(v.km_le) > 2 * SEMAINE);
  return (
    <div className="space-y-1 rounded-lg bg-brume p-3">
      <Coche coche={!!t.structure.releve_km} changer={(c) => faire("releve_hebdo", { p_structure: t.structure.id, p_actif: c }, c ? T("Les conducteurs donneront leur kilométrage chaque semaine.") : T("Le relevé de la semaine est arrêté."))}>
        {T("Demander le kilométrage chaque semaine aux conducteurs")}
      </Coche>
      {t.structure.releve_km && retard.length > 0 && <p className="text-sm">{T("Pas de relevé depuis plus de 2 semaines : {a}", { a: retard.map(nomVehicule).join(", ") })}</p>}
    </div>
  );
}

interface CoutMois { vehicule: string; mois: string; carburant: number; frais: number; entretien: number; loyer: number }

/** Coût de chaque véhicule, mois par mois, sur 12 mois. */
export function CoutParMois({ t }: PropsPro) {
  const [l, setL] = useState<CoutMois[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [vehicule, setVehicule] = useState("");
  useEffect(() => {
    base<CoutMois[]>("cout_mois", { p_structure: t.structure.id }).then(setL, (e) => setErreur(e instanceof Error ? T(e.message) : ""));
  }, [t.structure.id]);
  const total = (x: CoutMois) => Number(x.carburant) + Number(x.frais) + Number(x.entretien) + Number(x.loyer);
  const nomMois = (m: string) => new Date(`${m}-15T12:00`).toLocaleDateString(locale(), { month: "short", year: "2-digit" });
  const liste = (l ?? []).filter((x) => !vehicule || x.vehicule === vehicule);
  const mois = [...new Set(liste.map((x) => x.mois))].sort().reverse();
  const parMois = mois.map((m) => {
    const d = liste.filter((x) => x.mois === m);
    const s = (k: keyof Omit<CoutMois, "vehicule" | "mois">) => d.reduce((a, x) => a + Number(x[k]), 0);
    return { m, carburant: s("carburant"), frais: s("frais"), entretien: s("entretien"), loyer: s("loyer"), total: d.reduce((a, x) => a + total(x), 0) };
  });
  const annee = parMois.reduce((a, x) => a + x.total, 0);
  return (
    <Bloc titre={T("Coût par véhicule et par mois")} range>
      {erreur && <p role="alert" className="text-perte">{erreur}</p>}
      {!l && !erreur && <p role="status">{T("Un instant…")}</p>}
      {l && (
        <>
          <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Tous les véhicules")} options={t.vehicules.map((v) => [v.id, nomVehicule(v)])} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-start text-gris"><th className="py-1 text-start">{T("Mois")}</th><th className="text-end">{T("Carburant")}</th><th className="text-end">{T("Entretien")}</th><th className="text-end">{T("Frais")}</th><th className="text-end">{T("Loyer")}</th><th className="text-end">{T("Total")}</th></tr></thead>
              <tbody>
                {parMois.map((x) => (
                  <tr key={x.m} className="border-t border-trait">
                    <td className="py-1">{nomMois(x.m)}</td>
                    <td className="text-end">{argent(x.carburant)}</td><td className="text-end">{argent(x.entretien)}</td><td className="text-end">{argent(x.frais)}</td><td className="text-end">{argent(x.loyer)}</td>
                    <td className="text-end font-extrabold">{argent(x.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="font-semibold">{T("Sur 12 mois : {a}, soit {b} par mois en moyenne.", { a: argent(annee), b: argent(annee / 12) })}</p>
        </>
      )}
    </Bloc>
  );
}

/** Pneus : la saison de chaque véhicule, et le changement noté dans le carnet. */
export function Pneus({ t, faire }: PropsPro) {
  const [ouvert, setOuvert] = useState("");
  if (!t.vehicules.length) return null;
  const mois = new Date().getMonth();
  const hiverBientot = mois >= 9 || mois <= 2;
  return (
    <Bloc titre={T("Pneus")} range nombre={t.vehicules.filter((v) => (hiverBientot ? v.pneus === "ete" : (mois >= 3 && mois <= 5 && v.pneus === "hiver"))).length || undefined}>
      <p className="text-sm">{hiverBientot ? T("Du 1er novembre au 31 mars, les pneus hiver (ou des chaînes) sont obligatoires dans les zones de montagne.") : T("Au printemps, repassez en pneus été : les pneus hiver s'usent vite quand il fait chaud.")}</p>
      <ul className="space-y-2">
        {t.vehicules.map((v) => (
          <li key={v.id} className={carte}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{nomVehicule(v)} · <span className="font-normal">{v.pneus ? T(NOMS_PNEUS[v.pneus]) : T("Pneus non indiqués")}</span></p>
              {ouvert !== v.id && <Bouton style="clair" onClick={() => setOuvert(v.id)}>{T("Changer les pneus")}</Bouton>}
            </div>
            {ouvert === v.id && <ChangerPneus v={v} t={t} faire={faire} fermer={() => setOuvert("")} />}
          </li>
        ))}
      </ul>
    </Bloc>
  );
}

function ChangerPneus({ v, t, faire, fermer }: { v: Vehicule; fermer: () => void } & Pick<PropsPro, "t" | "faire">) {
  const [saison, setSaison] = useState(v.pneus === "hiver" ? "ete" : "hiver");
  const [km, setKm] = useState("");
  const [cout, setCout] = useState("");
  const [garage, setGarage] = useState("");
  return (
    <Formulaire bouton={T("Noter le changement")} annuler={fermer} envoyer={async () => {
      const k = km.trim() ? entier(km) : null;
      if (km.trim() && k === null) return T("Le kilométrage doit être un nombre.");
      if (await faire("pneus", { p_vehicule: v.id, p_saison: saison, p_km: k, p_cout: nombre(cout), p_fournisseur: garage || null }, T("Changement de pneus noté dans le carnet."))) fermer();
    }}>
      <Choix nom={T("Pneus posés")} valeur={saison} changer={setSaison} options={[["hiver", T("Pneus hiver")], ["ete", T("Pneus été")], ["quatre_saisons", T("Pneus 4 saisons")]]} />
      <Texte nom={T("Kilométrage (facultatif)")} inputMode="numeric" valeur={km} changer={setKm} placeholder={String(v.km)} />
      <Texte nom={T("Coût (facultatif)")} inputMode="decimal" valeur={cout} changer={setCout} />
      {t.fournisseurs.length > 0 && <Choix nom={T("Garage")} valeur={garage} changer={setGarage} vide={T("Aucun")} options={t.fournisseurs.map((f) => [f.id, f.nom])} />}
    </Formulaire>
  );
}

interface Fait { quand: string; vehicule: string; libelle: string; cout: number | null; garage: string | null; numero: string }

/** Carnet d'entretien d'un véhicule en PDF : ce qui a été fait, et ce qui est prévu. */
export function CarnetPdf({ t }: PropsPro) {
  const [vehicule, setVehicule] = useState(t.vehicules[0]?.id ?? "");
  const [etat, setEtat] = useState("");
  if (!t.vehicules.length) return null;
  const creer = async () => {
    const v = t.vehicules.find((x) => x.id === vehicule);
    if (!v) return;
    setEtat(T("Un instant…"));
    try {
      const r = await base<{ faits: Fait[] }>("interventions", { p_structure: t.structure.id });
      const faits = r.faits.filter((f) => f.vehicule === v.id);
      const prevus = t.entretiens.filter((e) => e.vehicule === v.id);
      const total = faits.reduce((s, f) => s + Number(f.cout ?? 0), 0);
      const d: DocumentDessin = {
        logo: t.facturation?.logo || undefined,
        vendeur: [t.facturation?.raison || t.structure.nom],
        client: [],
        titre: T("Carnet d'entretien"),
        infos: [
          { texte: nomVehicule(v), gras: true },
          { texte: T("Kilométrage : {a}", { a: enKmPro(v.km) }) },
          ...(v.critair ? [{ texte: T("Vignette Crit'Air : {a}", { a: v.critair === "aucune" ? T("aucune") : v.critair }) }] : []),
          ...(v.pneus ? [{ texte: T(NOMS_PNEUS[v.pneus]) }] : []),
          { texte: T("Édité le {a}", { a: new Date().toLocaleDateString(locale()) }) },
        ],
        entetes: [T("Date"), T("Intervention"), T("Garage"), T("Coût")],
        lignes: [
          ...faits.map((f) => [new Date(f.quand).toLocaleDateString(locale()), f.libelle + (f.numero ? `\n${T("Facture n° {a}", { a: f.numero })}` : ""), f.garage ?? "", f.cout != null ? argent(Number(f.cout)) : ""]),
          ...prevus.map((e) => [T("Prévu"), e.libelle + `\n${[e.km !== null && T("À {a}", { a: enKmPro(e.km) }), e.le && T("avant le {a}", { a: new Date(`${e.le}T12:00`).toLocaleDateString(locale()) })].filter(Boolean).join(" · ")}`, "", e.cout != null ? argent(e.cout) : ""]),
        ],
        totaux: [{ libelle: T("Total des interventions"), valeur: argent(total), gras: true }],
        mentions: [{ texte: faits.length ? T("{a} intervention(s) notées dans l'application.", { a: faits.length }) : T("Aucune intervention notée pour le moment.") }],
        rtl: document.documentElement.dir === "rtl",
      };
      const nom = `carnet-${v.plaque.replace(/[^\w]+/g, "-")}.pdf`;
      const ok = await partagerFichier(nom, await versPdf(d), T("Carnet d'entretien"));
      setEtat(ok ? "" : T("Votre téléphone ne peut pas partager ce fichier : il est enregistré. Envoyez-le depuis vos fichiers."));
    } catch (e) {
      setEtat(e instanceof Error ? T(e.message) : T("Le fichier n'a pas pu être créé. Réessayez."));
    }
  };
  return (
    <Bloc titre={T("Carnet d'entretien (PDF)")} range>
      <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} options={t.vehicules.map((v) => [v.id, nomVehicule(v)])} />
      <Bouton onClick={creer}>{T("Créer le carnet en PDF")}</Bouton>
      {etat && <p role="status">{etat}</p>}
      <p className="text-sm text-gris">{T("Pratique pour la revente, l'assurance ou le garage : tout l'historique du véhicule sur une page.")}</p>
    </Bloc>
  );
}
