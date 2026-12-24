"use client";
// Atelier : voitures des clients, à vendre ou à livrer. Aucune case n'est obligatoire.
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import Partager from "@/components/Partager";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Bloc, Bouton, carte, champ, Champ, Choix, Formulaire, Texte, Plus } from "@/components/pro/ui";
import { BOITES, type ChampAtelier, ENERGIES_ATELIER, filtrer, type FiltresAtelier, SANS_FILTRE, SECTIONS, valeur, valeursDe } from "@/lib/atelier";
import { texteDate } from "@/lib/echeances";
import { locale, t as T } from "@/lib/langue";
import { MARQUES } from "@/lib/marques";
import { argent, avecSigne } from "@/lib/monnaie-pro";
import { partager } from "@/lib/partage";
import { type FicheAtelier, GARAGE, type PropsPro, STATUTS_ATELIER, type VoitureAtelier } from "@/lib/pro";
import { useStocke } from "@/lib/stockage";

const TOUS = ["a_voir", "panne", "devis", "pieces", "reparation", "prete", "a_vendre", "vendue", "a_livrer", "livree"];
const COULEURS: Record<string, string> = { panne: "border-s-perte", pieces: "border-s-signal", devis: "border-s-signal", prete: "border-s-gain", a_livrer: "border-s-gain" };
export const titre = (f: FicheAtelier) => [[f.marque, f.modele, f.version].filter(Boolean).join(" "), f.plaque].filter(Boolean).join(", ") || f.client || T("Voiture sans nom");
const nomChamp = (c: ChampAtelier) => avecSigne(T(c.nom));
/** Sur la fiche, la monnaie suit déjà le montant. */
const nomCourt = (c: ChampAtelier) => (c.genre === "montant" ? T(c.nom).replace(/\s*\(€\)/, "") : c.cle === "moteur" ? T("Moteur") : T(c.nom));

/** Ce qui est écrit, joliment. Un texte libre comme « à voir » reste tel quel. */
function lire(c: ChampAtelier, s: string) {
  const n = /^[\d\s.,'\u00a0\u202f]+$/.test(s) ? valeur(s) : null;
  if (c.genre === "montant") return n === null ? s : argent(n);
  if (c.cle === "km") return n === null ? s : `${n.toLocaleString(locale())} km`;
  if (c.genre === "date") return /^\d{4}-\d\d-\d\d$/.test(s) ? texteDate(s) : s;
  return c.choix?.includes(s) ? T(s) : s;
}

/* --------------------------------- Impression -------------------------------- */

type Impression = { genre: "client" | "complete"; v: VoitureAtelier } | { genre: "liste"; voitures: VoitureAtelier[] };

/** Feuille blanche, montrée seulement à l'imprimante. La fiche du client ne contient ni prix d'achat, ni panne, ni coordonnées. */
function Feuille({ quoi, garage, fini }: { quoi: Impression; garage: string; fini: () => void }) {
  useEffect(() => {
    const fin = () => fini();
    window.addEventListener("afterprint", fin);
    const d = setTimeout(() => window.print(), 100);
    return () => {
      clearTimeout(d);
      window.removeEventListener("afterprint", fin);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const jour = new Date().toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
  return createPortal(
    <div className="feuille font-sans">
      <p className="feuille-entete"><strong>{garage}</strong><span>{jour}</span></p>
      {quoi.genre === "liste" ? (
        <>
          <h1>{T("Nos voitures ({a})", { a: quoi.voitures.length })}</h1>
          <table>
            <thead><tr>{[T("Voiture"), T("Année"), T("Kilométrage"), T("Énergie"), T("Boîte de vitesses"), T("Couleur"), T("État"), T("Prix")].map((x) => <th key={x}>{x}</th>)}</tr></thead>
            <tbody>
              {quoi.voitures.map(({ id, statut, fiche: f }) => (
                <tr key={id}>
                  <td>{titre(f)}</td><td>{(f.circulation ?? "").slice(0, 4)}</td><td>{f.km && lire(KM, f.km)}</td><td>{f.energie && T(f.energie)}</td><td>{f.boite && T(f.boite)}</td><td>{f.couleur}</td><td>{STATUTS_ATELIER[statut]}</td><td>{f.prix && lire(PRIX, f.prix)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <>
          <h1>{[quoi.v.fiche.marque, quoi.v.fiche.modele, quoi.v.fiche.version].filter(Boolean).join(" ") || titre(quoi.v.fiche)}</h1>
          {quoi.v.fiche.prix && <p className="feuille-prix">{lire(PRIX, quoi.v.fiche.prix)}</p>}
          {quoi.genre === "complete" && <p>{STATUTS_ATELIER[quoi.v.statut]}</p>}
          {SECTIONS.map((s) => {
            const l = s.champs.filter((c) => quoi.v.fiche[c.cle] && c.cle !== "prix" && (quoi.genre === "complete" || !c.interne));
            return l.length === 0 ? null : (
              <section key={s.titre}>
                <h2>{T(s.titre)}</h2>
                <dl>{l.map((c) => <div key={c.cle} className={c.genre === "long" ? "large" : ""}><dt>{nomCourt(c)}</dt><dd>{lire(c, quoi.v.fiche[c.cle]!)}</dd></div>)}</dl>
              </section>
            );
          })}
        </>
      )}
    </div>,
    document.body,
  );
}
const KM = SECTIONS[0].champs.find((c) => c.cle === "km")!;
const PRIX = SECTIONS[3].champs[0];

/** Fiche à envoyer. Sans `tout`, les champs internes (prix d'achat, panne, client…) sont laissés de côté, comme à l'impression. */
const sansClient = (f: FicheAtelier) => titre({ ...f, client: undefined }); // sans marque ni plaque, le titre serait le nom du client
const texteFiche = (v: VoitureAtelier, tout: boolean) => [
  tout ? titre(v.fiche) : sansClient(v.fiche),
  v.fiche.prix && lire(PRIX, v.fiche.prix),
  ...SECTIONS.flatMap((s) => s.champs)
    .filter((c) => v.fiche[c.cle] && c.cle !== "prix" && (tout || !c.interne))
    .map((c) => `${nomCourt(c)} : ${lire(c, v.fiche[c.cle]!)}`),
];

/* ----------------------------------- Fiche ----------------------------------- */

function Fiche({ v, voitures, enregistrer, fermer }: { v?: VoitureAtelier; voitures: VoitureAtelier[]; enregistrer: (statut: string, f: FicheAtelier) => Promise<boolean>; fermer: () => void }) {
  const [statut, setStatut] = useState(v?.statut ?? "a_voir");
  const [f, setF] = useState<FicheAtelier>(v?.fiche ?? {});
  const ecrire = (cle: string) => (x: string) => setF((a) => ({ ...a, [cle]: x }));

  function saisie(c: ChampAtelier) {
    const commun = { nom: nomChamp(c), valeur: f[c.cle] ?? "", changer: ecrire(c.cle) };
    if (c.genre === "choix") return <Choix key={c.cle} {...commun} vide={T("Non précisé")} options={c.choix!.map((x) => [x, T(x)])} />;
    if (c.genre === "long")
      return (
        <Champ key={c.cle} nom={commun.nom}>
          <textarea className={`${champ} h-20 py-2`} maxLength={800} value={commun.valeur} onChange={(e) => commun.changer(e.currentTarget.value)} />
        </Champ>
      );
    const idees = c.cle === "marque" ? [...MARQUES] : c.choix ? [...new Set([...valeursDe(voitures, c.cle), ...c.choix.map((x) => T(x))])] : c.cle === "modele" || c.cle === "moteur" || c.cle === "emplacement" ? valeursDe(voitures, c.cle) : null;
    return (
      <div key={c.cle}>
        <Texte {...commun} maxLength={80} type={c.genre === "date" ? "date" : c.genre === "tel" ? "tel" : "text"} inputMode={c.genre === "nombre" ? "numeric" : c.genre === "montant" ? "decimal" : undefined} autoCapitalize={c.cle === "plaque" || c.cle === "vin" ? "characters" : undefined} list={idees ? `idees-${c.cle}` : undefined} />
        {idees && <datalist id={`idees-${c.cle}`}>{idees.map((x) => <option key={x} value={x} />)}</datalist>}
      </div>
    );
  }

  return (
    <div className={carte}>
      <p className="font-semibold">{T("Remplissez seulement ce que vous savez. Rien n'est obligatoire.")}</p>
      <Formulaire bouton={T("Enregistrer")} annuler={fermer} envoyer={async () => { if (await enregistrer(statut, f)) fermer(); }}>
        <Choix nom={T("Où en est la voiture ?")} valeur={statut} changer={setStatut} options={TOUS.map((s) => [s, STATUTS_ATELIER[s]])} />
        {SECTIONS.map((s, i) => {
          const remplis = s.champs.filter((c) => f[c.cle]?.trim()).length;
          return (
            <details key={s.titre} open={i === 0 || undefined} className="rounded-lg border border-trait">
              <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 px-3 font-extrabold">
                {T(s.titre)} <span className="text-sm font-normal text-gris">{remplis}/{s.champs.length}</span>
              </summary>
              <div className="space-y-3 px-3 pb-3">{s.champs.map(saisie)}</div>
            </details>
          );
        })}
      </Formulaire>
    </div>
  );
}

/* ----------------------------------- Filtres ---------------------------------- */

function Filtres({ voitures, x, changer }: { voitures: VoitureAtelier[]; x: FiltresAtelier; changer: (x: FiltresAtelier) => void }) {
  const actifs = (["marque", "energie", "boite", "couleur", "moteur", "prixMin", "prixMax", "kmMax", "anneeMin"] as const).filter((k) => x[k]).length;
  const met = (k: keyof FiltresAtelier) => (v: string) => changer({ ...x, [k]: v });
  const nombre = (s: string) => voitures.filter((v) => v.statut === s).length;
  return (
    <div className={carte}>
      <Texte nom={T("Chercher : immatriculation, marque, modèle, client…")} placeholder={T("AB-123-CD ou Clio grise")} type="search" valeur={x.texte} changer={met("texte")} />
      <Choix nom={T("Afficher")} valeur={x.statut} changer={met("statut")} vide={T("Toutes en cours ({a})", { a: voitures.length - nombre("livree") })} options={TOUS.filter(nombre).map((s) => [s, `${STATUTS_ATELIER[s]} (${nombre(s)})`])} />
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">{T("Prix, carburant, couleur, moteur…")}{actifs > 0 && ` (${actifs})`}</summary>
        <div className="grid grid-cols-2 items-end gap-3 pt-2">
          <Texte nom={avecSigne(T("Prix minimum (€)"))} inputMode="numeric" valeur={x.prixMin} changer={met("prixMin")} />
          <Texte nom={avecSigne(T("Prix maximum (€)"))} inputMode="numeric" valeur={x.prixMax} changer={met("prixMax")} />
          <Texte nom={T("Kilométrage maximum")} inputMode="numeric" valeur={x.kmMax} changer={met("kmMax")} />
          <Texte nom={T("Année minimum")} inputMode="numeric" valeur={x.anneeMin} changer={met("anneeMin")} />
          <Choix nom={T("Énergie")} valeur={x.energie} changer={met("energie")} vide={T("Toutes")} options={ENERGIES_ATELIER.map((e) => [e, T(e)])} />
          <Choix nom={T("Boîte de vitesses")} valeur={x.boite} changer={met("boite")} vide={T("Toutes")} options={BOITES.map((e) => [e, T(e)])} />
          <Choix nom={T("Marque")} valeur={x.marque} changer={met("marque")} vide={T("Toutes")} options={valeursDe(voitures, "marque").map((m) => [m, m])} />
          <Choix nom={T("Couleur")} valeur={x.couleur} changer={met("couleur")} vide={T("Toutes")} options={valeursDe(voitures, "couleur").map((m) => [m, m])} />
          <Texte nom={T("Moteur")} valeur={x.moteur} changer={met("moteur")} />
          <div className="col-span-2"><Choix nom={T("Trier par")} valeur={x.tri} changer={met("tri")} options={[["recent", T("Plus récente fiche")], ["prix", T("Prix, du moins cher")], ["prix-haut", T("Prix, du plus cher")], ["km", T("Moins de kilomètres")], ["annee", T("Année, la plus récente")]]} /></div>
        </div>
        {actifs > 0 && <p className="mt-2 text-sm text-gris">{T("Une voiture dont l'information manque n'est pas montrée.")}</p>}
      </details>
      {(actifs > 0 || x.texte || x.statut) && <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => changer({ ...SANS_FILTRE, tri: x.tri })}>{T("Effacer la recherche")}</button>}
    </div>
  );
}

/* ----------------------------------- Écran ------------------------------------ */

export default function Atelier({ t, faire }: PropsPro) {
  const voitures = t.atelier ?? [];
  const garage = t.structure.secteur === GARAGE;
  const [montre, setMontre] = useStocke<boolean>("pro-atelier", false);
  const [ouvert, setOuvert] = useState("");
  const [detail, setDetail] = useState("");
  const [x, setX] = useState(SANS_FILTRE);
  const [impression, setImpression] = useState<Impression | null>(null);
  const envoyer = (id: string | null, statut: string, f: FicheAtelier | null, succes: string) => faire("atelier", { p_structure: t.structure.id, p_id: id, p_statut: statut, p_fiche: f }, succes);

  if (!garage && !montre) {
    if (!voitures.length) return null;
    return (
      <div className="mb-6">
        <Bouton style="clair" onClick={() => setMontre(true)}>{T("Atelier : à réparer, à vendre, à livrer ({a})", { a: voitures.filter((v) => v.statut !== "livree").length })}</Bouton>
      </div>
    );
  }
  const liste = filtrer(voitures, x);

  return (
    <div className="mb-8">
      <Bloc titre={T("Atelier")}>
        <p>{T("Les voitures à réparer, à vendre ou à livrer.")}</p>
        {ouvert === "neuve" ? <Fiche voitures={voitures} fermer={() => setOuvert("")} enregistrer={(s, f) => envoyer(null, s, f, T("Voiture ajoutée."))} /> : <Bouton onClick={() => setOuvert("neuve")}>{T("Ajouter une voiture")}</Bouton>}
        {voitures.length > 0 && (
          <>
            <Filtres voitures={voitures} x={x} changer={setX} />
            <p role="status" className="font-semibold">{liste.length === 0 ? T("Aucune voiture ne correspond.") : T("Voitures trouvées : {a}", { a: liste.length })}</p>
            {liste.length > 0 && <Bouton style="clair" onClick={() => setImpression({ genre: "liste", voitures: liste })}>{T("Imprimer cette liste")}</Bouton>}
            {liste.length > 0 && <Partager large nom={T("Partager cette liste")} texte={() => [T("Nos voitures ({a})", { a: liste.length }), t.structure.nom, ...liste.map(({ fiche: f }) => [sansClient(f), f.circulation?.slice(0, 4), f.km && lire(KM, f.km), f.energie && T(f.energie), f.boite && T(f.boite), f.prix && lire(PRIX, f.prix)].filter(Boolean).join(", "))]} />}
          </>
        )}
        <ul className="space-y-3">
          {liste.map((v) => {
            const f = v.fiche;
            if (ouvert === v.id) return <li key={v.id}><Fiche v={v} voitures={voitures} fermer={() => setOuvert("")} enregistrer={(s, y) => envoyer(v.id, s, y, T("Voiture enregistrée."))} /></li>;
            const resume = [f.circulation?.slice(0, 4), f.km && lire(KM, f.km), f.energie && T(f.energie), f.moteur, f.boite && T(f.boite), f.couleur].filter(Boolean).join(", ");
            const tous = SECTIONS.flatMap((s) => s.champs).filter((c) => f[c.cle]);
            return (
              <li key={v.id} className={`${carte} border-s-8 ${COULEURS[v.statut] ?? ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 text-lg font-semibold wrap-anywhere">{titre(f)}</h3>
                  {f.prix && <p className="shrink-0 text-lg font-extrabold">{lire(PRIX, f.prix)}</p>}
                </div>
                {resume && <p className="wrap-anywhere">{resume}</p>}
                {f.panne && <p className="whitespace-pre-line text-perte wrap-anywhere">{f.panne}</p>}
                {f.client && <p className="wrap-anywhere">{f.client}</p>}
                <Choix nom={T("Où en est la voiture ?")} valeur={v.statut} changer={(s) => envoyer(v.id, s, f, T("Voiture enregistrée."))} options={TOUS.map((s) => [s, STATUTS_ATELIER[s]])} />
                {v.statut === "prete" && f.tel && telValable(f.tel) && (
                  <div className="space-y-1">
                    <p className="font-semibold">{T("Dire au client que sa voiture est prête")}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <a href={lienWhatsApp(f.tel, T("Bonjour, votre voiture est prête ({a}). Vous pouvez venir la chercher. {b}", { a: titre(f), b: t.structure.nom }))} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-lg bg-[#0a6b40] px-3 font-semibold text-white">WhatsApp</a>
                      <a href={lienSms(f.tel, T("Bonjour, votre voiture est prête ({a}). Vous pouvez venir la chercher. {b}", { a: titre(f), b: t.structure.nom }))} className="flex min-h-12 items-center justify-center rounded-lg border border-asphalte bg-white px-3 font-semibold">{T("SMS")}</a>
                    </div>
                  </div>
                )}
                {detail === v.id && (
                  <dl className="space-y-1 border-t border-trait pt-3">
                    {tous.map((c) => (
                      <div key={c.cle}>
                        <dt className="inline text-gris">{nomCourt(c)} : </dt>
                        <dd className="inline font-semibold whitespace-pre-line wrap-anywhere">{lire(c, f[c.cle]!)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <Bouton style="clair" onClick={() => setOuvert(v.id)}>{T("Modifier")}</Bouton>
                  {f.tel && <a href={`tel:${f.tel.replace(/[^\d+]/g, "")}`} className="flex min-h-12 items-center justify-center rounded-lg border border-gris/60 bg-white px-3 font-semibold">{T("Appeler")}</a>}
                  {tous.length > 0 && <Bouton style="clair" aria-expanded={detail === v.id} onClick={() => setDetail(detail === v.id ? "" : v.id)}>{detail === v.id ? T("Fermer") : T("Toute la fiche")}</Bouton>}
                </div>
                <Partager nom={T("Partager la fiche")} texte={() => texteFiche(v, false)} />
                <Plus>
                  <p className="text-sm text-gris">{T("« Partager la fiche » n'envoie ni le prix d'achat, ni la panne, ni les coordonnées du client.")}</p>
                  <Partager nom={T("Partager toute la fiche, avec les informations privées")} texte={() => texteFiche(v, true)} />
                  <div className="grid grid-cols-2 gap-2">
                    <Bouton style="clair" onClick={() => partager(v.statut === "prete" ? T("Bonjour, votre voiture est prête ({a}). Vous pouvez venir la chercher. {b}", { a: titre(f), b: t.structure.nom }) : T("Bonjour, des nouvelles de votre voiture ({a}) : {b}. {c}", { a: titre(f), b: STATUTS_ATELIER[v.statut], c: t.structure.nom }))}>{T("Prévenir le client")}</Bouton>
                    <Bouton style="clair" onClick={() => setImpression({ genre: "client", v })}>{T("Imprimer pour le client")}</Bouton>
                    <Bouton style="clair" onClick={() => setImpression({ genre: "complete", v })}>{T("Imprimer pour le garage")}</Bouton>
                    <Bouton style="clair" onClick={() => confirm(T("Supprimer cette voiture de l'atelier ? C'est définitif.")) && envoyer(v.id, v.statut, null, T("Voiture supprimée."))}>{T("Supprimer")}</Bouton>
                  </div>
                </Plus>
              </li>
            );
          })}
        </ul>
        {!garage && <Bouton style="clair" onClick={() => setMontre(false)}>{T("Fermer l'atelier")}</Bouton>}
      </Bloc>
      {impression && <Feuille quoi={impression} garage={t.structure.nom} fini={() => setImpression(null)} />}
    </div>
  );
}
