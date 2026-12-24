"use client";
// Devis, factures et avoirs pour tous les métiers. Une facture émise ne change plus : on la corrige par un avoir.
// Aucun paiement n'est enregistré ici : l'application n'est pas un logiciel de caisse.
import { Comptabilite } from "@/components/pro/Compta48";
import { Deplacement } from "@/components/pro/Deplacement42";
import { ArgentDeCote } from "@/components/pro/Cote36";
import { ChiffresDuMois } from "@/components/pro/Chiffres26";
import { LignesTypes } from "@/components/pro/Demarrer25";
import { cache } from "@/components/pro/Roles18";
import { Fragment, type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Partager from "@/components/Partager";
import { Coche } from "@/components/pro/Accueil";
import { Signature } from "@/components/pro/Signature";
import { Bloc, Bouton, carte, Choix, Formulaire, Plus, SousOnglets, Texte } from "@/components/pro/ui";
import { type DocumentDessin, enregistrer, type PieceFacturX, partagerFichier, versImage, versPdf } from "@/lib/dessin-document";
import { SRGB_ICC, type Vendeur, versFacturX, xmpFacturX } from "@/lib/facturx";
import { telecharger, versTableur } from "@/lib/export-pro";
import { comprendre, type Dictee, type LigneDictee } from "@/lib/dictee-devis";
import { type Achat, nomFec, versFec } from "@/lib/fec";
import { partager } from "@/lib/partage";
import { useStocke } from "@/lib/stockage";
import { Dicter, PhrasesPretes, suite } from "@/components/pro/Dicter";
import { locale, serveur as S, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { affiche, base, type LigneVente, type PropsPro, type Tableau, type Vente } from "@/lib/pro";
import { aPerte, deductions, lignesAcompte, lignesSituation, marge, MODES_PAIEMENT, modele, MOYENS_PAIEMENT, NOMS_DETAILS, retenue, TAUX, totalLigne, totaux, UNITES, versHt } from "@/lib/ventes";

const NOMS_TYPE = { devis: "Devis", facture: "Facture", avoir: "Avoir" } as const;
// Au singulier, avec le numéro : « Devis D-2026-0001 », « Facture n° F-2026-0001 ».
const sorte = (v: Vente) => (v.conditions?.acompte === "oui" ? "acompte" : v.conditions?.situation ? "situation" : v.type);
const COURT = { devis: "Devis {a}", facture: "Facture {a}", avoir: "Avoir {a}", acompte: "Facture d'acompte {a}", situation: "Facture de situation {a}" } as const;
const TITRE = { devis: "Devis n° {a}", facture: "Facture n° {a}", avoir: "Avoir n° {a}", acompte: "Facture d'acompte n° {a}", situation: "Facture de situation n° {a}" } as const;
const BROUILLON = { devis: "Devis pas encore envoyé", facture: "Facture en brouillon, sans valeur", avoir: "Avoir en brouillon, sans valeur", acompte: "Facture d'acompte en brouillon, sans valeur", situation: "Facture de situation en brouillon, sans valeur" } as const;
const nomCourt = (v: Vente) => (v.numero ? T(COURT[sorte(v)], { a: v.numero }) : T(BROUILLON[sorte(v)]));
const titreDoc = (v: Vente) => (v.numero ? T(TITRE[sorte(v)], { a: v.numero }) : T(BROUILLON[sorte(v)]));
/** Paquet 49 : une facture ou un avoir émis part au format Factur-X (PDF lisible + fichier XML pour les logiciels). */
export function pieceFacturX(v: Vente, t?: Tableau | null): PieceFacturX | undefined {
  if (v.type === "devis" || !v.numero || v.statut === "brouillon") return undefined;
  const f = (v.vendeur ?? { nom: t?.structure.nom, ...(t?.facturation ?? {}) }) as Vendeur;
  return { xml: versFacturX(v, f, [], v.details?.mode_paiement ? texteMode(v.details.mode_paiement, (f as Record<string, string>).delai) : ""), xmp: xmpFacturX(titreDoc(v), new Date()), icc: Uint8Array.from(atob(SRGB_ICC), (c) => c.charCodeAt(0)) };
}

/** Le mode de paiement écrit en toutes lettres, dans la langue de l'écran. */
export const texteMode = (code: string, delai?: string) => { const m = MODES_PAIEMENT.find(([k]) => k === code); return m ? T(m[1], { a: delai || "30" }) : code; };
const texteMoyens = (s: string) => s.split(/\s*,\s*/).filter(Boolean).map((x) => T(x)).join(", ");
const NOMS_CATEGORIE: [Vente["categorie"], string][] = [["PS", "Prestations de services"], ["LB", "Livraison de biens"], ["LBPS", "Biens et services"]];
const NOMS_UNITE: Record<string, string> = { u: "pièce", h: "heure", jour: "jour", km: "km", forfait: "forfait", m2: "m²", m3: "m³", ml: "mètre linéaire", kg: "kg", lot: "lot" };
const FORMES = ["EI", "EURL", "SARL", "SAS", "SASU", "SA", "SNC", "Association", "Autre"];
const jour = (iso: string | null) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString(locale()) : "");
const dansJours = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE");
const nombre = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));
const franchise = (t: Tableau) => t.facturation?.franchise === "oui";
const PLURIEL: Record<string, string> = { u: "pièces", h: "heures", jour: "jours", forfait: "forfaits", ml: "mètres linéaires", lot: "lots" };
/** L'unité, au pluriel quand il y en a plus d'une : « 3 heures », « 2 pièces ». */
const nomUnite = (u: string, q = 1) => (Math.abs(q) > 1 && PLURIEL[u] ? T(PLURIEL[u]) : NOMS_UNITE[u] ? T(NOMS_UNITE[u]) : u);

/** Une liste, avec « Autre » en dernier pour écrire sa propre valeur. Avec « memoire », les valeurs écrites
 * restent proposées la fois suivante sur ce téléphone (paquet 47 : vos propres choix partout). */
export function ListeLibre({ nom, valeur, changer, options, autre, placeholder, nombre: chiffre = false, memoire, vide, max = 20 }: { nom: string; valeur: string; changer: (v: string) => void; options: [string, string][]; autre: string; placeholder?: string; nombre?: boolean; memoire?: string; vide?: string; max?: number }) {
  const [miens, setMiens] = useStocke<string[]>(`pro-choix-${memoire ?? "aucun"}`, []);
  const tous: [string, string][] = [...options, ...(memoire ? miens.filter((x) => !options.some(([v]) => v === x)).map((x) => [x, x] as [string, string]) : [])];
  const connu = valeur === "" || tous.some(([v]) => v === valeur);
  const [libre, setLibre] = useState(!connu);
  const garder = () => { const x = valeur.trim(); if (memoire && x && !tous.some(([v]) => v === x)) setMiens([...miens, x].slice(-30)); };
  return (
    <>
      <Choix nom={nom} valeur={libre ? "*" : valeur} vide={vide} changer={(x) => { if (x === "*") { setLibre(true); changer(""); } else { setLibre(false); changer(x); } }} options={[...tous, ["*", autre]]} />
      {libre && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Texte nom={T("Votre choix : {a}", { a: nom })} placeholder={placeholder} inputMode={chiffre ? "decimal" : undefined} maxLength={max} valeur={valeur} changer={changer} onBlur={garder} /></div>
          {memoire && <button type="button" onClick={() => { garder(); setLibre(false); }} className="min-h-12 rounded-3xl border border-asphalte px-3 font-semibold">{T("Garder")}</button>}
        </div>
      )}
      {memoire && !libre && miens.includes(valeur) && (
        <button type="button" onClick={() => { setMiens(miens.filter((x) => x !== valeur)); changer(""); }} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Retirer « {a} » de la liste", { a: valeur })}</button>
      )}
    </>
  );
}

/** Des choix tout prêts, et « Autre » pour écrire ce qu'on veut. */
export function ChoixLibre({ nom, valeur, changer, options, type = "text", aide, max }: { nom: string; valeur: string; changer: (v: string) => void; options: [string, string][]; type?: "text" | "date" | "nombre"; aide?: string; max?: number }) {
  const connu = options.some(([v]) => v === valeur);
  const [libre, setLibre] = useState(!connu && valeur !== "");
  const bouton = (actif: boolean) => `min-h-11 rounded-3xl border-2 px-4 font-semibold ${actif ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`;
  return (
    <fieldset className="space-y-2">
      <legend className="font-semibold">{nom}</legend>
      {aide && <p className="text-sm text-gris">{aide}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={!libre && valeur === v} onClick={() => { setLibre(false); changer(v); }} className={bouton(!libre && valeur === v)}>{l}</button>
        ))}
        <button type="button" aria-pressed={libre} onClick={() => setLibre(true)} className={bouton(libre)}>{T("Autre choix")}</button>
      </div>
      {libre && (
        <Texte nom={T("Votre choix : {a}", { a: nom })} type={type === "date" ? "date" : "text"} inputMode={type === "nombre" ? "decimal" : undefined} maxLength={60} valeur={valeur} changer={(x) => changer(type === "nombre" && max ? String(Math.min(max, nombre(x) || 0) || x) : x)} />
      )}
    </fieldset>
  );
}

/** Le logo est réduit sur le téléphone avant l'envoi : 400 × 200 au plus. */
async function lireLogo(f: File): Promise<string> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, 400 / img.width, 200 / img.height);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

/** Un moyen de paiement à soi (« Lydia », « chèque vacances »…). */
function AutreMoyen({ ajouter }: { ajouter: (x: string) => void }) {
  const [y, setY] = useState("");
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1"><Texte nom={T("Autre moyen de paiement")} placeholder={T("ex. chèques vacances")} maxLength={30} valeur={y} changer={setY} /></div>
      <button type="button" onClick={() => { const z = y.trim().replace(/,/g, " "); if (z.length > 1) ajouter(z); setY(""); }} className="min-h-12 rounded-3xl border border-asphalte px-3 font-semibold">{T("Ajouter")}</button>
    </div>
  );
}

/** Les informations légales du vendeur, une seule fois. */
function InfosFacturation({ t, faire, fermer }: PropsPro & { fermer?: () => void }) {
  const f = t.facturation ?? {};
  const [x, setX] = useState<Record<string, string>>({ raison: t.structure.nom, delai: "30", ...f });
  const champ = (cle: string, nom: string, plus: Record<string, unknown> = {}) => <Texte nom={nom} valeur={x[cle] ?? ""} changer={(v) => setX({ ...x, [cle]: v })} {...plus} />;
  const societe = x.forme && !["EI", "Association", "Autre"].includes(x.forme);
  return (
    <Formulaire
      bouton={T("Enregistrer mes informations")}
      annuler={fermer}
      envoyer={async () => {
        if (await faire("infos_facturation", { p_structure: t.structure.id, p: x }, T("Informations enregistrées."))) fermer?.();
      }}
    >
      <p className="text-sm text-gris">{T("Ces informations sont imprimées sur chaque facture, comme la loi le demande.")}</p>
      {champ("raison", T("Nom ou raison sociale"), { maxLength: 160 })}
      <Choix nom={T("Forme")} valeur={x.forme ?? ""} changer={(v) => setX({ ...x, forme: v })} vide={T("Choisir")} options={FORMES.map((v) => [v, v === "EI" ? T("Entrepreneur individuel (EI)") : T(v)])} />
      {champ("siren", T("SIREN (9 chiffres)"), { inputMode: "numeric", maxLength: 11 })}
      {champ("siret", T("SIRET (14 chiffres)"), { inputMode: "numeric", maxLength: 17 })}
      {champ("adresse", T("Adresse"), { maxLength: 160 })}
      {champ("tva_intra", T("Numéro de TVA intracommunautaire"), { maxLength: 20 })}
      {champ("rm", T("Répertoire des métiers : département (artisans, ex. 69)"), { maxLength: 3, aide: T("Pour un artisan : le numéro du département où il est immatriculé. Il s'imprime « RM 69 » à côté du SIREN.") })}
      {societe && champ("rcs", T("RCS et ville (ex. RCS Lyon)"), { maxLength: 80 })}
      {societe && champ("capital", T("Capital social"), { maxLength: 40 })}
      <Coche coche={x.franchise === "oui"} changer={(b) => setX({ ...x, franchise: b ? "oui" : "" })}>{T("Je ne facture pas la TVA (franchise en base, micro-entreprise)")}</Coche>
      {x.franchise !== "oui" && <Coche coche={x.debits === "oui"} changer={(b) => setX({ ...x, debits: b ? "oui" : "" })}>{T("J'ai choisi de payer la TVA d'après les débits")}</Coche>}
      {champ("assurance", t.structure.secteur === "Artisan ou BTP" ? T("Assurance décennale (obligatoire pour les travaux du bâtiment)") : T("Assurance professionnelle (si obligatoire)"), { placeholder: T("Assureur, contrat, zone couverte"), maxLength: 160 })}
      {champ("iban", T("IBAN pour le virement (facultatif)"), { maxLength: 40 })}
      <fieldset className="space-y-1">
        <legend className="font-semibold">{T("Moyens de paiement acceptés")}</legend>
        {(() => {
          const l = (x.moyens ?? "").split(/\s*,\s*/).filter(Boolean);
          const autres = l.filter((y) => !MOYENS_PAIEMENT.includes(y));
          const changer = (nl: string[]) => setX({ ...x, moyens: [...MOYENS_PAIEMENT.filter((y) => nl.includes(y)), ...autres].join(", ") });
          return (
            <>
              <div className="grid grid-cols-2 gap-x-3">{MOYENS_PAIEMENT.map((y) => <Coche key={y} coche={l.includes(y)} changer={(c) => changer(c ? [...l, y] : l.filter((z) => z !== y))}>{T(y)}</Coche>)}</div>
              {autres.map((y) => (
                <span key={y} className="me-2 inline-flex items-center rounded-3xl border border-asphalte bg-white ps-3">
                  {y}<button type="button" aria-label={T("Retirer « {a} »", { a: y })} onClick={() => setX({ ...x, moyens: l.filter((z) => z !== y).join(", ") })} className="min-h-11 px-3">×</button>
                </span>
              ))}
              <AutreMoyen ajouter={(y) => !l.includes(y) && setX({ ...x, moyens: [...l, y].join(", ") })} />
            </>
          );
        })()}
      </fieldset>
      <ListeLibre memoire="modes" max={80} nom={T("Mode de paiement habituel")} valeur={x.mode ?? ""} vide={T("Ne pas l'écrire")} autre={T("Autre mode de paiement")} placeholder={T("ex. 50 % au début, 50 % à la fin")} changer={(v) => setX({ ...x, mode: v })} options={MODES_PAIEMENT.map(([k]) => [k, texteMode(k, x.delai)])} />
      <p className="text-sm text-gris">{T("Écrit sur chaque nouveau devis et facture. Vous pouvez le changer sur chaque document.")}</p>
      {champ("avis", T("Lien pour laisser un avis (Google ou autre)"), { placeholder: "https://g.page/r/…", maxLength: 300, inputMode: "url" })}
      {champ("paiement", T("Lien de paiement en ligne (Stripe, SumUp, PayPal…)"), { placeholder: "https://…", maxLength: 300, inputMode: "url", aide: T("Votre propre lien : le client paie chez vous, FULLX ne prend aucun frais. Il apparaît sur les factures dans l'espace client.") })}
      <div className="space-y-2">
        <p className="font-semibold">{T("Logo (facultatif)")}</p>
        {x.logo && <img src={x.logo} alt={T("Logo")} className="h-16 w-auto rounded border border-trait bg-white object-contain" />}
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-3xl border border-asphalte px-4 font-semibold">
          {x.logo ? T("Changer le logo") : T("Ajouter un logo")}
          <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
            const f = e.currentTarget.files?.[0];
            if (f) setX({ ...x, logo: await lireLogo(f) });
          }} />
        </label>
        {x.logo && <button type="button" onClick={() => setX({ ...x, logo: "" })} className="ms-4 min-h-11 font-semibold underline underline-offset-4">{T("Retirer le logo")}</button>}
      </div>
      {champ("delai", T("Délai de paiement (jours)"), { inputMode: "numeric", maxLength: 3 })}
      {champ("penalites", T("Pénalités de retard"), { placeholder: T("Trois fois le taux d'intérêt légal"), maxLength: 300 })}
      {champ("mentions", T("Autres mentions"), { maxLength: 800 })}
    </Formulaire>
  );
}

/** Garder les lignes du devis comme modèle, pour le prochain chantier qui ressemble. */
function GarderModele({ t, faire, lignes, nom: depart }: Pick<PropsPro, "t" | "faire"> & { lignes: LigneVente[]; nom: string }) {
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState("");
  const [msg, setMsg] = useState("");
  if (!ouvert) return <button type="button" onClick={() => { setNom(depart); setOuvert(true); }} className="min-h-11 font-semibold underline underline-offset-4">{T("Garder ces lignes comme modèle")}</button>;
  return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <Texte nom={T("Nom du modèle")} placeholder={T("Salle de bain, toiture, peinture…")} maxLength={120} valeur={nom} changer={setNom} />
      <div className="grid grid-cols-2 gap-2">
        <Bouton onClick={async () => {
          const ok = lignes.filter((l) => l.designation.trim() && Number.isFinite(l.prix_ht));
          if (nom.trim().length < 2) return setMsg(T("Donnez un nom au modèle."));
          if (await faire("modele", { p_structure: t.structure.id, p_nom: nom, p_lignes: ok }, T("Modèle gardé. Il sera proposé au prochain devis."))) { setOuvert(false); setMsg(""); }
        }}>{T("Garder")}</Bouton>
        <Bouton style="clair" onClick={() => setOuvert(false)}>{T("Annuler")}</Bouton>
      </div>
      {msg && <p role="alert" className="text-perte">{msg}</p>}
    </div>
  );
}

export function Editeur({ t, faire, droit, v, type, fermer, depart }: PropsPro & { v?: Vente; type: Vente["type"]; fermer: () => void; depart?: Partial<Vente> }) {
  const m = modele(t.structure.secteur);
  const init = v ?? depart;
  const [client, setClient] = useState(init?.client_id ?? "");
  const [libre, setLibre] = useState<Record<string, string>>({ ...(init?.client ?? {}) });
  const [pro, setPro] = useState(init?.client?.pro === "oui");
  const [objet, setObjet] = useState(init?.objet ?? "");
  const [categorie, setCategorie] = useState<Vente["categorie"]>(init?.categorie ?? "PS");
  const [details, setDetails] = useState<Record<string, string>>({ ...(!v && type !== "avoir" && t.facturation?.mode ? { mode_paiement: t.facturation.mode } : {}), ...(init?.details ?? {}) });
  const [lignes, setLignes] = useState<Saisie[]>(
    (init?.lignes?.length ? init.lignes : [{ designation: T(m.lignes[0][0]), quantite: 1, unite: m.lignes[0][1], prix_ht: 0, tva: m.lignes[0][2] }]).map(versSaisie),
  );
  const [plus, setPlus] = useState<number | null>(null);
  // Une seule ligne ouverte à la fois : les autres se résument en une ligne courte (plus facile sur téléphone).
  const [ouverte, setOuverte] = useState<number>(0);
  const [toutDicter, setToutDicter] = useState(false);
  const [remiseTout, setRemiseTout] = useState("");
  const [ttc, setTtc] = useState(t.structure.secteur === "VTC ou taxi" && !init?.lignes?.length);
  const [datePrestation, setDatePrestation] = useState(init?.date_prestation ?? dansJours(0));
  const [echeance, setEcheance] = useState(init?.echeance ?? "");
  const [valable, setValable] = useState(init?.valable ?? dansJours(30));
  const [notes, setNotes] = useState(init?.notes ?? "");
  const [cond, setCond] = useState<Record<string, string>>(Object.fromEntries(Object.entries(init?.conditions ?? {}).filter(([, x]) => x != null && x !== "").map(([k, x]) => [k, String(x)])));
  const autoliq = pro && cond.autoliquidation === "oui";
  const fr = franchise(t) || autoliq;
  const propre = lignes.map((l): LigneVente => {
    const n = nombre(l.saisie || "0");
    const pu = Number.isFinite(n) ? (ttc && !fr ? versHt(n, l.tva) : n) : NaN;
    const achat = l.saisieAchat.trim() ? nombre(l.saisieAchat) : null;
    const remise = l.saisieRemise.trim() ? nombre(l.saisieRemise) : 0;
    if (l.titre) return { designation: l.designation, quantite: 0, unite: "", prix_ht: 0, tva: 0, titre: true };
    return { designation: l.designation, quantite: l.quantite, unite: l.unite, prix_ht: type === "avoir" ? -Math.abs(pu) : pu, tva: l.tva, ...(remise ? { remise } : {}), ...(achat != null ? { achat } : {}) };
  });
  const gain = type === "avoir" ? null : marge(propre.filter((l) => Number.isFinite(l.prix_ht)));
  const tot = totaux(propre.filter((l) => Number.isFinite(l.prix_ht)), fr);
  const reduite = !fr && propre.some((l) => l.tva === 10 || l.tva === 5.5);
  const ret = type === "facture" && Number(cond.retenue) > 0 ? retenue(tot.ttc, Number(cond.retenue)) : 0;
  const changer = (i: number, x: Partial<Saisie>) => setLignes(lignes.map((l, j) => (j === i ? { ...l, ...x } : l)));
  const ajouter = (l: Partial<Saisie>) => (setOuverte(lignes.length), setLignes([...lignes, { designation: "", quantite: 1, unite: "u", prix_ht: 0, tva: m.lignes[0][2], saisie: "", saisieAchat: "", saisieRemise: "", ...l }]));
  const btp = m.btp || Object.keys(cond).some((k) => k !== "acompte");
  return (
    <div className={carte}>
      <h3 className="text-lg font-semibold">{v ? (type === "devis" ? T("Modifier le devis") : T("Modifier le brouillon")) : type === "devis" ? T("Nouveau devis") : type === "avoir" ? T("Nouvel avoir") : cond.acompte === "oui" ? T("Nouvelle facture d'acompte") : cond.situation ? T("Nouvelle facture de situation") : T("Nouvelle facture")}</h3>
      {m.avertissement && <p className="rounded-lg bg-signal p-3 text-sm">{T(m.avertissement)}</p>}
      <Formulaire
        bouton={type === "devis" ? T("Enregistrer le devis") : T("Enregistrer le brouillon")}
        annuler={fermer}
        envoyer={async () => {
          if (propre.some((l) => !Number.isFinite(l.prix_ht) || !Number.isFinite(l.quantite))) return T("Écrivez les quantités et les prix avec des chiffres.");
          if (propre.some((l) => l.remise != null && !(l.remise >= 0 && l.remise <= 100))) return T("La remise doit être entre 0 et 100 %.");
          if (propre.some((l) => l.achat != null && !(l.achat >= 0))) return T("Le prix d'achat n'est pas valable.");
          const c: Record<string, string> = { ...cond };
          if (!pro) delete c.autoliquidation;
          if (!reduite) delete c.tva_reduite;
          if (type !== "facture") delete c.retenue;
          if (type !== "devis") { delete c.debut; delete c.duree; }
          const ok = await faire("vente", {
            p_structure: t.structure.id, p_id: v?.id ?? null, p_type: type, p_client: client || null,
            p_client_libre: { ...(client ? {} : libre), siren: pro ? libre.siren ?? "" : "", tva_intra: pro ? libre.tva_intra ?? "" : "", livraison: libre.livraison ?? "", pro: pro ? "oui" : "" },
            p_lignes: propre, p_categorie: categorie, p_date_prestation: datePrestation || null, p_echeance: type === "facture" ? echeance || null : null,
            p_valable: type === "devis" ? valable || null : null, p_details: details, p_objet: objet, p_notes: notes,
            p_source: v?.source ?? depart?.source ?? null, p_location: v?.location ?? depart?.location ?? null, p_conditions: c,
          }, type === "devis" ? T("Devis enregistré. Touchez « Envoyer au client ».") : T("Brouillon enregistré."));
          if (ok) fermer();
        }}
      >
        <Choix nom={T("Client")} valeur={client} changer={setClient} vide={T("Écrire le client à la main")} options={(t.clients ?? []).map((c) => [c.id, [c.nom, c.telephone].filter(Boolean).join(", ")])} />
        {(() => {
          const cf = (t.clients ?? []).find((c) => c.id === client);
          if (!cf?.remise || type === "avoir") return null;
          const r = String(cf.remise).replace(".", ",");
          return (
            <div className="space-y-2 rounded-lg bg-brume p-3">
              <p className="font-semibold">{T("Client fidèle : remise de {a} % prévue.", { a: r })}</p>
              <Bouton style="clair" onClick={() => setLignes(lignes.map((l) => (l.titre ? l : { ...l, saisieRemise: String(cf.remise) })))}>{T("Appliquer la remise de fidélité")}</Bouton>
            </div>
          );
        })()}
        {!client && (
          <>
            <Texte nom={T("Nom du client")} placeholder={T("Prénom et nom, ou nom de l'entreprise")} maxLength={160} valeur={libre.nom ?? ""} changer={(x) => setLibre({ ...libre, nom: x })} />
            <Dicter libelle={T("Dicter le nom")} ajouter={(x) => setLibre((y) => ({ ...y, nom: suite(y.nom ?? "", x).slice(0, 160) }))} />
            <Texte nom={T("Adresse du client")} maxLength={300} valeur={libre.adresse ?? ""} changer={(x) => setLibre({ ...libre, adresse: x })} />
            <Dicter libelle={T("Dicter l'adresse")} ajouter={(x) => setLibre((y) => ({ ...y, adresse: suite(y.adresse ?? "", x).slice(0, 300) }))} />
            <div className="grid grid-cols-2 gap-2">
              <Texte nom={T("Téléphone du client")} type="tel" inputMode="tel" maxLength={30} valeur={libre.telephone ?? ""} changer={(x) => setLibre({ ...libre, telephone: x })} />
              <Texte nom={T("Email")} type="email" maxLength={120} valeur={libre.email ?? ""} changer={(x) => setLibre({ ...libre, email: x })} />
            </div>
          </>
        )}
        <fieldset className="space-y-3">
          <legend className="font-semibold">{T("Lignes")}</legend>
          {type === "devis" && !v && (t.modeles ?? []).length > 0 && (
            <Choix nom={T("Partir d'un modèle")} valeur="" vide={T("Choisir un modèle")} options={(t.modeles ?? []).map((x) => [x.id, x.nom])} changer={(id) => {
              const x = (t.modeles ?? []).find((y) => y.id === id);
              if (!x) return;
              setTtc(false);
              setLignes(x.lignes.map(versSaisie));
              if (!objet) setObjet(x.nom);
            }} />
          )}
          {!fr && <Coche coche={ttc} changer={setTtc}>{T("J'écris les prix TTC")}</Coche>}
          {type !== "avoir" && (toutDicter ? (
            <DicterTout fermer={() => setToutDicter(false)} ajouter={(o, ls, c, ex) => {
              if (o && !objet.trim()) setObjet(o);
              // Le client dicté remplit la fiche à la main, sauf si un client est déjà choisi ou écrit.
              if (c && !client) setLibre((x) => ({ ...x, nom: x.nom?.trim() ? x.nom : c.nom, adresse: x.adresse?.trim() ? x.adresse : c.adresse, telephone: x.telephone?.trim() ? x.telephone : c.telephone ?? "", email: x.email?.trim() ? x.email : c.email ?? "" }));
              if (ex?.mode || ex?.acompte) setDetails((d) => ({ ...d, ...(ex.mode ? { mode_paiement: ex.mode } : {}), ...(ex.acompte && type === "devis" ? { acompte: String(ex.acompte) } : {}) }));
              const nouvelles = ls.map((l): Saisie => ({ designation: l.designation, quantite: l.quantite, unite: l.unite, prix_ht: 0, tva: m.lignes[0][2], saisie: String(l.prix).replace(".", ","), saisieAchat: "", saisieRemise: "" }));
              // La ligne vide du départ est remplacée, les lignes déjà écrites sont gardées.
              const gardees = lignes.filter((l) => l.titre || l.saisie.trim());
              setLignes([...gardees, ...nouvelles]);
            }} />
          ) : (
            <button type="button" onClick={() => setToutDicter(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-3xl border-2 border-route font-semibold text-route">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              {T("Dicter ou écrire tout le devis d'un coup")}
            </button>
          ))}
          {lignes.map((l, i) => l.titre ? (
            <div key={i} className="space-y-2 rounded-lg border-2 border-asphalte p-3">
              <Texte nom={T("Titre de la partie")} placeholder={T("Salle de bain, cuisine, toiture…")} maxLength={300} valeur={l.designation} changer={(x) => changer(i, { designation: x })} />
              <button type="button" onClick={() => setLignes(lignes.filter((_, j) => j !== i))} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer")}</button>
            </div>
          ) : (
            <div key={i} className="rounded-lg border border-trait">
              {i !== ouverte && l.designation.trim() && !aPerte(propre[i]) && (
                <button type="button" onClick={() => setOuverte(i)} aria-label={T("Modifier la ligne {a}", { a: i + 1 })} className="flex min-h-14 w-full items-center justify-between gap-3 p-3 text-start">
                  <span className="min-w-0">
                    <span className="block font-semibold wrap-anywhere">{l.designation}</span>
                    <span className="block text-sm text-gris">{[`${l.quantite.toLocaleString(locale())} ${nomUnite(l.unite, l.quantite)}`, l.saisie && `${l.saisie}${l.saisieRemise ? ` −${l.saisieRemise} %` : ""}`].filter(Boolean).join(" × ")}</span>
                  </span>
                  <span className="shrink-0 font-semibold">{Number.isFinite(propre[i].prix_ht) ? argent(totalLigne(propre[i])) : ""} <span aria-hidden="true" className="text-route">✎</span></span>
                </button>
              )}
            <div hidden={i !== ouverte && !!l.designation.trim() && !aPerte(propre[i])} onFocusCapture={() => setOuverte(i)} className="space-y-2 p-3">
              <Texte nom={T("Désignation")} maxLength={300} valeur={l.designation} changer={(x) => changer(i, { designation: x })} />
              <Dicter ajouter={(x) => changer(i, { designation: suite(l.designation, x) })} />
              <div className="grid grid-cols-2 gap-2">
                <Texte nom={T("Quantité")} inputMode="decimal" valeur={String(l.quantite)} changer={(x) => changer(i, { quantite: nombre(x || "0") })} />
                <ListeLibre memoire="unites" nom={T("Unité")} valeur={l.unite} changer={(x) => changer(i, { unite: x })} options={UNITES.map((u) => [u, T(NOMS_UNITE[u])])} autre={T("Autre unité")} placeholder={T("ex. sac, palette, passage")} />
                <Texte nom={ttc && !fr ? T("Prix unitaire TTC") : T("Prix unitaire HT")} inputMode="decimal" valeur={l.saisie} changer={(x) => changer(i, { saisie: x })} />
                {!fr && <ListeLibre nom={T("TVA")} valeur={String(l.tva)} changer={(x) => changer(i, { tva: nombre(x || "0") })} options={TAUX.map((x) => [String(x), `${x.toLocaleString(locale())} %`])} autre={T("Autre taux")} placeholder="8,5" nombre />}
                {(plus === i || l.saisieRemise || l.saisieAchat) && type !== "avoir" && (
                  <>
                    <Texte nom={T("Remise (%)")} inputMode="decimal" placeholder="10" valeur={l.saisieRemise} changer={(x) => changer(i, { saisieRemise: x })} />
                    <Texte nom={T("Prix d'achat HT")} aide={T("Pour votre marge. Jamais imprimé.")} inputMode="decimal" valeur={l.saisieAchat} changer={(x) => changer(i, { saisieAchat: x })} />
                  </>
                )}
              </div>
              {aPerte(propre[i]) && <p role="alert" className="font-semibold text-perte">{T("Attention : cette ligne est vendue moins cher que son prix d'achat.")}</p>}
              <div className="flex flex-wrap gap-x-5">
                {plus !== i && !l.saisieRemise && !l.saisieAchat && type !== "avoir" && <button type="button" onClick={() => setPlus(i)} className="min-h-11 font-semibold underline underline-offset-4">{T("Remise ou prix d'achat")}</button>}
                {l.designation.trim().length > 1 && Number.isFinite(propre[i].prix_ht) && (
                  <button type="button" onClick={() => faire("prix", { p_structure: t.structure.id, p_id: null, p_designation: l.designation, p_unite: l.unite, p_prix: Math.abs(propre[i].prix_ht), p_tva: l.tva }, T("Prix gardé."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Garder dans mes prix")}</button>
                )}
                {lignes.length > 1 && <button type="button" onClick={() => (setOuverte(-1), setLignes(lignes.filter((_, j) => j !== i)))} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer")}</button>}
                {i === ouverte && lignes.length > 1 && l.designation.trim() && <button type="button" onClick={() => setOuverte(-1)} className="min-h-11 font-semibold text-route underline underline-offset-4">{T("Ligne terminée")}</button>}
              </div>
            </div>
            </div>
          ))}
          {(t.prix ?? []).length > 0 && (
            <Choix nom={T("Ajouter un de mes prix")} valeur="" vide={T("Choisir")} changer={(id) => {
              const p = t.prix!.find((x) => x.id === id);
              if (p) ajouter({ designation: p.designation, unite: p.unite, tva: p.tva, saisie: String(ttc && !fr ? Math.round(p.prix_ht * (1 + p.tva / 100) * 100) / 100 : p.prix_ht) });
            }} options={t.prix!.map((p) => [p.id, `${p.designation} · ${argent(p.prix_ht)}`])} />
          )}
          <div className="flex flex-wrap gap-2">
            {m.lignes.map(([d, u, tva]) => (
              <button key={d} type="button" onClick={() => ajouter({ designation: T(d), unite: u, tva })} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">+ {T(d)}</button>
            ))}
            {type !== "avoir" && <button type="button" onClick={() => ajouter({ designation: T("Remise"), unite: "forfait", saisie: "-" })} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">+ {T("Remise")}</button>}
            <button type="button" onClick={() => ajouter({})} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">+ {T("Autre ligne")}</button>
            <button type="button" onClick={() => ajouter({ titre: true, quantite: 0, unite: "" })} className="min-h-11 rounded-3xl border border-asphalte px-4 font-semibold">+ {T("Titre de partie")}</button>
          </div>
          {type !== "avoir" && <Deplacement totalHt={tot.ht} ajouter={(designation, ht) => ajouter({ designation, unite: "forfait", saisie: String(ttc && !fr ? Math.round(ht * (1 + m.lignes[0][2] / 100) * 100) / 100 : ht) })} />}
          {type !== "avoir" && lignes.filter((l) => !l.titre).length > 1 && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="w-32"><Texte nom={T("Remise sur tout (%)")} inputMode="decimal" placeholder="10" valeur={remiseTout} changer={setRemiseTout} /></div>
              <Bouton style="clair" onClick={() => {
                const r = nombre(remiseTout || "0");
                if (!(r >= 0 && r <= 100)) return;
                setLignes(lignes.map((l) => (l.titre ? l : { ...l, saisieRemise: r ? String(r) : "" })));
              }}>{T("Appliquer à toutes les lignes")}</Bouton>
            </div>
          )}
          {gain && !cache(t, "marges") && (
            <p className={`rounded-lg p-3 font-semibold ${gain.marge < 0 ? "bg-perte text-white" : "bg-brume"}`}>
              {T("Marge : {a} HT ({b} %)", { a: argent(gain.marge), b: gain.pct.toLocaleString(locale()) })}
              <span className="block text-sm font-normal">{T("Prix d'achat notés : {a} HT. Visible par vous seul.", { a: argent(gain.achats) })}</span>
            </p>
          )}
          {type !== "avoir" && <p className="text-sm text-gris">{T("Pour une remise, écrivez le prix avec un moins : -50.")}</p>}
          {type === "devis" && <GarderModele t={t} faire={faire} lignes={propre} nom={objet} />}
        </fieldset>
        <div className="rounded-lg bg-brume p-3" role="status">
          <p className="flex justify-between"><span>{T("Total HT")}</span><span>{argent(tot.ht)}</span></p>
          {!fr && tot.parTaux.map(([taux, x]) => <p key={taux} className="flex justify-between text-gris"><span>{T("TVA {a} %", { a: taux.toLocaleString(locale()) })}</span><span>{argent(x.tva)}</span></p>)}
          <p className="flex justify-between text-lg font-extrabold"><span>{fr ? T("Total") : T("Total TTC")}</span><span>{argent(tot.ttc)}</span></p>
          {ret > 0 && <p className="flex justify-between"><span>{T("Net à payer maintenant")}</span><span>{argent(tot.ttc - ret)}</span></p>}
        </div>
        <Bloc titre={T("Plus d'options pour ce document")} range>
          <Coche coche={pro} changer={setPro}>{T("Le client est une entreprise")}</Coche>
          {pro && (
            <>
              <Texte nom={T("SIREN du client")} inputMode="numeric" maxLength={11} valeur={libre.siren ?? ""} changer={(x) => setLibre({ ...libre, siren: x })} />
              <Texte nom={T("TVA intracommunautaire du client")} maxLength={20} valeur={libre.tva_intra ?? ""} changer={(x) => setLibre({ ...libre, tva_intra: x })} />
              {btp && <Coche coche={cond.autoliquidation === "oui"} changer={(b) => setCond({ ...cond, autoliquidation: b ? "oui" : "" })}>{T("Je suis sous-traitant : autoliquidation de la TVA")}</Coche>}
            </>
          )}
          {reduite && btp && (
            <>
              <Coche coche={cond.tva_reduite === "oui"} changer={(b) => setCond({ ...cond, tva_reduite: b ? "oui" : "" })}>{T("TVA réduite : le client certifie que le logement a plus de 2 ans")}</Coche>
              <p className="text-sm text-gris">{T("La mention est imprimée sur le document. Le client la valide en signant le devis. Gardez-en un exemplaire.")}</p>
            </>
          )}
          {type === "devis" && btp && (
            <ChoixLibre nom={T("Durée des travaux")} valeur={cond.duree ?? ""} changer={(x) => setCond({ ...cond, duree: x })} options={[T("1 jour"), T("1 semaine"), T("2 semaines"), T("1 mois")].map((x) => [x, x])} />
          )}
          {type === "devis" && btp && (
            <div className="grid grid-cols-2 gap-2">
              <Texte nom={T("Début des travaux")} type="date" valeur={cond.debut ?? ""} changer={(x) => setCond({ ...cond, debut: x })} />
            </div>
          )}
          {type === "facture" && btp && (
            <ChoixLibre nom={T("Retenue de garantie")} valeur={cond.retenue ?? ""} changer={(x) => setCond({ ...cond, retenue: x })} type="nombre" max={5} aide={T("5 % au plus.")} options={[["", T("Aucune")], ...["5", "3", "2"].map((x): [string, string] => [x, `${x} %`])]} />
          )}
          <Texte nom={T("Objet")} placeholder={T("Facultatif : réparation, course du 12 mars…")} maxLength={200} valeur={objet} changer={setObjet} />
          <Dicter ajouter={(x) => setObjet(suite(objet, x).slice(0, 200))} />
          {m.details.map((d) => <Texte key={d} nom={T(NOMS_DETAILS[d])} maxLength={120} valeur={details[d] ?? ""} changer={(x) => setDetails({ ...details, [d]: x })} />)}
          {type !== "avoir" && (
            <ListeLibre memoire="modes" max={80} nom={T("Mode de paiement")} valeur={details.mode_paiement ?? ""} vide={T("Ne pas l'écrire")} autre={T("Autre mode de paiement")} placeholder={T("ex. 50 % au début, 50 % à la fin")} changer={(x) => { const y = { ...details }; if (x) y.mode_paiement = x; else delete y.mode_paiement; setDetails(y); }}
              options={MODES_PAIEMENT.map(([k]) => [k, texteMode(k, t.facturation?.delai)])} />
          )}
          {type === "devis" && (
            <Texte nom={T("Acompte à la commande (%)")} inputMode="numeric" maxLength={2} placeholder="30" valeur={details.acompte ?? ""}
              changer={(x) => { const n = x.replace(/\D/g, "").slice(0, 2); const y = { ...details }; if (n && Number(n) > 0) y.acompte = n; else delete y.acompte; setDetails(y); }} />
          )}
          {Object.keys(details).filter((d) => !m.details.includes(d) && d !== "mode_paiement" && d !== "acompte").map((d) => (
            <div key={d} className="flex items-end gap-2">
              <div className="min-w-0 flex-1"><Texte nom={NOMS_DETAILS[d] ? T(NOMS_DETAILS[d]) : d} maxLength={120} valeur={details[d] ?? ""} changer={(x) => setDetails({ ...details, [d]: x })} /></div>
              <button type="button" onClick={() => { const x = { ...details }; delete x[d]; setDetails(x); }} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer")}</button>
            </div>
          ))}
          {/* Les détails facultatifs, repliés pour garder le devis court (paquet 53). */}
          <Plus>
          <Choix nom={T("Ce que vous vendez")} valeur={categorie} changer={(x) => setCategorie(x as Vente["categorie"])} options={NOMS_CATEGORIE.map(([k, n]) => [k, T(n)])} />
          {categorie !== "PS" && <Texte nom={T("Adresse de livraison, si elle est différente")} maxLength={300} valeur={libre.livraison ?? ""} changer={(x) => setLibre({ ...libre, livraison: x })} />}
          <ChampLibre ajouter={(nom, valeur) => setDetails({ ...details, [nom]: valeur })} pris={Object.keys(details)} />
          <Texte nom={T("Date de la prestation ou de la vente")} type="date" valeur={datePrestation} changer={setDatePrestation} />
          </Plus>
          {type === "facture" && (
            <ChoixLibre nom={T("Date limite de paiement")} valeur={echeance} changer={setEcheance} type="date"
              options={[["", T("Selon mon délai habituel")], [dansJours(0), T("À réception")], ...[15, 30, 45, 60].map((n): [string, string] => [dansJours(n), T("{n} jours", { n })])]} />
          )}
          {type === "devis" && (
            <ChoixLibre nom={T("Devis valable")} valeur={valable} changer={setValable} type="date" options={[15, 30, 60, 90].map((n): [string, string] => [dansJours(n), T("{n} jours", { n })])} />
          )}
          <label className="block">
            <span className="font-semibold">{T("Note sur le document")}</span>
            <textarea className="mt-1 min-h-24 w-full rounded-lg border border-gris/60 bg-white p-3" maxLength={1500} value={notes} onChange={(e) => setNotes(e.currentTarget.value)} />
          </label>
          <Dicter ajouter={(x) => setNotes(suite(notes, x).slice(0, 1500))} />
          <PhrasesPretes t={t} faire={faire} droit={droit} texte={notes} ajouter={(x) => setNotes(suite(notes, x).slice(0, 1500))} />
        </Bloc>
      </Formulaire>
    </div>
  );
}

/** Mes prix : les lignes habituelles, pour remplir un devis en un clic. */
function MesPrix({ t, faire }: PropsPro) {
  const m = modele(t.structure.secteur);
  const [x, setX] = useState({ designation: "", unite: "u", prix: "", tva: String(m.lignes[0][2]) });
  const liste = t.prix ?? [];
  return (
    <div className="space-y-3">
      <LignesTypes t={t} faire={faire} />
      {liste.length === 0 ? <p className="text-sm">{T("Aucun prix gardé. Gardez une ligne depuis un devis, ou ajoutez-la ici.")}</p> : (
        <ul className="divide-y divide-trait">
          {liste.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 wrap-anywhere">{p.designation} · {argent(p.prix_ht)} / {nomUnite(p.unite)}{franchise(t) ? "" : ` · ${p.tva.toLocaleString(locale())} %`}</span>
              <button type="button" onClick={() => confirm(T("Supprimer ce prix ?")) && faire("supprimer_prix", { p_id: p.id }, T("Prix supprimé."))} className="min-h-11 shrink-0 font-semibold underline underline-offset-4">{T("Supprimer")}</button>
            </li>
          ))}
        </ul>
      )}
      <Formulaire bouton={T("Ajouter un prix")} envoyer={async () => {
        const n = nombre(x.prix);
        if (!Number.isFinite(n)) return T("Écrivez les quantités et les prix avec des chiffres.");
        if (await faire("prix", { p_structure: t.structure.id, p_id: null, p_designation: x.designation, p_unite: x.unite, p_prix: n, p_tva: nombre(x.tva || "0") }, T("Prix gardé."))) setX({ ...x, designation: "", prix: "" });
      }}>
        <Texte nom={T("Désignation")} maxLength={300} valeur={x.designation} changer={(v) => setX({ ...x, designation: v })} />
        <div className="grid grid-cols-2 gap-2">
          <ListeLibre memoire="unites" nom={T("Unité")} valeur={x.unite} changer={(v) => setX({ ...x, unite: v })} options={UNITES.map((u) => [u, T(NOMS_UNITE[u])])} autre={T("Autre unité")} placeholder={T("ex. sac, palette, passage")} />
          <Texte nom={T("Prix unitaire HT")} inputMode="decimal" valeur={x.prix} changer={(v) => setX({ ...x, prix: v })} />
          {!franchise(t) && <ListeLibre nom={T("TVA")} valeur={x.tva} changer={(v) => setX({ ...x, tva: v })} options={TAUX.map((v) => [String(v), `${v.toLocaleString(locale())} %`])} autre={T("Autre taux")} placeholder="8,5" nombre />}
        </div>
      </Formulaire>
    </div>
  );
}

/** Tout ce qui est écrit sur le document, avec les mentions obligatoires : la même liste sert à l'écran, à l'image et au PDF. */
/** Un champ de plus sur le document : « N° de commande », « Référence client », ce que le client demande. */
function ChampLibre({ ajouter, pris }: { ajouter: (nom: string, valeur: string) => void; pris: string[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState("");
  const [valeur, setValeur] = useState("");
  if (pris.length >= 12) return null;
  if (!ouvert) return <button type="button" onClick={() => setOuvert(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Ajouter un champ (n° de commande, référence…)")}</button>;
  return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <Texte nom={T("Nom du champ")} placeholder={T("N° de commande")} maxLength={40} valeur={nom} changer={setNom} />
      <Texte nom={T("Valeur")} maxLength={120} valeur={valeur} changer={setValeur} />
      <div className="grid grid-cols-2 gap-2">
        <Bouton onClick={() => { const n = nom.trim(); if (n.length < 2 || pris.includes(n) || !valeur.trim()) return; ajouter(n, valeur.trim()); setNom(""); setValeur(""); setOuvert(false); }}>{T("Ajouter")}</Bouton>
        <Bouton style="clair" onClick={() => setOuvert(false)}>{T("Annuler")}</Bouton>
      </div>
    </div>
  );
}

/** Tout le devis d'une traite : la phrase dictée (ou écrite) devient l'objet et les lignes, vérifiés avant d'être ajoutés. */
function DicterTout({ ajouter, fermer }: { ajouter: (objet: string, lignes: LigneDictee[], client?: Dictee["client"], extra?: { mode?: string; acompte?: number }) => void; fermer: () => void }) {
  const [phrase, setPhrase] = useState("");
  const [compris, setCompris] = useState<Dictee | null>(null);
  const [msg, setMsg] = useState("");
  const lire = (texte: string) => {
    const d = comprendre(texte);
    if (!d.lignes.length) { setMsg(T("Je n'ai trouvé aucun prix. Dites par exemple : « déplacement 30 euros ».")); setCompris(null); return; }
    setMsg("");
    setCompris(d);
  };
  const changer = (i: number, x: Partial<LigneDictee>) => compris && setCompris({ ...compris, lignes: compris.lignes.map((l, j) => (j === i ? { ...l, ...x } : l)) });
  return (
    <div className="space-y-3 rounded-lg border-2 border-route bg-white p-3">
      <p className="font-semibold">{T("Dites tout le devis d'une traite")}</p>
      <p className="text-sm text-gris">{T("Par exemple : « Remplacement robinet, main d'œuvre 80 euros, déplacement 30 euros, 3 joints à 5 euros, mitigeur 120 euros ».")}</p>
      <Dicter continu libelle={T("Dicter tout le devis")} ajouter={(x) => { const t = suite(phrase, x); setPhrase(t); lire(t); }} enDirect={(x) => setCompris(comprendre(suite(phrase, x)).lignes.length ? comprendre(suite(phrase, x)) : null)} />
      <label className="block">
        <span className="font-semibold">{T("Ou écrivez la phrase")}</span>
        <textarea className="mt-1 min-h-20 w-full rounded-lg border border-gris/60 bg-white p-3" maxLength={3000} value={phrase} onChange={(e) => setPhrase(e.currentTarget.value)} />
      </label>
      <Bouton style="clair" onClick={() => lire(phrase)}>{T("Comprendre la phrase")}</Bouton>
      {msg && <p role="alert" className="text-perte">{msg}</p>}
      {compris && (
        <div className="space-y-2">
          <h4 className="text-lg font-extrabold">{T("Voici ce que j'ai compris")}</h4>
          <Texte nom={T("Objet")} maxLength={200} valeur={compris.objet} changer={(x) => setCompris({ ...compris, objet: x })} />
          <Texte nom={T("Nom du client")} placeholder={T("Facultatif : dites « pour Madame Dupont »")} maxLength={160} valeur={compris.client?.nom ?? ""} changer={(x) => setCompris({ ...compris, client: { nom: x, adresse: compris.client?.adresse ?? "" } })} />
          <Texte nom={T("Adresse du client")} placeholder={T("Facultatif : dites « 12 rue de la Paix, Lyon »")} maxLength={300} valeur={compris.client?.adresse ?? ""} changer={(x) => setCompris({ ...compris, client: { nom: compris.client?.nom ?? "", adresse: x } })} />
          <div className="grid grid-cols-2 gap-2">
            <Texte nom={T("Téléphone du client")} inputMode="tel" maxLength={30} valeur={compris.client?.telephone ?? ""} changer={(x) => setCompris({ ...compris, client: { nom: compris.client?.nom ?? "", adresse: compris.client?.adresse ?? "", ...compris.client, telephone: x } })} />
            <Texte nom={T("E-mail du client")} type="email" maxLength={120} valeur={compris.client?.email ?? ""} changer={(x) => setCompris({ ...compris, client: { nom: compris.client?.nom ?? "", adresse: compris.client?.adresse ?? "", ...compris.client, email: x } })} />
          </div>
          <ListeLibre memoire="modes" max={80} nom={T("Mode de paiement")} valeur={compris.mode ?? ""} vide={T("Ne pas l'écrire")} autre={T("Autre mode de paiement")} changer={(x) => setCompris({ ...compris, mode: x || undefined })} options={MODES_PAIEMENT.map(([k]) => [k, texteMode(k)])} />
          <Texte nom={T("Acompte à la commande (%)")} inputMode="numeric" maxLength={2} placeholder={T("Facultatif : dites « acompte de 30 % »")} valeur={compris.acompte ? String(compris.acompte) : ""} changer={(x) => setCompris({ ...compris, acompte: Number(x.replace(/\D/g, "")) || undefined })} />
          {compris.lignes.map((l, i) => (
            <div key={i} className="space-y-2 rounded-lg bg-brume p-3">
              <Texte nom={T("Désignation")} maxLength={300} valeur={l.designation} changer={(x) => changer(i, { designation: x })} />
              <div className="grid grid-cols-2 gap-2">
                <Texte nom={T("Quantité")} inputMode="decimal" valeur={String(l.quantite).replace(".", ",")} changer={(x) => changer(i, { quantite: nombre(x || "0") })} />
                <Texte nom={T("Prix unitaire")} inputMode="decimal" valeur={String(l.prix).replace(".", ",")} changer={(x) => changer(i, { prix: nombre(x || "0") })} />
              </div>
              <p className="text-sm">{T(NOMS_UNITE[l.unite] ?? "pièce")} · {T("Total : {a}", { a: argent(Math.round(l.quantite * l.prix * 100) / 100) })}</p>
              <button type="button" onClick={() => setCompris({ ...compris, lignes: compris.lignes.filter((_, j) => j !== i) })} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer")}</button>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <Bouton onClick={() => { ajouter(compris.objet, compris.lignes.filter((l) => l.designation.trim() && l.quantite > 0 && Number.isFinite(l.prix)), compris.client, { mode: compris.mode, acompte: compris.acompte }); fermer(); }}>{T("Ajouter au devis")}</Bouton>
            <Bouton style="clair" onClick={fermer}>{T("Annuler")}</Bouton>
          </div>
        </div>
      )}
      {!compris && <Bouton style="clair" onClick={fermer}>{T("Fermer")}</Bouton>}
    </div>
  );
}

type Saisie = LigneVente & { saisie: string; saisieAchat: string; saisieRemise: string };
const versSaisie = (l: LigneVente): Saisie => ({ ...l, saisie: l.prix_ht ? String(l.prix_ht) : "", saisieAchat: l.achat != null ? String(l.achat) : "", saisieRemise: l.remise ? String(l.remise) : "" });

/** Lignes imprimées : titres de partie, sous-totaux et remises écrits en clair. */
function rangees(lignes: LigneVente[], fr: boolean): string[][] {
  const vide = fr ? ["", "", ""] : ["", "", "", ""];
  const out: string[][] = [];
  let partie: { nom: string; total: number } | null = null;
  const fermer = () => { if (partie) out.push([T("Sous-total {a}", { a: partie.nom }), ...vide.slice(1), argent(partie.total)]); };
  for (const l of lignes) {
    if (l.titre) { fermer(); partie = { nom: l.designation, total: 0 }; out.push([l.designation.toUpperCase(), ...vide]); continue; }
    const total = l.total_ht ?? totalLigne(l);
    if (partie) partie.total = Math.round((partie.total + total) * 100) / 100;
    out.push([l.remise ? `${l.designation} (${T("remise {a} %", { a: l.remise.toLocaleString(locale()) })})` : l.designation, `${l.quantite.toLocaleString(locale())} ${l.unite ? nomUnite(l.unite, l.quantite) : ""}`.trim(), argent(l.prix_ht), ...(fr ? [] : [`${l.tva.toLocaleString(locale())} %`]), argent(total)]);
  }
  fermer();
  return out;
}

export function lignesDocument(v: Vente, t: Tableau, signature: string | null): DocumentDessin {
  const f = v.vendeur ?? { nom: t.structure.nom, ...(t.facturation ?? {}) };
  const k = v.conditions ?? {};
  const fr = f.franchise === "oui" || k.autoliquidation === "oui";
  const ret = v.type === "facture" && k.retenue ? retenue(v.ttc, k.retenue) : 0;
  const tot = totaux(v.lignes, fr);
  const source = (t.ventes ?? []).find((x) => x.id === v.source);
  const pro = v.client.pro === "oui";
  const oui = <X,>(c: unknown, x: X) => (c ? [x] : []);
  return {
    logo: f.logo || undefined,
    vendeur: [
      `${f.raison || f.nom}${f.forme === "EI" ? " EI" : f.forme && f.forme !== "Autre" && f.forme !== "Association" ? ` ${f.forme}` : ""}`,
      ...oui(f.adresse, f.adresse), ...oui(f.siren, T("SIREN : {a}", { a: f.siren ?? "" })), ...oui(f.rm, T("Répertoire des métiers : RM {a}", { a: f.rm ?? "" })), ...oui(f.siret, T("SIRET : {a}", { a: f.siret ?? "" })),
      ...oui(f.tva_intra, T("TVA : {a}", { a: f.tva_intra ?? "" })), ...oui(f.rcs, f.rcs), ...oui(f.capital, T("Capital : {a}", { a: f.capital ?? "" })),
      ...oui(f.telephone, f.telephone), ...oui(f.email, f.email),
    ],
    client: [
      v.client.nom ?? "", ...oui(v.client.adresse, v.client.adresse!), ...oui(pro && v.client.siren, T("SIREN : {a}", { a: v.client.siren ?? "" })),
      ...oui(pro && v.client.tva_intra, T("TVA : {a}", { a: v.client.tva_intra ?? "" })), ...oui(v.client.livraison, T("Livraison : {a}", { a: v.client.livraison ?? "" })),
    ],
    titre: titreDoc(v),
    infos: [
      ...oui(v.emis, { texte: T("Date : {a}", { a: jour(v.emis) }) }),
      ...oui(v.date_prestation, { texte: T("Date de la prestation ou de la vente : {a}", { a: jour(v.date_prestation) }) }),
      ...oui(v.type === "avoir" && source?.numero, { texte: T("Avoir sur la facture n° {a}", { a: source?.numero ?? "" }), gras: true }),
      ...oui(v.type === "facture" && source?.type === "devis" && source.numero, { texte: T("Suite au devis n° {a}", { a: source?.numero ?? "" }) }),
      ...oui(v.type === "facture" && k.situation, { texte: T("Avancement total des travaux : {a} %", { a: (k.situation ?? 0).toLocaleString(locale()) }), gras: true }),
      { texte: T(NOMS_CATEGORIE.find(([c]) => c === v.categorie)![1]) },
      ...oui(v.objet, { texte: v.objet, gras: true }),
      ...Object.entries(v.details).map(([d, x]) => ({ texte: d === "acompte" ? T("Acompte à la commande : {a} %, soit {b} TTC", { a: x, b: argent(Math.round(v.ttc * Number(x)) / 100) }) : `${NOMS_DETAILS[d] ? T(NOMS_DETAILS[d]) : d} : ${d === "mode_paiement" ? texteMode(x, f.delai) : x}`, gras: d === "mode_paiement" || d === "acompte" })),
      ...oui(v.type === "devis" && k.debut, { texte: T("Début des travaux : {a}", { a: jour(k.debut ?? null) }) }),
      ...oui(v.type === "devis" && k.duree, { texte: T("Durée des travaux : {a}", { a: k.duree ?? "" }) }),
    ],
    entetes: [T("Désignation"), T("Qté"), T("PU HT"), ...(fr ? [] : [T("TVA")]), T("Total HT")],
    lignes: rangees(v.lignes, fr),
    totaux: [
      { libelle: T("Total HT"), valeur: argent(v.ht) },
      ...(fr ? [] : tot.parTaux.map(([taux, x]) => ({ libelle: T("TVA {a} %", { a: taux.toLocaleString(locale()) }), valeur: argent(x.tva) }))),
      { libelle: fr ? T("Net à payer") : T("Total TTC"), valeur: argent(v.ttc), gras: true },
      ...(ret > 0 ? [{ libelle: T("Retenue de garantie {a} %", { a: k.retenue!.toLocaleString(locale()) }), valeur: `-${argent(ret)}` }, { libelle: T("Net à payer maintenant"), valeur: argent(v.ttc - ret), gras: true }] : []),
    ],
    mentions: [
      ...oui(f.franchise === "oui", { texte: T("TVA non applicable, article 293 B du CGI.") }),
      ...oui(k.autoliquidation === "oui", { texte: T("Autoliquidation : TVA due par le preneur, article 283-2 nonies du CGI."), gras: true }),
      ...oui(k.tva_reduite === "oui" && v.lignes.some((l) => l.tva === 10), { texte: T("Le client certifie que les travaux portent sur des locaux d'habitation achevés depuis plus de deux ans et remplissent les conditions du taux de TVA de 10 % (article 279-0 bis du CGI).") }),
      ...oui(k.tva_reduite === "oui" && v.lignes.some((l) => l.tva === 5.5), { texte: T("Le client certifie que les travaux sont des travaux de rénovation énergétique de locaux d'habitation achevés depuis plus de deux ans (article 278-0 bis A du CGI).") }),
      ...oui(ret > 0, { texte: T("La retenue de garantie est payée à la fin du délai de garantie d'un an, sauf réserves.") }),
      ...oui(f.debits === "oui", { texte: T("Option pour le paiement de la TVA d'après les débits.") }),
      ...oui(v.type === "devis" && v.valable, { texte: T("Devis valable jusqu'au {a}.", { a: jour(v.valable) }) }),
      ...oui(v.type === "facture" && v.echeance, { texte: T("À payer avant le {a}.", { a: jour(v.echeance) }), gras: true }),
      ...oui(v.type === "facture", { texte: T("Pas d'escompte pour paiement anticipé.") }),
      ...oui(v.type === "facture" && pro, { texte: T("En cas de retard : {a}. Indemnité forfaitaire pour frais de recouvrement : 40 €.", { a: f.penalites || T("pénalités égales à trois fois le taux d'intérêt légal") }) }),
      ...oui(v.type === "facture" && !pro && f.penalites, { texte: T("En cas de retard : {a}.", { a: f.penalites ?? "" }) }),
      ...oui(f.moyens && v.type !== "avoir", { texte: T("Moyens de paiement : {a}", { a: texteMoyens(f.moyens ?? "") }) }),
      ...oui(f.iban && v.type === "facture", { texte: T("Virement : {a}", { a: f.iban ?? "" }) }),
      ...oui(f.assurance, { texte: T("Assurance professionnelle : {a}", { a: f.assurance ?? "" }) }),
      ...oui(f.mentions, { texte: f.mentions }),
      ...oui(v.notes, { texte: v.notes }),
    ],
    signature: v.type === "devis" ? {
      titre: T("Bon pour accord, date et signature du client"),
      image: signature ?? undefined,
      note: v.statut === "refuse" ? (v.reponse_nom ? T("Devis refusé par {a}, depuis le lien envoyé.", { a: v.reponse_nom }) : T("Devis refusé par le client.")) : v.accepte ? (v.reponse_nom && v.signe ? T("Accepté et signé à distance par {a} le {b}", { a: v.reponse_nom, b: jour(v.accepte) }) : v.signe ? T("Accepté le {a}", { a: jour(v.accepte) }) : T("Accord du client reçu le {a}, sans signature dans l'application.", { a: jour(v.accepte) })) : undefined,
    } : undefined,
    rtl: document.documentElement.dir === "rtl",
  };
}

// Un nom de fichier sans accents : certains téléphones remplacent sinon le nom par « download ».
const LETTRES: Record<string, string> = { ð: "d", Ð: "D", þ: "th", Þ: "Th", ß: "ss", ł: "l", Ł: "L", đ: "d", Đ: "D", ı: "i", æ: "ae", Æ: "AE", ø: "o", Ø: "O" };
export const nomFichier = (v: Vente, ext: string) => {
  const simple = nomCourt(v).normalize("NFD").replace(/\p{M}/gu, "").replace(/[ðÐþÞßłŁđĐıæÆøØ]/g, (c) => LETTRES[c]).replace(/[^A-Za-z0-9 _-]+/g, " ").replace(/\s+/g, " ").trim();
  return `${/[A-Za-z]{2}/.test(simple.replace(/[DFA]-\d{4}-\d+/, "")) ? simple : v.numero ?? "document"}.${ext}`;
};

/** Le document tel qu'il est imprimé, avec toutes les mentions obligatoires. */
/** Le document tel qu'il s'imprime : pour l'entreprise et pour le client qui ouvre le lien. */
export function VueDocument({ d }: { d: DocumentDessin }) {
  return (
    <>
    <div className="flex flex-wrap justify-between gap-4">
      <div>
        {d.logo && <img src={d.logo} alt={T("Logo")} className="mb-2 max-h-20 w-auto object-contain" />}
        {d.vendeur.map((x, i) => <p key={i} className={i ? "" : "text-lg font-extrabold"}>{x}</p>)}
      </div>
      <div className="sm:text-end">
        {d.client.map((x, i) => <p key={i} className={i ? "" : "font-semibold"}>{x}</p>)}
      </div>
    </div>
    <h2 className="text-2xl font-extrabold">{d.titre}</h2>
    <div>{d.infos.map((x, i) => <p key={i} className={x.gras ? "font-semibold" : ""}>{x.texte}</p>)}</div>
    {d.entetes.length > 0 && <table className="w-full border-collapse text-start text-[0.8rem] sm:text-[0.95rem]">
      <thead>
        <tr className="border-b-2 border-[#141212] text-start">
          {d.entetes.map((x, i) => <th key={i} className={`py-1 align-bottom ${i ? "ps-2 text-end" : "text-start"}`}>{x}</th>)}
        </tr>
      </thead>
      <tbody>
        {d.lignes.map((r, i) => (
          <tr key={i} className="border-b border-[#e2e1e3] align-top">
            {r.map((x, j) => <td key={j} className={j ? "py-1 ps-2 text-end whitespace-nowrap" : "py-1 pe-1"}>{x}</td>)}
          </tr>
        ))}
      </tbody>
    </table>}
    <div className="ms-auto max-w-xs space-y-0.5">
      {d.totaux.map((x, i) => <p key={i} className={`flex justify-between ${x.gras ? "text-lg font-extrabold" : ""}`}><span>{x.libelle}</span><span>{x.valeur}</span></p>)}
    </div>
    <div className="space-y-1 text-sm">{d.mentions.map((x, i) => <p key={i} className={`whitespace-pre-line ${x.gras ? "font-semibold" : ""}`}>{x.texte}</p>)}</div>
    {d.signature && (
      <div className="grid grid-cols-2 gap-4 pt-4">
        <div>
          <p className="font-semibold">{d.signature.titre}</p>
          {d.signature.image ? <img src={d.signature.image} alt={T("Signature du client")} className="h-24 w-full object-contain" /> : <div className="h-24 border border-dashed border-[#636062]" />}
          {d.signature.note && <p className="text-sm">{d.signature.note}</p>}
        </div>
      </div>
    )}
    {d.photos?.length ? (
      <div className="grid grid-cols-2 gap-3 pt-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {d.photos.map((x, i) => <figure key={i} className="space-y-1"><img src={x.image} alt={x.legende} className="w-full rounded border border-[#d8d4d0] object-cover" /><figcaption className="text-sm">{x.legende}</figcaption></figure>)}
      </div>
    ) : null}
    </>
  );
}

function Feuille({ v, t, fermer, auto = false }: { v: Vente; t: Tableau; fermer: () => void; auto?: boolean }) {
  const [signature, setSignature] = useState<string | null>(null);
  const [etat, setEtat] = useState("");
  useEffect(() => {
    if (v.signe) base<string | null>("vente_signature", { p_id: v.id }).then(setSignature, () => {});
  }, [v.id, v.signe]);
  const d = lignesDocument(v, t, signature);
  const texteEnvoi = () => v.type === "devis" && v.statut === "emis" ? T("Voici votre devis {a}. Pour l'accepter, signez-le avec la mention « bon pour accord » et renvoyez-le, ou répondez à ce message.", { a: v.numero ?? "" }) : T("Voici votre document {a}.", { a: v.numero ?? "" });
  const fichier = async (quoi: "pdf" | "image" | "partager" | "email") => {
    setEtat(T("Un instant…"));
    try {
      const dd = { ...d, rtl: document.documentElement.dir === "rtl" };
      const b = quoi === "image" ? await versImage(dd) : await versPdf(dd, pieceFacturX(v, t));
      const nom = nomFichier(v, quoi === "image" ? "jpg" : "pdf");
      if (quoi === "email") {
        const sujet = `${d.titre}${v.numero ? ` ${v.numero}` : ""} · ${t.facturation?.raison || t.structure.nom}`;
        const corps = [T("Bonjour,"), T("Vous trouverez en pièce jointe votre document {a}.", { a: v.numero ?? "" }), T("Bien cordialement,"), t.facturation?.raison || t.structure.nom].join("\n\n");
        const f = new File([b], nom, { type: b.type });
        if (navigator.canShare?.({ files: [f] })) {
          try { await navigator.share({ files: [f], title: sujet, text: corps }); } catch {}
          setEtat("");
        } else {
          enregistrer(nom, b);
          location.href = `mailto:${encodeURIComponent(v.client?.email ?? "")}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
          setEtat(T("Le PDF est enregistré : ajoutez-le en pièce jointe de l'e-mail."));
        }
        return;
      }
      if (quoi === "partager") {
        const texte = texteEnvoi();
        const partage = await partagerFichier(nom, b, texte);
        setEtat(partage ? "" : T("Votre téléphone ne peut pas partager ce fichier : il est enregistré. Envoyez-le depuis vos fichiers."));
      } else {
        enregistrer(nom, b);
        setEtat(T("Fichier enregistré : {a}", { a: nom }));
      }
    } catch {
      setEtat(T("Le fichier n'a pas pu être créé. Réessayez."));
    }
  };
  // Envoyé tout de suite après le numéro : le téléphone propose WhatsApp, SMS, e-mail… (paquet 45).
  useEffect(() => {
    if (!auto) return;
    let fini = false;
    (async () => {
      try {
        const b = await versPdf({ ...d, rtl: document.documentElement.dir === "rtl" }, pieceFacturX(v, t));
        const f = new File([b], nomFichier(v, "pdf"), { type: b.type });
        if (fini || !navigator.canShare?.({ files: [f] })) return;
        await navigator.share({ files: [f], title: d.titre, text: texteEnvoi() });
      } catch { /* le téléphone a refusé sans geste : le bouton ci-dessous reste là */ }
    })();
    return () => { fini = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <div className="feuille-contrat fixed inset-0 z-50 overflow-auto bg-white text-[#141212]" role="dialog" aria-modal="true" aria-label={d.titre}>
      <div className="mx-auto max-w-2xl space-y-4 p-5 text-[0.95rem]">
        <div className="space-y-2 print:hidden">
          {v.type !== "devis" && v.numero && (
            <p className="rounded-lg bg-brume p-3 text-sm">
              {T("Facture électronique : le PDF contient aussi le fichier Factur-X que les logiciels de vos clients lisent tout seuls.")}
              {!(v.vendeur ?? t.facturation)?.siren && <span className="mt-1 block font-semibold text-perte">{T("Ajoutez votre SIREN et votre adresse dans « Modifier mes informations de facturation » pour une facture électronique complète.")}</span>}
            </p>
          )}
          {auto && <p role="status" className="rounded-lg border-s-8 border-gain bg-brume p-3 font-semibold">{T("{a} est prêt. Touchez « Partager au client » et choisissez WhatsApp, SMS ou e-mail.", { a: d.titre })}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Bouton onClick={() => fichier("partager")}>{T("Partager au client")}</Bouton>
            <Bouton style="clair" onClick={() => fichier("email")}>{T("Préparer l'e-mail")}</Bouton>
            <Bouton style="clair" onClick={() => fichier("pdf")}>{T("Enregistrer en PDF")}</Bouton>
            <Bouton style="clair" onClick={() => fichier("image")}>{T("Enregistrer en image")}</Bouton>
            <Bouton style="clair" onClick={() => window.print()}>{T("Imprimer")}</Bouton>
          </div>
          <Bouton style="clair" onClick={fermer}>{T("Fermer")}</Bouton>
          <p role="status" className={etat ? "text-sm font-semibold" : "sr-only"}>{etat}</p>
        </div>
        <VueDocument d={d} />
      </div>
    </div>,
    document.body,
  );
}

function Accepter({ v, faire, fermer }: { v: Vente; fermer: () => void } & Pick<PropsPro, "faire">) {
  const [signature, setSignature] = useState("");
  const [sansSigner, setSansSigner] = useState(false);
  return (
    <Formulaire bouton={T("Valider l'accord du client")} annuler={fermer} envoyer={async () => {
      if (!signature && !sansSigner) return T("Le client doit signer, ou cochez qu'il a donné son accord autrement.");
      if (await faire("devis_reponse", { p_id: v.id, p_accepte: true, p_signature: sansSigner ? null : signature }, T("Devis accepté."))) fermer();
    }}>
      <Coche coche={sansSigner} changer={setSansSigner}>{T("Le client a accepté le devis sans signer ici (par message, email ou téléphone)")}</Coche>
      {!sansSigner && (
        <>
          <p className="text-sm">{T("Le client lit le devis, écrit « bon pour accord » en signant ici.")}</p>
          <Signature nom={T("Signature du client")} changer={setSignature} />
        </>
      )}
    </Formulaire>
  );
}

function Ligne({ v, t, faire, droit, ouvrir }: { v: Vente; ouvrir: (type: Vente["type"], depart: Partial<Vente>) => void } & PropsPro) {
  const [action, setAction] = useState<"" | "modifier" | "voir" | "envoyer" | "accepter" | "acompte" | "situation">("");
  const [avance, setAvance] = useState("");
  const [pct, setPct] = useState("30");
  const [info, setInfo] = useState("");
  const acomptes = (t.ventes ?? []).filter((x) => x.source === v.id && x.conditions?.acompte === "oui" && x.statut === "emis");
  const situations = (t.ventes ?? []).filter((x) => x.source === v.id && x.conditions?.situation && x.statut === "emis").sort((a, b) => (a.conditions!.situation! - b.conditions!.situation!));
  const dejaPct = situations.at(-1)?.conditions?.situation ?? 0;
  const reprise = { client_id: v.client_id, client: v.client, categorie: v.categorie, details: v.details, objet: v.objet };
  const plusieurs = new Set(v.lignes.map((l) => l.tva)).size > 1;
  const brouillon = v.statut === "brouillon";
  const ETATS: Record<string, [string, string]> = { brouillon: [v.type === "devis" ? "À envoyer" : "Brouillon", "bg-signal"], emis: [v.type === "devis" ? "Envoyé" : "Émise", "bg-route text-white"], accepte: ["Accepté", "bg-gain text-white"], refuse: ["Refusé", "bg-perte text-white"] };
  const [nomEtat, couleur] = ETATS[v.statut];
  const texte = () => [
    nomCourt(v),
    t.facturation?.raison || t.structure.nom,
    v.objet,
    T("Montant : {a}", { a: argent(v.ttc) }),
    v.echeance && v.type === "facture" && T("À payer avant le {a}.", { a: jour(v.echeance) }),
  ];
  if (action === "modifier") return <li><Editeur t={t} faire={faire} droit={droit} v={v} type={v.type} fermer={() => setAction("")} /></li>;
  return (
    <li className={carte}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold wrap-anywhere">{nomCourt(v)} · {v.client.nom}</h3>
          <p className="text-gris">{[v.objet, jour(v.emis ?? v.cree)].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="shrink-0 text-end">
          <p className="text-lg font-extrabold">{argent(v.ttc)}</p>
          <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${couleur}`}>{T(nomEtat)}</span>
        </div>
      </div>
      {action === "acompte" && (
        <Formulaire bouton={T("Préparer la facture d'acompte")} annuler={() => setAction("")} envoyer={async () => {
          const n = nombre(pct);
          if (!(n > 0 && n < 100)) return T("Écrivez un pourcentage entre 1 et 99.");
          setAction("");
          ouvrir("facture", { ...reprise, source: v.id, conditions: { acompte: "oui" }, lignes: lignesAcompte(v.lignes, n, v.numero ?? "", (taux) => plusieurs ? T("Acompte de {a} % sur le devis n° {b}, TVA {c} %", { a: n.toLocaleString(locale()), b: v.numero ?? "", c: taux.toLocaleString(locale()) }) : T("Acompte de {a} % sur le devis n° {b}", { a: n.toLocaleString(locale()), b: v.numero ?? "" })) });
        }}>
          <ChoixLibre nom={T("Pourcentage de l'acompte")} valeur={pct} changer={setPct} type="nombre" options={["10", "20", "30", "40", "50"].map((x) => [x, `${x} %`])} />
          {acomptes.length > 0 && <p className="text-sm">{T("Déjà facturé en acompte : {a}", { a: argent(acomptes.reduce((x, a) => x + a.ttc, 0)) })}</p>}
        </Formulaire>
      )}
      {action === "situation" && (
        <Formulaire bouton={T("Préparer la facture de situation")} annuler={() => setAction("")} envoyer={async () => {
          const n = nombre(avance);
          if (!(n > dejaPct && n <= 100)) return T("Écrivez un avancement entre {a} et 100 %.", { a: (dejaPct + 1).toLocaleString(locale()) });
          setAction("");
          const no = situations.length + 1;
          ouvrir("facture", { ...reprise, source: v.id, conditions: { situation: n }, lignes: lignesSituation(v.lignes, n, situations.map((x) => x.lignes),
            (taux) => plusieurs ? T("Situation n° {a} : travaux réalisés à {b} % du devis n° {c}, TVA {d} %", { a: no, b: n.toLocaleString(locale()), c: v.numero ?? "", d: taux.toLocaleString(locale()) }) : T("Situation n° {a} : travaux réalisés à {b} % du devis n° {c}", { a: no, b: n.toLocaleString(locale()), c: v.numero ?? "" }),
            (taux) => plusieurs ? T("Déjà facturé dans les situations précédentes, TVA {a} %", { a: taux.toLocaleString(locale()) }) : T("Déjà facturé dans les situations précédentes")) });
        }}>
          <ChoixLibre nom={T("Avancement total des travaux (%)")} valeur={avance} changer={setAvance} type="nombre" options={["25", "50", "75", "100"].filter((x) => Number(x) > dejaPct).map((x) => [x, `${x} %`])} />
          {situations.length > 0 && <p className="text-sm">{T("Déjà facturé : {a} % des travaux, en {b} situation(s).", { a: dejaPct.toLocaleString(locale()), b: situations.length })}</p>}
        </Formulaire>
      )}
      {action === "accepter" ? <Accepter v={v} faire={faire} fermer={() => setAction("")} /> : action === "acompte" || action === "situation" ? null : (() => {
        // Les boutons dans l'ordre de l'action logique suivante : les 3 premiers restent visibles, le reste va dans « Plus d'options ».
        const lien = "min-h-11 font-semibold underline underline-offset-4";
        const devisOuvert = v.type === "devis" && (v.statut === "accepte" || v.statut === "emis");
        const vieux = v.type === "devis" && v.statut === "emis" && v.emis && Date.now() - Date.parse(v.emis) > 5 * 86_400_000;
        const liste: [string, ReactNode][] = [];
        const ajouter = (c: unknown, cle: string, el: ReactNode) => { if (c) liste.push([cle, el]); };
        ajouter(brouillon, "partager", (
          <Bouton onClick={async () => {
            if (!confirm(v.type === "devis" ? T("Envoyer ce devis au client ? Il reçoit son numéro.") : T("Envoyer au client ? Le document reçoit son numéro et ne pourra plus être modifié."))) return;
            if (await faire("emettre", { p_id: v.id }, T("Numéro donné. Choisissez comment l'envoyer au client."))) setAction("envoyer");
          }}>{T("Envoyer au client")}</Bouton>
        ));
        ajouter(brouillon, "modifier", <Bouton style="clair" onClick={() => setAction("modifier")}>{T("Modifier")}</Bouton>);
        ajouter(v.type === "devis" && v.statut === "accepte" && situations.length === 0 && "1", "facture", <Bouton onClick={() => ouvrir("facture", { ...reprise, source: v.id, lignes: [...v.lignes, ...deductions(acomptes, (n) => T("Acompte déjà facturé, facture n° {a}", { a: n }))] })}>{acomptes.length ? T("Faire la facture finale") : T("Faire la facture")}</Bouton>);
        ajouter(v.type === "devis" && v.statut === "accepte" && affiche(t, "chantiers") && "1", "chantier", (
          <Bouton style="clair" onClick={async () => {
            const ouvrirChantier = (id: string) => { try { sessionStorage.setItem("fx-chantier-ouvrir", id); } catch {} window.dispatchEvent(new CustomEvent("fx-aller", { detail: "chantiers" })); };
            if (v.projet && t.projets.some((x) => x.id === v.projet)) return ouvrirChantier(v.projet);
            if (!(await faire("chantier_depuis_devis", { p_vente: v.id }, T("Chantier créé avec les tâches et les matériaux du devis.")))) return;
            try { ouvrirChantier(await base<string>("chantier_depuis_devis", { p_vente: v.id })); } catch { /* le chantier est créé : il est dans l'onglet Chantiers */ }
          }}>{v.projet && t.projets.some((x) => x.id === v.projet) ? T("Ouvrir le chantier") : T("Créer le chantier depuis ce devis")}</Bouton>
        ));
        ajouter(vieux, "relancer", (
          <Bouton style="clair" onClick={() => partager([
            T("Bonjour, je reviens vers vous au sujet du devis {a} du {b}, d'un montant de {c}.", { a: v.numero ?? "", b: jour(v.emis!), c: argent(v.ttc) }),
            T("Avez-vous des questions ? Je peux l'adapter si besoin."),
            ...(v.lien ? [T("Pour l'accepter, signez ici :"), `${location.origin}/signer#${v.lien}`] : []),
            t.facturation?.raison || t.structure.nom,
          ].join("\n"))}>{T("Relancer le client")}</Bouton>
        ));
        ajouter(v.type === "devis" && v.statut === "emis", "signer", <Bouton onClick={async () => {
          setInfo(T("Un instant…"));
          try {
            const lien = await base<string>("lien_devis", { p_id: v.id });
            const url = `${location.origin}/signer#${lien}`;
            await partager([T("Voici votre devis {a} de {b}, d'un montant de {c}.", { a: v.numero ?? "", b: t.facturation?.raison || t.structure.nom, c: argent(v.ttc) }), T("Lisez-le, puis acceptez-le en signant sur votre téléphone, ou refusez-le :"), url].join("\n"));
            setInfo(T("Lien prêt. Dès que le client répond, le devis passe en « Accepté » ou « Refusé »."));
          } catch (e) {
            setInfo(e instanceof Error ? T(e.message) : T("L'action n'a pas abouti. Vérifiez les champs, puis réessayez."));
          }
        }}>{T("Faire signer à distance")}</Bouton>);
        ajouter(v.type === "devis" && v.statut === "emis", "accepte", <Bouton style="clair" onClick={() => setAction("accepter")}>{T("Le client accepte")}</Bouton>);
        ajouter("1", "voir", <Bouton style="clair" onClick={() => setAction("voir")}>{brouillon ? T("Aperçu") : T("Voir, PDF, image, partager")}</Bouton>);
        ajouter(v.type === "facture" && v.statut === "emis" && !brouillon && "1", "envoyer", <Partager nom={T("Envoyer au client")} texte={texte} />);
        ajouter(v.type === "devis" && v.statut === "emis", "refuse", <Bouton style="clair" onClick={() => confirm(T("Noter que le client refuse ce devis ?")) && faire("devis_reponse", { p_id: v.id, p_accepte: false }, T("Devis noté comme refusé."))}>{T("Le client refuse")}</Bouton>);
        ajouter(devisOuvert && v.statut === "emis" && situations.length === 0 && "1", "facture2", <Bouton style="clair" onClick={() => ouvrir("facture", { ...reprise, source: v.id, lignes: [...v.lignes, ...deductions(acomptes, (n) => T("Acompte déjà facturé, facture n° {a}", { a: n }))] })}>{acomptes.length ? T("Faire la facture finale") : T("Faire la facture")}</Bouton>);
        ajouter(devisOuvert && situations.length === 0 && "1", "acompte", <Bouton style="clair" onClick={() => setAction("acompte")}>{T("Facture d'acompte")}</Bouton>);
        ajouter(devisOuvert && acomptes.length === 0 && dejaPct < 100 && "1", "situation", <Bouton style="clair" onClick={() => { setAvance(""); setAction("situation"); }}>{situations.length ? T("Situation suivante") : T("Facture de situation")}</Bouton>);
        ajouter(v.type === "facture" && v.statut === "emis", "avoir", <Bouton style="clair" onClick={() => ouvrir("avoir", { client_id: v.client_id, client: v.client, categorie: v.categorie, lignes: v.lignes.map((l) => ({ ...l, prix_ht: Math.abs(l.prix_ht) })), details: v.details, objet: v.objet, source: v.id })}>{T("Faire un avoir")}</Bouton>);
        ajouter(v.type === "facture" && v.statut === "emis" && t.facturation?.avis, "avis", (
          <Bouton style="clair" onClick={() => partager([T("Merci pour votre confiance."), T("Si vous êtes satisfait, un avis nous aide beaucoup :"), t.facturation!.avis!, t.facturation?.raison || t.structure.nom].join("\n"))}>{T("Demander un avis au client")}</Bouton>
        ));
        ajouter(!brouillon && v.type !== "facture" && "1", "envoyer2", <Partager nom={T("Envoyer au client")} texte={texte} />);
        ajouter(v.client.email && !brouillon && "1", "email", <a className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" href={`mailto:${v.client.email}?subject=${encodeURIComponent(nomCourt(v))}&body=${encodeURIComponent(texte().filter(Boolean).join("\n"))}`}>{T("Écrire un email")}</a>);
        ajouter(v.type !== "avoir" && v.conditions?.acompte !== "oui" && "1", "dupliquer", (
          <button type="button" onClick={() => ouvrir(v.type, { ...reprise, lignes: v.lignes.filter((l) => !l.designation.startsWith(T("Acompte déjà facturé, facture n° {a}", { a: "" }))), conditions: { ...(v.conditions ?? {}), acompte: undefined } })} className={lien}>{T("Dupliquer")}</button>
        ));
        ajouter(brouillon, "supprimer", <button type="button" onClick={() => confirm(v.type === "devis" ? T("Supprimer ce devis ?") : T("Supprimer ce brouillon ?")) && faire("supprimer_brouillon", { p_id: v.id }, v.type === "devis" ? T("Devis supprimé.") : T("Brouillon supprimé."))} className={lien}>{v.type === "devis" ? T("Supprimer le devis") : T("Supprimer le brouillon")}</button>);
        const vus = liste.slice(0, 3), reste = liste.slice(3);
        return (
          <>
            <div className="flex flex-wrap gap-2">{vus.map(([c, el]) => <Fragment key={c}>{el}</Fragment>)}</div>
            {info && <p role="status" className="font-semibold">{info}</p>}
            {v.reponse_nom && v.statut !== "emis" && <p className="text-sm">{v.statut === "accepte" ? T("Accepté et signé à distance par {a} le {b}", { a: v.reponse_nom, b: jour(v.accepte) }) : T("Devis refusé par {a}, depuis le lien envoyé.", { a: v.reponse_nom })}</p>}
            {(reste.length > 0 || (!brouillon && v.type !== "devis")) && (
              <Plus>
                <div className="flex flex-wrap items-center gap-2">{reste.map(([c, el]) => <Fragment key={c}>{el}</Fragment>)}</div>
                {!brouillon && v.type !== "devis" && <p className="text-sm text-gris">{T("Un document émis ne se modifie pas et ne se supprime pas. Pour corriger une facture, faites un avoir.")}</p>}
              </Plus>
            )}
          </>
        );
      })()}
      {(action === "voir" || action === "envoyer") && <Feuille v={v} t={t} auto={action === "envoyer"} fermer={() => setAction("")} />}
    </li>
  );
}

/** Le mois en un coup d'œil : facturé, devis acceptés, dépenses, comparé au mois dernier. */
function AuMois({ t }: { t: Tableau }) {
  const mois = (d = 0) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() + d); return x.toLocaleDateString("sv-SE").slice(0, 7); };
  const calcul = (m: string) => {
    const v = (t.ventes ?? []).filter((x) => x.statut !== "brouillon");
    const facture = v.filter((x) => x.type !== "devis" && (x.emis ?? "").slice(0, 7) === m).reduce((s, x) => s + x.ht, 0);
    const devis = v.filter((x) => x.type === "devis" && x.statut === "accepte" && (x.accepte ?? "").slice(0, 7) === m).reduce((s, x) => s + x.ht, 0);
    const depenses = (t.tickets ?? []).filter((x) => x.quand.slice(0, 7) === m).reduce((s, x) => s + x.montant / (1 + (x.taux ?? 20) / 100), 0)
      + (t.frais ?? []).filter((x) => x.quand.slice(0, 7) === m).reduce((s, x) => s + x.montant - (x.tva ?? 0), 0);
    return { facture, devis, depenses };
  };
  const a = calcul(mois()), b = calcul(mois(-1));
  if (!a.facture && !a.devis && !a.depenses && !b.facture) return null;
  const ligne = (nom: string, x: number, avant: number) => (
    <div className="flex items-baseline justify-between gap-3">
      <span>{nom}</span>
      <span className="text-end"><b>{argent(x)}</b>{avant > 0 && <span className="block text-sm text-gris">{T("Mois dernier : {a}", { a: argent(avant) })}</span>}</span>
    </div>
  );
  return (
    <div className={carte}>
      <h3 className="text-lg font-extrabold">{T("Ce mois-ci (HT)")}</h3>
      {ligne(T("Facturé"), a.facture, b.facture)}
      {ligne(T("Devis acceptés"), a.devis, b.devis)}
      {ligne(T("Carburant et frais"), a.depenses, b.depenses)}
    </div>
  );
}

/** Factures dont la date de paiement est passée. FULLX ne note pas les paiements : on vérifie, on relance, ou on cache.
 * Trois niveaux de relance selon le retard : un rappel aimable, une relance ferme, puis une mise en demeure. */
export function niveauRelance(jours: number): 1 | 2 | 3 {
  return jours >= 30 ? 3 : jours >= 15 ? 2 : 1;
}
const NIVEAUX = { 1: "Rappel aimable", 2: "Relance ferme", 3: "Mise en demeure" } as const;

function messageRelance(v: Vente, t: Tableau, niveau: 1 | 2 | 3) {
  const nom = t.facturation?.raison || t.structure.nom;
  const base = { a: v.numero ?? "", b: argent(v.ttc), c: jour(v.echeance) };
  if (niveau === 1) return [T("Bonjour, sauf erreur de notre part, la facture {a} de {b} n'est pas encore réglée. Elle était à payer avant le {c}.", base), T("Merci de faire le nécessaire. Si c'est déjà fait, ne tenez pas compte de ce message."), nom];
  if (niveau === 2) return [T("Bonjour, malgré notre premier rappel, la facture {a} de {b}, à payer avant le {c}, reste impayée.", base), T("Merci de la régler sous 8 jours ou de nous dire quand le paiement sera fait."), nom];
  return [
    T("Mise en demeure de payer"),
    T("Malgré nos relances, la facture {a} de {b}, à payer avant le {c}, n'est toujours pas réglée.", base),
    T("Nous vous mettons en demeure de la payer sous 8 jours à compter de ce message."),
    v.client.pro === "oui" ? T("Des pénalités de retard et une indemnité forfaitaire de 40 € pour frais de recouvrement s'appliquent, comme indiqué sur la facture.") : T("Sans paiement dans ce délai, nous engagerons les démarches de recouvrement."),
    nom,
  ];
}

function EnRetard({ t }: { t: Tableau }) {
  const [vues, setVues] = useStocke<string[]>("pro-payees", []);
  const [relances, setRelances] = useStocke<Record<string, string[]>>("pro-relances", {});
  const auj = new Date().toLocaleDateString("sv-SE");
  const ilYa7 = new Date(Date.now() - 7 * 86_400_000).toLocaleDateString("sv-SE");
  const liste = (t.ventes ?? []).filter((v) => v.type === "facture" && v.statut === "emis" && v.echeance && v.echeance < auj && !vues.includes(v.id));
  if (!liste.length) return null;
  const derniere = (id: string) => (relances[id] ?? []).at(-1);
  // À relancer aujourd'hui : jamais relancée, ou pas depuis 7 jours.
  const aFaire = liste.filter((v) => (derniere(v.id) ?? "") < ilYa7);
  const retard = (v: Vente) => Math.floor((Date.parse(auj) - Date.parse(v.echeance!)) / 86_400_000);
  return (
    <div className={`${carte} border-s-8 border-s-perte`}>
      <h3 className="text-lg font-extrabold">{T("À relancer aujourd'hui ({a})", { a: aFaire.length })}</h3>
      <p className="text-sm text-gris">{T("Factures dont la date de paiement est passée : {a}. Vérifiez qu'elles sont payées, sinon relancez le client.", { a: liste.length })}</p>
      <ul className="space-y-2">
        {[...aFaire, ...liste.filter((v) => !aFaire.includes(v))].slice(0, 30).map((v) => {
          const n = Math.max(niveauRelance(retard(v)), Math.min(3, (relances[v.id]?.length ?? 0) + 1) as 1 | 2 | 3) as 1 | 2 | 3;
          const d = derniere(v.id);
          return (
            <li key={v.id} className={`space-y-1 rounded-lg p-3 ${aFaire.includes(v) ? "bg-brume" : "bg-white opacity-80"}`}>
              <p className="font-semibold wrap-anywhere">{nomCourt(v)} · {v.client.nom} · {argent(v.ttc)}</p>
              <p className="text-sm">{T("À payer avant le {a}.", { a: jour(v.echeance) })} {T("Retard : {a} jour(s).", { a: retard(v) })}</p>
              {d && <p className="text-sm text-gris">{T("Relancée {a} fois, la dernière le {b}.", { a: relances[v.id].length, b: jour(d) })}</p>}
              <div className="grid grid-cols-2 gap-2">
                <Bouton style="clair" onClick={async () => { await partager(messageRelance(v, t, n).join("\n")); setRelances({ ...relances, [v.id]: [...(relances[v.id] ?? []), auj].slice(-10) }); }}>{T(NIVEAUX[n])}</Bouton>
                <Bouton style="clair" onClick={() => setVues([...vues, v.id].slice(-500))}>{T("C'est payé, cacher")}</Bouton>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Devis envoyés sans réponse, qui ne seront bientôt plus valables : le moment de rappeler le client. */
function DevisAExpirer({ t }: { t: Tableau }) {
  const [vus, setVus] = useStocke<string[]>("pro-devis-vus", []);
  const auj = new Date().toLocaleDateString("sv-SE");
  const limite = new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("sv-SE");
  const liste = (t.ventes ?? []).filter((v) => v.type === "devis" && v.statut === "emis" && v.valable && v.valable >= auj && v.valable <= limite && !vus.includes(v.id));
  if (!liste.length) return null;
  return (
    <div className={`${carte} border-s-8 border-s-signal`}>
      <h3 className="text-lg font-extrabold">{T("Devis bientôt plus valables ({a})", { a: liste.length })}</h3>
      <p className="text-sm text-gris">{T("Le client n'a pas encore répondu. Un petit message peut décider.")}</p>
      <ul className="space-y-2">
        {liste.slice(0, 20).map((v) => (
          <li key={v.id} className="space-y-1 rounded-lg bg-brume p-3">
            <p className="font-semibold wrap-anywhere">{nomCourt(v)} · {v.client.nom} · {argent(v.ttc)}</p>
            <p className="text-sm">{T("Devis valable jusqu'au {a}.", { a: jour(v.valable) })}</p>
            <div className="grid grid-cols-2 gap-2">
              <Bouton style="clair" onClick={() => partager([T("Bonjour, notre devis {a} de {b} est valable jusqu'au {c}. Avez-vous pu le regarder ? Je reste disponible pour en parler.", { a: v.numero ?? "", b: argent(v.ttc), c: jour(v.valable) }), t.facturation?.raison || t.structure.nom].join("\n"))}>{T("Relancer")}</Bouton>
              <Bouton style="clair" onClick={() => setVus([...vus, v.id].slice(-500))}>{T("Cacher")}</Bouton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Ventes(p: PropsPro) {
  const { t } = p;
  // Arrivé depuis un chantier : le devis est prérempli avec ses matériaux.
  const [nouveau, setNouveau] = useState<{ type: Vente["type"]; depart?: Partial<Vente> } | null>(() => {
    try {
      const d = sessionStorage.getItem("fx-devis-depart");
      if (!d) return null;
      sessionStorage.removeItem("fx-devis-depart");
      const { __type, ...depart } = JSON.parse(d);
      return { type: __type === "facture" ? "facture" : "devis", depart };
    } catch {
      return null;
    }
  });
  const [infos, setInfos] = useState(false);
  const [vue, setVue] = useState<"tout" | "devis" | "facture">("tout");
  const toutes = t.ventes ?? [];
  const liste = toutes.filter((v) => vue === "tout" || (vue === "devis" ? v.type === "devis" : v.type !== "devis"));
  const complet = !!(t.facturation?.adresse && (t.facturation?.siren || t.facturation?.siret));
  const an = new Date().getFullYear();
  const factureAn = toutes.filter((v) => v.type !== "devis" && v.statut === "emis" && new Date(v.emis!).getFullYear() === an).reduce((s, v) => s + v.ttc, 0);
  const ouvrir = (type: Vente["type"], depart?: Partial<Vente>) => {
    setNouveau({ type, depart });
    window.scrollTo(0, 0);
  };
  const exporter = () => {
    const lignes = toutes.filter((v) => v.statut !== "brouillon" && v.type !== "devis").sort((a, b) => (a.numero ?? "").localeCompare(b.numero ?? ""));
    telecharger(`factures-${an}.csv`, versTableur([T("Numéro"), T("Type"), T("Date"), T("Client"), T("SIREN du client"), T("Total HT"), T("TVA"), T("Total TTC"), T("Date limite de paiement")],
      lignes.map((v) => [v.numero, T(NOMS_TYPE[v.type]), jour(v.emis), v.client.nom ?? "", v.client.siren ?? "", v.ht, v.tva, v.ttc, jour(v.echeance)])));
  };
  return (
    <div className="space-y-4">
      <p>{T("Devis signés par le client, factures avec les mentions obligatoires, avoirs pour corriger. Les numéros se suivent sans trou.")}</p>
      {!complet && !infos && (
        <div className="rounded-lg border-s-8 border-s-signal bg-white p-4">
          <p className="font-semibold">{T("Avant la première facture, remplissez vos informations : nom, adresse, SIREN.")}</p>
          {p.droit("equipe") && <Bouton onClick={() => setInfos(true)}>{T("Remplir mes informations")}</Bouton>}
        </div>
      )}
      {infos && <div className={carte}><InfosFacturation {...p} fermer={() => setInfos(false)} /></div>}
      {nouveau ? (
        <Editeur {...p} type={nouveau.type} depart={nouveau.depart} fermer={() => setNouveau(null)} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Bouton onClick={() => ouvrir("devis")}>{T("Nouveau devis")}</Bouton>
          <Bouton onClick={() => ouvrir("facture")}>{T("Nouvelle facture")}</Bouton>
        </div>
      )}
      <div className={carte}><p className="text-gris">{T("Facturé cette année")}</p><p className="text-2xl font-extrabold">{argent(factureAn)}</p></div>
      <AuMois t={t} />
      <ChiffresDuMois t={t} />
      <ArgentDeCote t={t} />
      <EnRetard t={t} />
      <DevisAExpirer t={t} />
      {toutes.length > 0 && <SousOnglets nom={T("Afficher")} valeur={vue} changer={setVue} choix={[["tout", T("Tout")], ["devis", T("Devis")], ["facture", T("Factures et avoirs")]]} />}
      {liste.length === 0 ? <p>{T("Aucun document pour le moment.")}</p> : <ul className="space-y-3">{liste.slice(0, 200).map((v) => <Ligne key={v.id} v={v} {...p} ouvrir={ouvrir} />)}</ul>}
      <Bloc titre={T("Mes prix")} range nombre={(t.prix ?? []).length}>
        <MesPrix {...p} />
      </Bloc>
      {(t.modeles ?? []).length > 0 && (
        <Bloc titre={T("Mes modèles de devis")} range nombre={(t.modeles ?? []).length}>
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {(t.modeles ?? []).map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 px-3 py-1">
                <span className="min-w-0 wrap-anywhere"><b>{x.nom}</b> · {T("{a} lignes", { a: x.lignes.length })}</span>
                <span className="flex shrink-0 gap-3">
                  <button type="button" onClick={() => ouvrir("devis", { lignes: x.lignes, objet: x.nom })} className="min-h-11 font-semibold underline underline-offset-4">{T("Utiliser")}</button>
                  <button type="button" onClick={() => confirm(T("Supprimer le modèle « {a} » ?", { a: x.nom })) && p.faire("supprimer_modele", { p_id: x.id }, T("Supprimé."))} className="min-h-11 text-sm underline underline-offset-4">{T("Supprimer")}</button>
                </span>
              </li>
            ))}
          </ul>
        </Bloc>
      )}
      {!cache(t, "prix") && <Comptabilite t={t} />}
      <Bloc titre={T("Pour le comptable et la loi")} range>
        {toutes.some((v) => v.statut !== "brouillon" && v.type !== "devis") && <Bouton style="clair" onClick={exporter}>{T("Télécharger les factures pour Excel (CSV)")}</Bouton>}
        {toutes.some((v) => v.statut !== "brouillon" && v.type !== "devis") && (
          <>
            <Bouton style="clair" onClick={async () => {
              // Paquet 51 : les ventes et les achats de l'année (carburant, frais), dans le même fichier.
              let achats: Achat[] = [];
              try {
                const d = await base<{ carburant: { id: string; le: string; montant: number; taux: number | null; recup: number; numero: string | null; carburant: string; station: string }[]; frais: { id: string; le: string; montant: number; tva: number | null; type: string; detail: string; numero: string | null }[] }>("compta", { p_structure: t.structure.id, p_du: `${an}-01-01`, p_au: `${an}-12-31` });
                achats = [
                  ...d.carburant.map((c) => { const taux = c.taux ?? 20; const tva = Math.round(((c.montant * taux) / (100 + taux)) * c.recup) / 100; return { id: c.id, le: c.le, montant: c.montant, tva, type: "carburant", libelle: [T("Carburant"), c.carburant, c.station].filter(Boolean).join(" "), numero: c.numero }; }),
                  ...d.frais.map((f) => ({ id: f.id, le: f.le, montant: f.montant, tva: f.tva ?? 0, type: f.type, libelle: [f.type, f.detail].filter(Boolean).join(" "), numero: f.numero })),
                ];
              } catch { /* sans droit ou sans réseau : les ventes seules */ }
              telecharger(nomFec(t.facturation?.siren ?? "", an), versFec(toutes, an, achats));
            }}>{T("Journal des ventes et des achats au format FEC")}</Bouton>
            <p className="text-sm text-gris">{T("Pour votre comptable : les écritures de vos ventes et de vos dépenses (carburant, péage, repas, matériel…) de l'année, prêtes à importer. Il y ajoute votre banque.")}</p>
          </>
        )}
        {complet && p.droit("equipe") && !infos && <Bouton style="clair" onClick={() => setInfos(true)}>{T("Modifier mes informations de facturation")}</Bouton>}
        <ul className="list-disc space-y-1 ps-5 text-sm">
          <li>{T("Gardez vos factures 10 ans : téléchargez-les chaque année.")}</li>
          <li>{T("À partir du 1er septembre 2027, une petite entreprise devra envoyer ses factures aux professionnels par une plateforme agréée. Une facture PDF ne suffira plus pour eux.")}</li>
          <li>{T("L'application n'enregistre pas les paiements : elle n'est pas un logiciel de caisse. Notez vos encaissements comme d'habitude.")}</li>
          <li>{T("Faites vérifier vos mentions et vos taux de TVA par votre comptable.")}</li>
        </ul>
      </Bloc>
    </div>
  );
}
