"use client";
// Chantiers : la fiche (adresse, client, note), les tâches à cocher, les matériaux, et la liste de courses de l'équipe.
// Le contenu des camionnettes se règle dans la fiche du véhicule et se vérifie à la prise et au retour.
import { Rentabilite } from "@/components/pro/Rentable43";
import { APrevoirChezClient } from "@/components/pro/Fidelite21";
import { cache, EquipeChantier } from "@/components/pro/Roles18";
import { FilChantier, nonLus } from "@/components/pro/Fil17";
import { Dicter, suite } from "@/components/pro/Dicter";
import { DocumentsChantier, PhotosChantier } from "@/components/pro/DocsChantier";
import { useEffect, useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { Bloc, Bouton, carte, Choix, Formulaire, SousOnglets, Texte } from "@/components/pro/ui";
import { locale, t as T } from "@/lib/langue";
import { partager } from "@/lib/partage";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { argent } from "@/lib/monnaie-pro";
import { enHeures } from "@/components/pro/Heures";
import { MODELES_CHANTIER } from "@/lib/modeles-chantier";
import { AccesChantier, ClesChantier } from "@/components/pro/Acces";
import { VerifChantier } from "@/components/pro/Logistique";
import { affiche, base, type Element, type LigneVente, type Projet, type PropsPro, type Sorte, type Tableau } from "@/lib/pro";

const chef = (droit: PropsPro["droit"]) => droit("trajets") || droit("equipe") || droit("entretien") || droit("comptabilite");
const nombre = (s: string) => (s.trim() ? Number(s.replace(/\s/g, "").replace(",", ".")) : null);
const enTexte = (n: number | null) => (n === null ? "" : n.toLocaleString(locale()));
const jour = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "short" });
export const liste = (t: Tableau, sorte: Sorte, f: (e: Element) => boolean = () => true) => (t.elements ?? []).filter((e) => e.sorte === sorte && f(e));
const FINI: Record<string, Element["etat"]> = { tache: "fait", course: "achete", materiau: "pose", bord: "fait", stock: "fait", outil: "fait" };

/** Liens pour y aller : Waze et Google Maps, d'après l'adresse écrite. */
export function YAller({ adresse }: { adresse: string }) {
  if (!adresse.trim()) return null;
  const q = encodeURIComponent(adresse);
  const lien = "inline-flex min-h-11 items-center font-semibold text-route underline underline-offset-4";
  return (
    <p className="flex flex-wrap gap-x-5">
      <a className={lien} target="_blank" rel="noopener noreferrer" href={`https://waze.com/ul?q=${q}&navigate=yes`}>{T("Y aller avec Waze")}</a>
      <a className={lien} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${q}`}>{T("Y aller avec Google Maps")}</a>
    </p>
  );
}

/** Ajouter une ligne : seulement le nom, la quantité et le prix si la liste en a besoin. */
function Ajouter({ t, faire, sorte, projet, vehicule, droit }: PropsPro & { sorte: Sorte; projet?: string | null; vehicule?: string }) {
  const [libelle, setLibelle] = useState("");
  const [qte, setQte] = useState("");
  const [unite, setUnite] = useState("");
  const [prix, setPrix] = useState("");
  const [seuil, setSeuil] = useState("");
  const [pour, setPour] = useState(projet ?? "");
  const quantites = sorte !== "tache" && sorte !== "outil";
  const avecPrix = sorte === "materiau" && (droit("trajets") || droit("comptabilite")) && !cache(t, "prix");
  const NOMS: Record<Sorte, string> = { tache: "Tâche à faire", materiau: "Matériau", course: "À acheter", bord: "Matériel ou produit à bord", stock: "Article du stock", outil: "Outil" };
  return (
    <Formulaire bouton={T("Ajouter")} envoyer={async () => {
      if (!libelle.trim()) return T("Écrivez ce qu'il faut.");
      const q = nombre(qte), p = nombre(prix), s = nombre(seuil);
      if ([q, p, s].some((x) => x !== null && !Number.isFinite(x))) return T("Une quantité ou un prix n'est pas valable.");
      const ok = await faire("element", { p_structure: t.structure.id, p_id: null, p_sorte: sorte, p_projet: pour || null, p_vehicule: vehicule ?? null, p_libelle: libelle, p_quantite: q, p_unite: unite, p_prix: p, p_seuil: s }, T("Ajouté."));
      if (ok) { setLibelle(""); setQte(""); setPrix(""); setSeuil(""); }
    }}>
      <Texte nom={T(NOMS[sorte])} maxLength={200} valeur={libelle} changer={setLibelle} />
      {(sorte === "tache" || sorte === "course" || sorte === "materiau") && <Dicter ajouter={(x) => setLibelle(suite(libelle, x))} />}
      {quantites && (
        <div className="grid grid-cols-2 gap-2">
          <Texte nom={T("Quantité")} inputMode="decimal" placeholder={T("Facultatif")} valeur={qte} changer={setQte} />
          <Texte nom={T("Unité")} placeholder={T("sacs, m², litres…")} maxLength={20} valeur={unite} changer={setUnite} />
        </div>
      )}
      {avecPrix && <Texte nom={T("Prix unitaire HT (facultatif)")} inputMode="decimal" valeur={prix} changer={setPrix} />}
      {sorte === "stock" && <Texte nom={T("Prévenir quand il en reste moins de")} inputMode="decimal" placeholder={T("Facultatif")} valeur={seuil} changer={setSeuil} />}
      {sorte === "course" && projet === undefined && t.projets.some((x) => x.actif) && (
        <Choix nom={T("Pour quel chantier ?")} valeur={pour} changer={setPour} vide={T("Aucun")} options={t.projets.filter((x) => x.actif).map((x) => [x.id, x.nom])} />
      )}
    </Formulaire>
  );
}

/** Une liste à cocher. Ce qui est fait reste visible 30 jours, en gris, avec qui l'a fait. */
export function Liste({ elements, faire, droit, t, vide }: PropsPro & { elements: Element[]; vide: string }) {
  const a = elements.filter((e) => e.etat !== FINI[e.sorte] && !(e.sorte === "materiau" && e.etat === "pose"));
  const b = elements.filter((e) => !a.includes(e));
  if (elements.length === 0) return <p className="text-gris">{T(vide)}</p>;
  const supprimer = (e: Element) => (chef(droit) || e.cree_par === t.moi.id) && (
    <button type="button" onClick={() => confirm(T("Supprimer « {a} » ?", { a: e.libelle })) && faire("supprimer_element", { p_id: e.id }, T("Supprimé."))} className="min-h-11 shrink-0 px-2 text-sm font-semibold underline underline-offset-4">{T("Supprimer")}</button>
  );
  const qte = (e: Element) => (e.quantite !== null ? ` · ${enTexte(e.quantite)} ${e.unite}`.trimEnd() : "");
  return (
    <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
      {[...a, ...b].map((e) => {
        const fini = b.includes(e);
        return (
          <li key={e.id} className="flex items-start gap-2 px-3 py-1">
            <div className="min-w-0 flex-1">
              {e.sorte === "materiau" ? (
                <>
                  <p className={`pt-2 font-semibold wrap-anywhere ${fini ? "text-gris line-through" : ""}`}>{e.libelle}{qte(e)}{e.prix_ht !== null && ` · ${argent(e.prix_ht * (e.quantite ?? 1))}`}</p>
                  <div className="flex flex-wrap gap-1 py-1" role="group" aria-label={e.libelle}>
                    {([["a_faire", "À acheter"], ["achete", "Acheté"], ["pose", "Posé"]] as const).map(([x, n]) => (
                      <button key={x} type="button" aria-pressed={e.etat === x} onClick={() => e.etat !== x && faire("element_etat", { p_id: e.id, p_etat: x }, T("C'est noté."))}
                        className={`min-h-9 rounded-full border-2 px-3 text-sm font-semibold ${e.etat === x ? "border-route bg-route text-white" : "border-gris/50"}`}>{T(n)}</button>
                    ))}
                  </div>
                </>
              ) : (
                <Coche coche={fini} changer={(c) => faire("element_etat", { p_id: e.id, p_etat: c ? FINI[e.sorte] : "a_faire" }, c ? T("C'est noté.") : T("Remis à faire."))}>
                  <span className={`wrap-anywhere ${fini ? "text-gris line-through" : "font-semibold"}`}>{e.libelle}{qte(e)}</span>
                </Coche>
              )}
              {fini && e.fait_par && e.fait_le && <p className="pb-2 text-sm text-gris">{T("{a}, le {b}", { a: e.fait_par, b: jour(e.fait_le) })}</p>}
              {e.sorte === "course" && e.projet && <p className="pb-2 text-sm text-gris">{t.projets.find((x) => x.id === e.projet)?.nom}</p>}
            </div>
            {supprimer(e)}
          </li>
        );
      })}
    </ul>
  );
}

/** Ce que rapporte le chantier : facturé moins matériaux, carburant et frais. Sans la main-d'œuvre. */
function Marge({ t, p, materiaux }: { t: Tableau; p: Projet; materiaux: number }) {
  const ventes = (t.ventes ?? []).filter((v) => v.objet.trim() === p.nom && v.statut !== "brouillon");
  const facture = ventes.filter((v) => v.type !== "devis").reduce((s, v) => s + v.ht, 0);
  const devis = ventes.filter((v) => v.type === "devis" && v.statut === "accepte").reduce((s, v) => s + v.ht, 0);
  const recette = facture || devis;
  const carburant = (t.tickets ?? []).filter((x) => x.projet === p.nom).reduce((s, x) => s + x.montant / (1 + (x.taux ?? 20) / 100), 0);
  const frais = (t.frais ?? []).filter((x) => x.projet === p.nom).reduce((s, x) => s + x.montant - (x.tva ?? 0), 0);
  const depenses = materiaux + carburant + frais;
  if (!recette && !depenses) return null;
  const ligne = (n: string, v: number, gras = false) => <p className={`flex justify-between gap-3 ${gras ? "text-lg font-extrabold" : ""}`}><span>{n}</span><span>{argent(v)}</span></p>;
  return (
    <div className="space-y-1 rounded-lg bg-brume p-3">
      <h4 className="font-extrabold">{T("Marge du chantier (HT)")}</h4>
      {ligne(facture ? T("Facturé") : T("Devis accepté"), recette)}
      {ligne(T("Matériaux"), -materiaux)}
      {carburant > 0 && ligne(T("Carburant"), -carburant)}
      {frais > 0 && ligne(T("Autres frais"), -frais)}
      {ligne(T("Reste"), recette - depenses, true)}
      <p className="text-sm text-gris">{T("Sans la main-d'œuvre. Les devis et factures comptent si leur objet est le nom du chantier.")}</p>
    </div>
  );
}

/** Un lien pour un sous-traitant : il voit ce chantier seulement, sans prix ni client, et coche ses tâches. */
function SousTraitant({ faire, p }: Pick<PropsPro, "t" | "faire"> & { p: Projet }) {
  const [nom, setNom] = useState(p.lien_nom ?? "");
  const [ouvert, setOuvert] = useState(false);
  const [info, setInfo] = useState("");
  const envoyer = async (lien: string) => {
    await partager([T("Bonjour {a}, voici le chantier « {b} » :", { a: p.lien_nom || nom, b: p.nom }), T("Vous y trouvez l'adresse, les tâches et les matériaux. Cochez les tâches faites."), `${location.origin}/chantier#${lien}`].join("\n"));
  };
  if (p.lien) return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <p>{T("Accès ouvert pour {a}.", { a: p.lien_nom ?? "" })}</p>
      <div className="grid grid-cols-2 gap-2">
        <Bouton style="clair" onClick={() => envoyer(p.lien!)}>{T("Envoyer le lien")}</Bouton>
        <Bouton style="clair" onClick={() => confirm(T("Couper l'accès de {a} ? Le lien ne marchera plus.", { a: p.lien_nom ?? "" })) && faire("lien_chantier", { p_id: p.id, p_nom: "", p_couper: true }, T("Accès coupé."))}>{T("Couper l'accès")}</Bouton>
      </div>
    </div>
  );
  if (!ouvert) return <button type="button" onClick={() => setOuvert(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Donner accès à un sous-traitant")}</button>;
  return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <p className="text-sm">{T("Il verra l'adresse, la note, les tâches et les matériaux de ce chantier seulement. Pas les prix, pas le client, pas le reste de l'entreprise.")}</p>
      <Formulaire bouton={T("Créer le lien")} annuler={() => setOuvert(false)} envoyer={async () => {
        if (nom.trim().length < 2) return T("Écrivez le nom du sous-traitant.");
        try {
          const lien = await base<string>("lien_chantier", { p_id: p.id, p_nom: nom, p_couper: false });
          await envoyer(lien);
          await faire("fiche_chantier", { p_id: p.id, p_adresse: p.adresse ?? "", p_client: p.client ?? null, p_note: p.note ?? "" }, T("Lien créé. Vous pouvez couper l'accès à tout moment."));
          setOuvert(false);
        } catch (e) {
          setInfo(e instanceof Error ? e.message : "");
        }
      }}>
        <Texte nom={T("Nom du sous-traitant")} maxLength={120} valeur={nom} changer={setNom} />
      </Formulaire>
      {info && <p role="alert" className="text-perte">{info}</p>}
    </div>
  );
}

/** Un chantier vide démarre avec une liste type : tâches et matériaux, à adapter ensuite. */
function AvecModele({ t, faire, p }: PropsPro & { p: Projet }) {
  const [choix, setChoix] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const remplir = async () => {
    const m = MODELES_CHANTIER.find((x) => x.nom === choix);
    if (!m || envoi) return;
    setEnvoi(true);
    const lignes = [...m.taches.map((x) => ["tache", x, null, ""] as const), ...m.materiaux.map(([x, q, u]) => ["materiau", x, q, u] as const)];
    try {
      for (const [sorte, libelle, q, u] of lignes.slice(0, -1)) await base("element", { p_structure: t.structure.id, p_id: null, p_sorte: sorte, p_projet: p.id, p_vehicule: null, p_libelle: T(libelle), p_quantite: q, p_unite: u, p_prix: null, p_seuil: null });
      const [sorte, libelle, q, u] = lignes[lignes.length - 1];
      await faire("element", { p_structure: t.structure.id, p_id: null, p_sorte: sorte, p_projet: p.id, p_vehicule: null, p_libelle: T(libelle), p_quantite: q, p_unite: u, p_prix: null, p_seuil: null }, T("Liste « {a} » ajoutée. Adaptez-la à ce chantier.", { a: T(m.nom) }));
    } catch {
      await faire("tableau", { p_structure: t.structure.id }, "");
    } finally {
      setEnvoi(false);
    }
  };
  return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <Choix nom={T("Démarrer avec une liste type")} valeur={choix} changer={setChoix} vide={T("Choisir")} options={MODELES_CHANTIER.map((m) => [m.nom, T(m.nom)])} />
      {choix && <Bouton style="clair" onClick={remplir}>{envoi ? T("Un instant…") : T("Ajouter les tâches et les matériaux")}</Bouton>}
    </div>
  );
}

/** Idée 41 : la durée prévue du chantier et le temps déjà passé par l'équipe. */
function PrevuPasse({ t, faire, p }: Pick<PropsPro, "t" | "faire"> & { p: Projet }) {
  const [saisie, setSaisie] = useState<string | null>(null);
  const passe = p.passe_min ?? (t.pointages ?? []).filter((x) => x.projet === p.id).reduce((s, x) => s + Math.max(0, Math.round(((x.fin ? Date.parse(x.fin) : Date.now()) - Date.parse(x.debut)) / 60000) - x.pause), 0);
  const prevu = p.prevu ? Number(p.prevu) * 60 : null;
  const pct = prevu ? Math.min(100, Math.round((passe / prevu) * 100)) : 0;
  const depasse = prevu !== null && passe > prevu;
  return (
    <section className="space-y-1 rounded-lg bg-brume p-3" aria-label={T("Temps du chantier")}>
      <p className="font-semibold">{prevu ? T("Temps passé : {a} sur {b} prévues", { a: enHeures(passe), b: enHeures(prevu) }) : T("Temps passé : {a}", { a: enHeures(passe) })}</p>
      {prevu && <div className="h-3 overflow-hidden rounded-full bg-white" role="img" aria-label={T("{a} % du temps prévu", { a: Math.round((passe / prevu) * 100) })}><div className={`h-full ${depasse ? "bg-perte" : "bg-gain"}`} style={{ width: `${pct}%` }} /></div>}
      {depasse && <p className="text-sm font-semibold text-perte">{T("Dépassement de {a}", { a: enHeures(passe - prevu!) })}</p>}
      {saisie === null ? <button type="button" onClick={() => setSaisie(p.prevu ? String(p.prevu).replace(".", ",") : "")} className="min-h-11 text-sm font-semibold underline underline-offset-4">{prevu ? T("Changer la durée prévue") : T("Indiquer la durée prévue")}</button> : (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Texte nom={T("Durée prévue (heures)")} inputMode="decimal" placeholder={T("Aucune")} valeur={saisie} changer={setSaisie} /></div>
          <Bouton onClick={async () => { const n = saisie.trim() ? Number(saisie.replace(",", ".")) : null; if (n !== null && !(n >= 0.5)) return; if (await faire("heures_prevues", { p_projet: p.id, p_heures: n }, T("Enregistré."))) setSaisie(null); }}>{T("Enregistrer")}</Bouton>
        </div>
      )}
    </section>
  );
}

function Fiche({ p, t, faire, droit, fermer, aller }: PropsPro & { p: Projet; fermer: () => void; aller?: () => void }) {
  const [vue, setVue] = useState<"tache" | "materiau" | "course" | "photos" | "documents" | "discussion">(() => (nonLus(t, p.id).length ? "discussion" : "tache"));
  const [modifier, setModifier] = useState(false);
  const [adresse, setAdresse] = useState(p.adresse ?? "");
  const [client, setClient] = useState(p.client ?? "");
  const [note, setNote] = useState(p.note ?? "");
  const c = p.client_nom ? { nom: p.client_nom, telephone: p.client_telephone ?? "" } : null;
  const materiaux = liste(t, "materiau", (e) => e.projet === p.id);
  const total = materiaux.reduce((s, e) => s + (e.prix_ht ?? 0) * (e.quantite ?? 1), 0);
  const peutDevis = droit("comptabilite") && !cache(t, "devis") && materiaux.length > 0;
  const versVentes = (type: "devis" | "facture", lignes: LigneVente[]) => {
    try { sessionStorage.setItem("fx-devis-depart", JSON.stringify({ __type: type, lignes, objet: p.nom, client_id: p.client ?? null, details: { chantier: p.nom } })); } catch {}
    aller?.();
  };
  const versDevis = () => versVentes("devis", materiaux.map((e) => ({ designation: e.libelle, quantite: e.quantite ?? 1, unite: e.unite || "u", prix_ht: e.prix_ht ?? 0, tva: 20 })));
  return (
    <div className={`${carte} border-s-8 border-s-route`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-xl font-extrabold wrap-anywhere">{p.nom}</h3>
        <button type="button" onClick={fermer} className="min-h-11 shrink-0 font-semibold underline underline-offset-4">{T("Fermer")}</button>
      </div>
      {p.adresse && <p>{p.adresse}</p>}
      <YAller adresse={p.adresse ?? ""} />
      {p.adresse && <MeteoChantier adresse={p.adresse} />}
      {c && (
        <p>
          {T("Client : {a}", { a: c.nom })}
          {c.telephone && <> · <a className="font-semibold underline underline-offset-4" href={`tel:${c.telephone.replace(/\s/g, "")}`}>{c.telephone}</a></>}
        </p>
      )}
      {c?.telephone && <EnRoute t={t} tel={c.telephone} />}
      {p.note && <p className="whitespace-pre-line rounded-lg bg-brume p-3">{p.note}</p>}
      <APrevoirChezClient pref={p.client_pref} />
      {(droit("equipe") || droit("comptabilite") || droit("trajets")) && <PrevuPasse t={t} faire={faire} p={p} />}
      {droit("comptabilite") && !cache(t, "prix") && !cache(t, "marges") && <Rentabilite t={t} p={p} />}
      {droit("comptabilite") && <DocsDuChantier t={t} p={p} ouvrir={() => aller?.()} />}
      {affiche(t, "stock") && <VerifChantier t={t} faire={faire} droit={droit} projet={p} />}
      {(droit("trajets") || droit("equipe")) && <EquipeChantier t={t} faire={faire} p={p} />}
      <AccesChantier p={p} faire={faire} chef={chef(droit)} />
      <ClesChantier t={t} faire={faire} p={p} chef={droit("trajets") || droit("equipe")} />
      {chef(droit) && !modifier && <Bouton style="clair" onClick={() => setModifier(true)}>{p.adresse || p.note || c ? T("Modifier l'adresse, le client, la note") : T("Ajouter l'adresse, le client, une note")}</Bouton>}
      {modifier && (
        <Formulaire bouton={T("Enregistrer")} annuler={() => setModifier(false)} envoyer={async () => {
          if (await faire("fiche_chantier", { p_id: p.id, p_adresse: adresse, p_client: client || null, p_note: note }, T("Fiche enregistrée."))) setModifier(false);
        }}>
          <Texte nom={T("Adresse du chantier")} autoComplete="off" maxLength={300} valeur={adresse} changer={setAdresse} />
          {(t.clients ?? []).length > 0 && <Choix nom={T("Client")} valeur={client} changer={setClient} vide={T("Aucun")} options={(t.clients ?? []).map((x) => [x.id, x.nom])} />}
          <label className="block">
            <span className="block">{T("Note pour l'équipe")}</span>
            <textarea value={note} maxLength={2000} rows={3} onChange={(e) => setNote(e.currentTarget.value)} placeholder={T("Code du portail, horaires, personne à appeler…")} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3" />
            <Dicter ajouter={(x) => setNote(suite(note, x))} />
          </label>
        </Formulaire>
      )}
      {(droit("trajets") || droit("equipe")) && <SousTraitant t={t} faire={faire} p={p} />}
      {chef(droit) && liste(t, "tache", (e) => e.projet === p.id).length + materiaux.length === 0 && <AvecModele {...{ t, faire, droit }} p={p} />}
      {chef(droit) && <button type="button" onClick={() => confirm(T("Créer un nouveau chantier avec les mêmes tâches et matériaux ?")) && faire("dupliquer_chantier", { p_id: p.id }, T("Chantier copié : « {a} (copie) ». Ajoutez son adresse.", { a: p.nom }))} className="min-h-11 font-semibold underline underline-offset-4">{T("Dupliquer ce chantier")}</button>}
      <SousOnglets nom={T("Listes du chantier")} valeur={vue} changer={setVue} choix={[
        ["tache", `${T("Tâches")} (${liste(t, "tache", (e) => e.projet === p.id && e.etat === "a_faire").length})`],
        ["materiau", `${T("Matériaux")} (${materiaux.filter((e) => e.etat === "a_faire").length})`],
        ["course", `${T("Courses")} (${liste(t, "course", (e) => e.projet === p.id && e.etat === "a_faire").length})`],
        ["photos", `${T("Photos")} (${(t.photos_chantier ?? []).filter((x) => x.projet === p.id).length})`],
        ["documents", T("Bons et PV")],
        ["discussion", nonLus(t, p.id).length ? `${T("Discussion")} (${nonLus(t, p.id).length})` : T("Discussion")],
      ]} />
      {vue === "tache" && <Liste t={t} faire={faire} droit={droit} elements={liste(t, "tache", (e) => e.projet === p.id)} vide="Aucune tâche. Ajoutez ce qu'il faut faire sur ce chantier." />}
      {vue === "materiau" && (
        <>
          <Liste t={t} faire={faire} droit={droit} elements={materiaux} vide="Aucun matériau. Ajoutez ce qu'il faut pour ce chantier." />
          {total > 0 && <p className="font-semibold">{T("Total des matériaux : {a} HT", { a: argent(total) })}</p>}
          {peutDevis && <Bouton style="clair" onClick={versDevis}>{T("Faire un devis avec ces matériaux")}</Bouton>}
        </>
      )}
      {vue === "course" && <Liste t={t} faire={faire} droit={droit} elements={liste(t, "course", (e) => e.projet === p.id)} vide="Rien à acheter pour ce chantier." />}
      {vue === "materiau" && droit("comptabilite") && !cache(t, "marges") && <Marge t={t} p={p} materiaux={total} />}
      {vue === "photos" && <PhotosChantier t={t} faire={faire} droit={droit} p={p} />}
      {vue === "discussion" && <FilChantier t={t} faire={faire} droit={droit} p={p} />}
      {vue === "documents" && <DocumentsChantier t={t} faire={faire} droit={droit} p={p} aller={versVentes} />}
      {(vue === "tache" || vue === "materiau" || vue === "course") && <Ajouter t={t} faire={faire} droit={droit} sorte={vue} projet={p.id} key={vue} />}
    </div>
  );
}

const ligneAchat = (e: Element) => `- ${e.libelle}${e.quantite != null ? ` : ${String(e.quantite).replace(".", ",")}${e.unite ? ` ${e.unite}` : ""}` : ""}`;

/** Avant d'aller chez le fournisseur : tous les matériaux à acheter, chantier par chantier. */
function MateriauxPartout(props: PropsPro & { actifs: Projet[] }) {
  const { t, actifs } = props;
  const [voir, setVoir] = useState(false);
  const groupes = actifs.map((p) => ({ p, e: liste(t, "materiau", (e) => e.projet === p.id && e.etat === "a_faire") })).filter((g) => g.e.length > 0);
  const n = groupes.reduce((s, g) => s + g.e.length, 0);
  if (n === 0) return null;
  const texte = [T("Matériaux à acheter"), ...groupes.flatMap((g) => ["", g.p.nom, ...g.e.map(ligneAchat)])].join("\n");
  return (
    <div className={carte}>
      <button type="button" aria-expanded={voir} onClick={() => setVoir(!voir)} className="flex min-h-11 w-full items-center justify-between gap-3 text-start">
        <span className="text-lg font-extrabold">{T("Matériaux à acheter sur tous les chantiers")}</span>
        <span className="rounded-full bg-signal px-3 py-0.5 text-sm font-semibold">{n}</span>
      </button>
      {voir && (
        <>
          {groupes.map((g) => (
            <div key={g.p.id} className="space-y-1">
              <h4 className="font-semibold wrap-anywhere">{g.p.nom}</h4>
              <Liste {...props} elements={g.e} vide="" />
            </div>
          ))}
          <button type="button" onClick={() => partager(texte)} className="min-h-11 font-semibold underline underline-offset-4">{T("Envoyer la liste")}</button>
        </>
      )}
    </div>
  );
}

/** Dans « Ma journée » : les chantiers en cours et les courses de toute l'équipe. */
export default function Chantiers(props: PropsPro & { aller?: () => void }) {
  const { t, droit } = props;
  const actifs = t.projets.filter((p) => p.actif);
  const [ouvert, setOuvert] = useState<string | null>(() => { try { const x = sessionStorage.getItem("fx-chantier-ouvrir"); sessionStorage.removeItem("fx-chantier-ouvrir"); return x; } catch { return null; } });
  const [courses, setCourses] = useState(false);
  const aAcheter = liste(t, "course", (e) => e.etat === "a_faire");
  if (actifs.length === 0 && aAcheter.length === 0 && !chef(droit)) return null;
  const fiche = actifs.find((p) => p.id === ouvert);
  return (
    <Bloc titre={T("Chantiers et courses")} range nombre={actifs.length} ouvert={!!fiche || actifs.length > 0 || aAcheter.length > 0}>
      {fiche ? (
        <Fiche {...props} p={fiche} fermer={() => setOuvert(null)} />
      ) : (
        <>
          <div className={carte}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-extrabold">{T("Liste de courses de l'équipe")}</h3>
              <span className="rounded-full bg-signal px-3 py-0.5 text-sm font-semibold">{aAcheter.length}</span>
            </div>
            <Liste {...props} elements={courses ? liste(t, "course") : aAcheter} vide="Rien à acheter. Ajoutez ce qui manque, l'équipe le verra." />
            {liste(t, "course").length > aAcheter.length && <button type="button" onClick={() => setCourses(!courses)} className="min-h-11 font-semibold underline underline-offset-4">{courses ? T("Cacher ce qui est acheté") : T("Voir aussi ce qui est acheté")}</button>}
            {aAcheter.length > 0 && <button type="button" onClick={() => partager([T("Liste de courses"), ...aAcheter.map(ligneAchat)].join("\n"))} className="min-h-11 font-semibold underline underline-offset-4">{T("Envoyer la liste")}</button>}
            <Ajouter {...props} sorte="course" />
          </div>
          <MateriauxPartout {...props} actifs={actifs} />
          {actifs.length === 0 ? (
            <p>{T("Aucun chantier en cours. Le responsable en ajoute plus bas, dans « Chantiers, clients et tournées ».")}</p>
          ) : (
            <ul className="space-y-2">
              {actifs.map((p) => {
                const n = liste(t, "tache", (e) => e.projet === p.id && e.etat === "a_faire").length;
                const m = liste(t, "materiau", (e) => e.projet === p.id && e.etat === "a_faire").length;
                const toutes = liste(t, "tache", (e) => e.projet === p.id).length;
                const pct = toutes ? Math.round(((toutes - n) / toutes) * 100) : null;
                return (
                  <li key={p.id}>
                    <button type="button" onClick={() => setOuvert(p.id)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-lg border border-trait bg-white px-4 py-2 text-start">
                      <span className="min-w-0">
                        <span className="block font-semibold wrap-anywhere">{p.nom}</span>
                        {p.adresse && <span className="block text-sm text-gris wrap-anywhere">{p.adresse}</span>}
                        {pct !== null && (
                          <span className="mt-1 flex items-center gap-2 text-sm">
                            <span role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={T("Avancement")} className="h-2 w-24 overflow-hidden rounded-full bg-brume"><span className="block h-full bg-gain" style={{ width: `${pct}%` }} /></span>
                            {T("{a} % fait", { a: pct })}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-end text-sm">
                        <span className="block">{T("{a} tâches", { a: n })}</span>
                        <span className="block text-gris">{T("{a} matériaux à acheter", { a: m })}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Bloc>
  );
}

/** Dans la fiche du véhicule : ce qui doit être à bord. */
export function ContenuBord(p: PropsPro & { vehicule: string }) {
  const lignes = liste(p.t, "bord", (e) => e.vehicule === p.vehicule);
  return (
    <fieldset className="space-y-2">
      <legend className="font-semibold">{T("Matériel et produits à bord")}</legend>
      <p className="text-sm text-gris">{T("Le conducteur vérifie cette liste quand il prend et quand il rend le véhicule. Ce qui manque vous est signalé.")}</p>
      {lignes.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {lignes.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 px-3 py-1">
              <span className="min-w-0 wrap-anywhere">{e.libelle}{e.quantite !== null && ` · ${enTexte(e.quantite)} ${e.unite}`}</span>
              <button type="button" onClick={() => p.faire("supprimer_element", { p_id: e.id }, T("Supprimé."))} className="min-h-11 shrink-0 text-sm font-semibold underline underline-offset-4">{T("Supprimer")}</button>
            </li>
          ))}
        </ul>
      )}
      <Ajouter {...p} sorte="bord" vehicule={p.vehicule} />
    </fieldset>
  );
}

/** À la prise ou au retour : tout est coché d'office, on décoche ce qui manque. */
export function VerifBord({ t, vehicule, manque, changer }: { t: Tableau; vehicule: string; manque: string[]; changer: (m: string[]) => void }) {
  const lignes = liste(t, "bord", (e) => e.vehicule === vehicule);
  if (lignes.length === 0) return null;
  return (
    <fieldset className="space-y-1 rounded-lg bg-brume p-3">
      <legend className="font-semibold">{T("Matériel et produits à bord")}</legend>
      <p className="text-sm">{T("Décochez ce qui manque.")}</p>
      {lignes.map((e) => {
        const nom = `${e.libelle}${e.quantite !== null ? ` (${enTexte(e.quantite)} ${e.unite})`.replace(" )", ")") : ""}`;
        return <Coche key={e.id} coche={!manque.includes(nom)} changer={(c) => changer(c ? manque.filter((x) => x !== nom) : [...manque, nom])}>{nom}</Coche>;
      })}
      {manque.length > 0 && <p className="font-semibold text-perte">{T("Manque : {a}. Ce sera signalé à votre responsable.", { a: manque.join(", ") })}</p>}
    </fieldset>
  );
}

/** Pour le responsable, dans Gestion : stock du dépôt et outils prêtés (points 14 et 15). */
export function StockEtOutils(p: PropsPro) {
  const { t, faire } = p;
  const outils = liste(t, "outil");
  return (
    <Bloc titre={T("Outils prêtés")} range nombre={outils.filter((e) => e.membre).length || undefined}>
      {outils.length === 0 ? <p className="text-gris">{T("Aucun outil. Ajoutez la perceuse, la nacelle, le laser… pour savoir qui les a.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {outils.map((e) => (
            <li key={e.id} className="space-y-1 px-3 py-2">
              <p className="font-semibold wrap-anywhere">{e.libelle}</p>
              <p className={e.membre ? "" : "text-gris"}>{e.membre && e.depuis ? T("Chez {a} depuis le {b}", { a: e.nom ?? "", b: jour(e.depuis) }) : T("Au dépôt")}</p>
              <Choix nom={T("Qui l'a ?")} valeur={e.membre ?? ""} vide={T("Au dépôt")} options={t.membres.map((m) => [m.id, m.nom])}
                changer={(m) => faire("element_etat", { p_id: e.id, p_etat: "a_faire", p_membre: m || null }, m ? T("Outil prêté.") : T("Outil rendu."))} />
              <button type="button" onClick={() => confirm(T("Supprimer « {a} » ?", { a: e.libelle })) && faire("supprimer_element", { p_id: e.id }, T("Supprimé."))} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Supprimer")}</button>
            </li>
          ))}
        </ul>
      )}
      <Ajouter {...p} sorte="outil" />
    </Bloc>
  );
}


/* ------------------------------ Météo du chantier ------------------------------ */

interface JourMeteo { jour: string; code: number | null; max: number | null; min: number | null; pluie: number | null; vent: number | null }
// Codes météo de l'OMS, regroupés en quelques mots simples.
const TEMPS = (c: number | null) => c === null ? "" : c <= 1 ? "Soleil" : c <= 3 ? "Nuageux" : c <= 48 ? "Brouillard" : c <= 67 || (c >= 80 && c <= 82) ? "Pluie" : c <= 77 || c === 85 || c === 86 ? "Neige" : "Orage";

/** Le temps des 3 prochains jours à l'adresse du chantier (France). L'adresse est trouvée par l'IGN, la météo par Open-Meteo, via notre serveur. */
export function MeteoChantier({ adresse }: { adresse: string }) {
  const [jours, setJours] = useState<JourMeteo[] | null>(null);
  useEffect(() => {
    if (adresse.trim().length < 5) return;
    const arret = new AbortController();
    (async () => {
      const g = await fetch(`https://data.geopf.fr/geocodage/search?${new URLSearchParams({ q: adresse.slice(0, 200), limit: "1" })}`, { signal: arret.signal }).then((r) => r.json());
      const [lng, lat] = g?.features?.[0]?.geometry?.coordinates ?? [];
      if (typeof lat !== "number") return;
      const m = await fetch(`/api/meteo?lat=${lat.toFixed(2)}&lng=${lng.toFixed(2)}`, { signal: arret.signal }).then((r) => (r.ok ? r.json() : null));
      if (m?.jours) setJours(m.jours);
    })().catch(() => {});
    return () => arret.abort();
  }, [adresse]);
  if (!jours?.length) return null;
  const nom = (j: string) => new Date(`${j}T12:00`).toLocaleDateString(locale(), { weekday: "short", day: "numeric" });
  const alerte = jours.some((j) => (j.pluie ?? 0) >= 60 || (j.vent ?? 0) >= 50);
  return (
    <section aria-label={T("Météo du chantier")} className="rounded-lg bg-brume p-3">
      <p className="font-semibold">{T("Météo du chantier")}</p>
      <ul className="mt-1 grid grid-cols-3 gap-2 text-center text-sm">
        {jours.map((j) => (
          <li key={j.jour} className="rounded-lg bg-white p-2">
            <span className="block font-semibold first-letter:uppercase">{nom(j.jour)}</span>
            <span className="block">{T(TEMPS(j.code))}</span>
            {j.max !== null && <span className="block">{Math.round(j.min ?? j.max)}° / {Math.round(j.max)}°</span>}
            {j.pluie !== null && <span className="block text-gris">{T("Pluie {a} %", { a: j.pluie })}</span>}
          </li>
        ))}
      </ul>
      {alerte && <p className="mt-1 text-sm font-semibold text-perte">{T("Pluie ou vent fort prévus : pensez à protéger le chantier.")}</p>}
    </section>
  );
}

/** Les devis et factures faits pour ce chantier (reliés par le champ « Chantier » du document). */
function DocsDuChantier({ t, p, ouvrir }: { t: Tableau; p: { nom: string }; ouvrir: () => void }) {
  const nom = p.nom.trim().toLowerCase();
  const docs = (t.ventes ?? []).filter((v) => (v.details?.chantier ?? "").trim().toLowerCase() === nom);
  if (!docs.length) return null;
  const NOMS: Record<string, string> = { devis: "Devis", facture: "Facture", avoir: "Avoir" };
  const ETATS: Record<string, string> = { brouillon: "Brouillon", emis: "Envoyé", accepte: "Accepté", refuse: "Refusé" };
  const signe = docs.filter((v) => v.type === "devis" && v.statut === "accepte").reduce((s, v) => s + v.ttc, 0);
  const facture = docs.filter((v) => v.type !== "devis" && v.statut === "emis").reduce((s, v) => s + (v.type === "avoir" ? -Math.abs(v.ttc) : v.ttc), 0);
  return (
    <section className="space-y-2 rounded-lg bg-brume p-3">
      <h4 className="font-extrabold">{T("Devis et factures de ce chantier")}</h4>
      <ul className="space-y-1">
        {docs.map((v) => (
          <li key={v.id} className="flex justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">{T(NOMS[v.type])} {v.numero ?? ""} · {T(ETATS[v.statut] ?? v.statut)}</span>
            <span className="shrink-0 font-semibold">{argent(v.ttc)}</span>
          </li>
        ))}
      </ul>
      {(signe > 0 || facture !== 0) && <p className="text-sm">{T("Signé : {a} · Facturé : {b}", { a: argent(signe), b: argent(facture) })}</p>}
      <button type="button" onClick={ouvrir} className="min-h-11 font-semibold underline underline-offset-4">{T("Ouvrir dans Devis")}</button>
    </section>
  );
}

/** « Technicien en route » : le salarié prévient le client de son heure d'arrivée, en 1 clic. Aucune position n'est lue ni envoyée. */
function EnRoute({ t, tel }: { t: Tableau; tel: string }) {
  const [dans, setDans] = useState("30");
  const heure = () => new Date(Date.now() + Number(dans) * 60_000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  const texte = () => T("Bonjour, ici {a} de {b}. Je suis en route, j'arrive vers {c}.", { a: t.moi.nom.split(" ")[0], b: t.facturation?.raison || t.structure.nom, c: heure() });
  if (!telValable(tel)) return null;
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg bg-brume p-3">
      <div className="min-w-40 flex-1">
        <Choix nom={T("Prévenir le client : j'arrive dans")} valeur={dans} changer={setDans} options={[["15", T("15 minutes")], ["30", T("30 minutes")], ["45", T("45 minutes")], ["60", T("1 heure")], ["90", T("1 h 30")]]} />
      </div>
      <a href={lienSms(tel, texte())} className="inline-flex min-h-11 items-center rounded-3xl bg-route px-4 font-semibold text-white">{T("SMS")}</a>
      <a href={lienWhatsApp(tel, texte())} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-3xl border border-asphalte px-4 font-semibold">WhatsApp</a>
    </div>
  );
}
