"use client";
// Paquet 23 : stock, logistique et entrepôts.
// Plusieurs lieux (entrepôt, agence, véhicule), fiches articles avec emplacement, inventaire, transferts,
// seuils, vérification avant chantier, préparation de commande, commandes groupées par fournisseur et expédition.
import { useEffect, useMemo, useRef, useState } from "react";
import { Bloc, Bouton, Choix, Formulaire, Plus, SousOnglets, Texte } from "@/components/pro/ui";
import { CodeQR } from "@/components/pro/CodeQR";
import { locale, t as T } from "@/lib/langue";
import { partager } from "@/lib/partage";
import { telecharger, versTableur } from "@/lib/export-pro";
import { argent } from "@/lib/monnaie-pro";
import { base, niveauStock, totalArticle, type Article, type LieuStock, type Logistique as Log, type Preparation, type PropsPro, type Tableau } from "@/lib/pro";

const nombre = (s: string) => (s.trim() ? Number(s.replace(/\s/g, "").replace(",", ".")) : null);
const q = (n: number | null | undefined) => (n === null || n === undefined ? "" : Number(n).toLocaleString(locale(), { maximumFractionDigits: 2 }));
const jourHeure = (iso: string) => new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const vide: Log = { lieux: [], articles: [], mouvements: [], commandes: [], preparations: [] };
export const logistique = (t: Tableau): Log => t.logistique ?? vide;
const enStock = (a: Article, lieu: string) => Number(a.stocks.find((s) => s.lieu === lieu)?.q ?? 0);
const emplacement = (a: Article, lieu: string) => a.stocks.find((s) => s.lieu === lieu)?.ou ?? "";
const avecUnite = (a: Article, n: number) => `${q(n)}${a.unite ? ` ${a.unite}` : ""}`;
/** Le responsable tient les fiches, les lieux et les commandes ; toute l'équipe peut prendre, ranger, transférer et compter. */
const estChef = (droit: PropsPro["droit"]) => droit("trajets") || droit("equipe") || droit("entretien") || droit("comptabilite");
const NOMS_LIEU: Record<LieuStock["type"], string> = { entrepot: "Entrepôt", agence: "Agence ou secteur", vehicule: "Véhicule" };

type Vue = "articles" | "inventaire" | "commandes" | "preparations" | "historique" | "lieux";

export default function Logistique(p: PropsPro) {
  const { t, droit } = p;
  const L = logistique(t);
  const chef = estChef(droit);
  const [vue, setVue] = useState<Vue>("articles");
  const alertes = L.articles.filter((a) => niveauStock(a)).length;
  const aPreparer = L.preparations.filter((x) => x.statut === "en_preparation").length;
  return (
    <Bloc titre={T("Stock et entrepôts")} range nombre={alertes || undefined}>
      {L.lieux.length === 0 ? (
        chef ? <Demarrer {...p} /> : <p className="text-gris">{T("Le stock n'est pas encore en place. Votre responsable crée les lieux de stock.")}</p>
      ) : (
        <>
          <SousOnglets nom={T("Afficher")} valeur={vue} changer={setVue} choix={[
            ["articles", T("Articles")],
            ["inventaire", T("Inventaire")],
            ["preparations", aPreparer ? `${T("Préparations")} (${aPreparer})` : T("Préparations")],
            ...(chef ? ([["commandes", alertes ? `${T("Commandes")} (${alertes})` : T("Commandes")], ["lieux", T("Lieux")]] as [Vue, string][]) : []),
            ["historique", T("Historique")],
          ]} />
          {vue === "articles" && <Articles {...p} chef={chef} />}
          {vue === "inventaire" && <Inventaire {...p} />}
          {vue === "preparations" && <Preparations {...p} chef={chef} />}
          {vue === "commandes" && chef && <Commandes {...p} />}
          {vue === "lieux" && chef && <Lieux {...p} />}
          {vue === "historique" && <Historique {...p} />}
        </>
      )}
    </Bloc>
  );
}

/** Premier lancement : un dépôt, et si l'on veut le stock de chaque véhicule. */
function Demarrer({ t, faire }: PropsPro) {
  const [nom, setNom] = useState(T("Dépôt principal"));
  const [vehicules, setVehicules] = useState(true);
  return (
    <Formulaire bouton={T("Créer le stock")} envoyer={async () => {
      if (!(await faire("lieu_stock", { p_structure: t.structure.id, p_id: null, p_nom: nom, p_type: "entrepot", p_vehicule: null, p_actif: true }))) return;
      if (vehicules) for (const v of t.vehicules) await faire("lieu_stock", { p_structure: t.structure.id, p_id: null, p_nom: v.nom ? `${v.nom} (${v.plaque})` : v.plaque, p_type: "vehicule", p_vehicule: v.id, p_actif: true });
    }}>
      <p>{T("Créez votre premier lieu de stock. Vous pourrez ensuite ajouter des agences, des secteurs (Paris, Lyon…) et le stock de chaque véhicule.")}</p>
      <Texte nom={T("Nom du lieu")} valeur={nom} changer={setNom} />
      {t.vehicules.length > 0 && (
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={vehicules} onChange={(e) => setVehicules(e.currentTarget.checked)} className="size-6" />
          <span>{T("Ajouter aussi le stock de chaque véhicule ({a})", { a: t.vehicules.length })}</span>
        </label>
      )}
    </Formulaire>
  );
}

// ---------- Articles ----------

function Articles(p: PropsPro & { chef: boolean }) {
  const { t, chef } = p;
  const L = logistique(t);
  const [cherche, setCherche] = useState("");
  const [lieu, setLieu] = useState("");
  const [nouveau, setNouveau] = useState(false);
  const [ouvert, setOuvert] = useState("");
  const m = cherche.trim().toLowerCase();
  const liste = L.articles.filter((a) => (!m || [a.nom, a.reference, a.code, a.ref_fournisseur].some((x) => x.toLowerCase().includes(m)) || a.id === m) && (!lieu || a.stocks.some((s) => s.lieu === lieu && Number(s.q) > 0)));
  // Un code scanné qui correspond à un seul article l'ouvre directement.
  const scanne = (code: string) => {
    const c = code.trim();
    const a = L.articles.find((x) => (x.code && x.code === c) || `FX:${x.id}` === c);
    setCherche(a ? a.nom : c);
    if (a) setOuvert(a.id);
  };
  return (
    <div className="space-y-3">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><Texte nom={T("Chercher (nom, référence, code)")} type="search" valeur={cherche} changer={setCherche} /></div>
        <Scanner trouve={scanne} />
      </div>
      <Choix nom={T("Lieu")} valeur={lieu} changer={setLieu} vide={T("Tous les lieux")} options={L.lieux.map((l) => [l.id, l.nom])} />
      {liste.length === 0 ? <p className="text-gris">{L.articles.length ? T("Aucun article ne correspond.") : T("Aucun article. Ajoutez ce que vous gardez en stock.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {liste.slice(0, 300).map((a) => (
            <UnArticle key={a.id} a={a} {...p} ouvert={ouvert === a.id} basculer={() => setOuvert(ouvert === a.id ? "" : a.id)} lieu={lieu} />
          ))}
        </ul>
      )}
      {chef && (nouveau ? <FicheArticle {...p} fermer={() => setNouveau(false)} /> : <Bouton onClick={() => setNouveau(true)}>{T("Nouvel article")}</Bouton>)}
    </div>
  );
}

function Etiquette({ a }: { a: Article }) {
  const n = niveauStock(a);
  if (!n) return null;
  return <span className={`ms-2 inline-block rounded-full px-2 text-sm text-white ${n === "rupture" ? "bg-perte" : "bg-asphalte"}`}>{n === "rupture" ? T("Rupture de stock") : T("À commander")}</span>;
}

function UnArticle(p: PropsPro & { a: Article; chef: boolean; ouvert: boolean; basculer: () => void; lieu: string }) {
  const { t, a, chef, ouvert, basculer, lieu } = p;
  const L = logistique(t);
  const [action, setAction] = useState<"" | "bouger" | "transfert" | "fiche" | "etiquette">("");
  const total = lieu ? enStock(a, lieu) : totalArticle(a);
  const four = t.fournisseurs.find((f) => f.id === a.fournisseur);
  return (
    <li className="px-3 py-2">
      <button type="button" aria-expanded={ouvert} onClick={basculer} className="flex min-h-12 w-full items-center justify-between gap-3 text-start">
        <span className="min-w-0">
          <span className="font-semibold wrap-anywhere">{a.nom}</span><Etiquette a={a} />
          {(a.reference || (lieu && emplacement(a, lieu))) && <span className="block text-sm text-gris">{[a.reference && T("Réf. {a}", { a: a.reference }), lieu && emplacement(a, lieu)].filter(Boolean).join(" · ")}</span>}
        </span>
        <span className="shrink-0 font-extrabold">{avecUnite(a, total)}</span>
      </button>
      {ouvert && (
        <div className="space-y-2 pb-2">
          <ul className="space-y-1 rounded-lg bg-brume p-2 text-sm">
            {L.lieux.map((l) => {
              const n = enStock(a, l.id);
              const ou = emplacement(a, l.id);
              if (!n && !ou) return null;
              return <li key={l.id} className="flex justify-between gap-3"><span className="min-w-0 wrap-anywhere">{l.nom}{ou ? ` · ${ou}` : ""}</span><span className="shrink-0 font-semibold">{avecUnite(a, n)}</span></li>;
            })}
            {!a.stocks.some((s) => Number(s.q) > 0) && <li>{T("Aucune quantité en stock.")}</li>}
          </ul>
          {(four || a.achat !== null || a.delai !== null || a.seuil_commande !== null) && (
            <p className="text-sm text-gris">{[
              four && T("Fournisseur : {a}", { a: four.nom }) + (a.ref_fournisseur ? ` (${a.ref_fournisseur})` : ""),
              a.achat !== null && T("Prix d'achat : {a}", { a: argent(Number(a.achat)) }),
              a.delai !== null && T("Délai : {a} jours", { a: a.delai }),
              a.seuil_commande !== null && T("À commander sous {a}", { a: q(a.seuil_commande) }),
              a.seuil_rupture !== null && T("Rupture sous {a}", { a: q(a.seuil_rupture) }),
            ].filter(Boolean).join(" · ")}</p>
          )}
          {action === "" && (
            <div className="flex flex-wrap gap-2">
              <Bouton onClick={() => setAction("bouger")}>{T("Prendre ou ranger")}</Bouton>
              {L.lieux.length > 1 && <Bouton style="clair" onClick={() => setAction("transfert")}>{T("Transférer")}</Bouton>}
              <Plus>
                <div className="flex flex-wrap gap-2">
                  {chef && <Bouton style="clair" onClick={() => setAction("fiche")}>{T("Modifier la fiche")}</Bouton>}
                  <Bouton style="clair" onClick={() => setAction("etiquette")}>{T("Étiquette QR")}</Bouton>
                  {chef && <button type="button" onClick={() => confirm(T("Retirer « {a} » de la liste ?", { a: a.nom })) && p.faire("supprimer_stock", { p_type: "article", p_id: a.id }, T("Article retiré."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer de la liste")}</button>}
                </div>
              </Plus>
            </div>
          )}
          {action === "bouger" && <Bouger {...p} fermer={() => setAction("")} />}
          {action === "transfert" && <Transfert {...p} fermer={() => setAction("")} />}
          {action === "fiche" && <FicheArticle {...p} fermer={() => setAction("")} />}
          {action === "etiquette" && (
            <div className="space-y-2">
              <CodeQR texte={a.code || `FX:${a.id}`} legende={`${a.nom}${a.reference ? ` · ${a.reference}` : ""}`} />
              <p className="text-center text-sm">{T("Imprimez ou faites une capture, puis collez l'étiquette sur le bac ou l'article. Scanner ce code ouvre la fiche.")}</p>
              <Bouton style="clair" onClick={() => setAction("")}>{T("Fermer")}</Bouton>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Bouger({ t, faire, a, fermer }: PropsPro & { a: Article; fermer: () => void }) {
  const L = logistique(t);
  const mien = L.lieux.find((l) => l.type === "vehicule" && t.vehicules.some((v) => v.id === l.vehicule && v.trajet?.membre === t.moi.id));
  const [lieu, setLieu] = useState(mien?.id ?? L.lieux[0]?.id ?? "");
  const [sens, setSens] = useState<"sortie" | "entree">("sortie");
  const [n, setN] = useState("1");
  const [chantier, setChantier] = useState("");
  const [note, setNote] = useState("");
  return (
    <Formulaire bouton={sens === "sortie" ? T("Prendre") : T("Ranger")} annuler={fermer} envoyer={async () => {
      const x = nombre(n);
      if (x === null || !(x > 0)) return T("Indiquez une quantité.");
      if (await faire("stock_bouger", { p_article: a.id, p_lieu: lieu, p_quantite: x, p_sortie: sens === "sortie", p_projet: chantier || null, p_note: note }, sens === "sortie" ? T("Sortie notée.") : T("Entrée notée."))) fermer();
    }}>
      <SousOnglets nom={T("Sens")} valeur={sens} changer={setSens} choix={[["sortie", T("Je prends")], ["entree", T("Je range")]]} />
      <Choix nom={T("Lieu")} valeur={lieu} changer={setLieu} options={L.lieux.map((l) => [l.id, `${l.nom} (${avecUnite(a, enStock(a, l.id))})`])} />
      <Texte nom={a.unite ? T("Quantité ({a})", { a: a.unite }) : T("Quantité")} inputMode="decimal" valeur={n} changer={setN} />
      {sens === "sortie" && t.projets.some((x) => x.actif) && <Choix nom={T("Pour quel chantier ?")} valeur={chantier} changer={setChantier} vide={T("Pas de chantier précis")} options={t.projets.filter((x) => x.actif).map((x) => [x.id, x.nom])} />}
      <Texte nom={T("Note (facultatif)")} valeur={note} changer={setNote} maxLength={200} />
    </Formulaire>
  );
}

function Transfert({ t, faire, a, fermer }: PropsPro & { a: Article; fermer: () => void }) {
  const L = logistique(t);
  const plein = L.lieux.filter((l) => enStock(a, l.id) > 0);
  const [de, setDe] = useState(plein[0]?.id ?? L.lieux[0]?.id ?? "");
  const [vers, setVers] = useState(L.lieux.find((l) => l.id !== de)?.id ?? "");
  const [n, setN] = useState("1");
  return (
    <Formulaire bouton={T("Transférer")} annuler={fermer} envoyer={async () => {
      const x = nombre(n);
      if (x === null || !(x > 0)) return T("Indiquez une quantité.");
      if (de === vers) return T("Choisissez deux lieux différents.");
      if (await faire("stock_transfert", { p_article: a.id, p_de: de, p_vers: vers, p_quantite: x }, T("Transfert fait."))) fermer();
    }}>
      <Choix nom={T("Depuis")} valeur={de} changer={setDe} options={L.lieux.map((l) => [l.id, `${l.nom} (${avecUnite(a, enStock(a, l.id))})`])} />
      <Choix nom={T("Vers")} valeur={vers} changer={setVers} options={L.lieux.filter((l) => l.id !== de).map((l) => [l.id, l.nom])} />
      <Texte nom={a.unite ? T("Quantité ({a})", { a: a.unite }) : T("Quantité")} inputMode="decimal" valeur={n} changer={setN} />
    </Formulaire>
  );
}

function FicheArticle({ t, faire, a, fermer }: PropsPro & { a?: Article; fermer: () => void }) {
  const L = logistique(t);
  const [nom, setNom] = useState(a?.nom ?? "");
  const [ref, setRef] = useState(a?.reference ?? "");
  const [code, setCode] = useState(a?.code ?? "");
  const [unite, setUnite] = useState(a?.unite ?? "");
  const [achat, setAchat] = useState(a?.achat != null ? String(a.achat).replace(".", ",") : "");
  const [four, setFour] = useState(a?.fournisseur ?? "");
  const [nouveauFour, setNouveauFour] = useState("");
  const [refFour, setRefFour] = useState(a?.ref_fournisseur ?? "");
  const [delai, setDelai] = useState(a?.delai != null ? String(a.delai) : "");
  const [seuilC, setSeuilC] = useState(a?.seuil_commande != null ? q(a.seuil_commande) : "");
  const [seuilR, setSeuilR] = useState(a?.seuil_rupture != null ? q(a.seuil_rupture) : "");
  const [lieu, setLieu] = useState(L.lieux.find((l) => l.type !== "vehicule")?.id ?? L.lieux[0]?.id ?? "");
  const [depart, setDepart] = useState("");
  const [ou, setOu] = useState(a ? emplacement(a, lieu) : "");
  useEffect(() => { if (a) setOu(emplacement(a, lieu)); }, [a, lieu]);
  return (
    <Formulaire bouton={a ? T("Enregistrer") : T("Ajouter l'article")} annuler={fermer} envoyer={async () => {
      if (!nom.trim()) return T("Donnez un nom à l'article.");
      const nb = (s: string) => { const x = nombre(s); return x === null || !Number.isFinite(x) ? null : x; };
      let fournisseur = four || null;
      if (four === "__nouveau__") {
        if (nouveauFour.trim().length < 2) return T("Écrivez le nom du fournisseur.");
        if (!(await faire("fournisseur", { p_structure: t.structure.id, p_id: null, p_type: "autre", p_nom: nouveauFour.trim(), p_telephone: "", p_email: "" }))) return;
        fournisseur = null; // il sera choisi à la prochaine ouverture de la fiche
      }
      const args = {
        p_structure: t.structure.id, p_id: a?.id ?? null, p_nom: nom, p_reference: ref, p_code: code, p_unite: unite, p_achat: nb(achat),
        p_fournisseur: fournisseur, p_ref_fournisseur: refFour, p_delai: nb(delai), p_seuil_commande: nb(seuilC), p_seuil_rupture: nb(seuilR), p_actif: true,
      };
      let art = a?.id;
      if (a) {
        if (!(await faire("article", args, T("Fiche enregistrée.")))) return;
      } else {
        try { art = await base<string>("article", args); } catch (e) { return e instanceof Error ? T(e.message) : T("L'action n'a pas abouti. Vérifiez les champs, puis réessayez."); }
      }
      if (!art) return;
      // L'emplacement range aussi l'article dans ce lieu (même à zéro), pour l'inventaire.
      if (lieu && !(await faire("stock_emplacement", { p_article: art, p_lieu: lieu, p_emplacement: ou }, a ? undefined : T("Article ajouté.")))) return;
      const d = nb(depart);
      if (lieu && d && d > 0) await faire("stock_bouger", { p_article: art, p_lieu: lieu, p_quantite: d, p_sortie: false, p_projet: null, p_note: T("Stock de départ") }, T("Article ajouté."));
      fermer();
    }}>
      <Texte nom={T("Nom de l'article")} valeur={nom} changer={setNom} maxLength={160} />
      <div className="grid grid-cols-2 gap-2">
        <Texte nom={T("Référence")} valeur={ref} changer={setRef} maxLength={60} />
        <Texte nom={T("Unité (m, pièce, rouleau…)")} valeur={unite} changer={setUnite} maxLength={20} />
      </div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1"><Texte nom={T("Code-barres ou QR (facultatif)")} valeur={code} changer={setCode} maxLength={80} /></div>
        <Scanner trouve={setCode} />
      </div>
      <Choix nom={T("Lieu")} valeur={lieu} changer={setLieu} options={L.lieux.map((l) => [l.id, l.nom])} />
      <Texte nom={T("Emplacement exact (Allée B, Rayon 3, Bac 12)")} valeur={ou} changer={setOu} maxLength={80} />
      {!a && <Texte nom={T("Quantité déjà en stock à ce lieu")} inputMode="decimal" valeur={depart} changer={setDepart} placeholder="0" />}
      <div className="grid grid-cols-2 gap-2">
        <Texte nom={T("Seuil « À commander »")} inputMode="decimal" valeur={seuilC} changer={setSeuilC} placeholder={T("Facultatif")} />
        <Texte nom={T("Seuil « Rupture »")} inputMode="decimal" valeur={seuilR} changer={setSeuilR} placeholder={T("Facultatif")} />
      </div>
      <Choix nom={T("Fournisseur attitré")} valeur={four} changer={setFour} vide={T("Aucun")} options={[...t.fournisseurs.map((f) => [f.id, f.nom] as [string, string]), ["__nouveau__", T("Nouveau fournisseur…")]]} />
      {four === "__nouveau__" && <Texte nom={T("Nom du fournisseur")} valeur={nouveauFour} changer={setNouveauFour} maxLength={120} />}
      <div className="grid grid-cols-2 gap-2">
        <Texte nom={T("Réf. chez le fournisseur")} valeur={refFour} changer={setRefFour} maxLength={60} />
        <Texte nom={T("Délai de livraison (jours)")} inputMode="numeric" valeur={delai} changer={setDelai} />
      </div>
      <Texte nom={T("Prix d'achat HT")} inputMode="decimal" valeur={achat} changer={setAchat} placeholder={T("Facultatif")} />
    </Formulaire>
  );
}

/** Scanner un code-barres ou un QR avec l'appareil photo, quand le téléphone le permet (rien n'est envoyé). */
export function Scanner({ trouve }: { trouve: (code: string) => void }) {
  const [ok, setOk] = useState(false);
  const [actif, setActif] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => setOk(typeof window !== "undefined" && "BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia), []);
  useEffect(() => {
    if (!actif) return;
    let fini = false;
    let flux: MediaStream | null = null;
    (async () => {
      try {
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (!video.current || fini) return;
        video.current.srcObject = flux;
        await video.current.play();
        const D = (window as unknown as { BarcodeDetector: new () => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
        const d = new D();
        while (!fini) {
          const r = await d.detect(video.current).catch(() => []);
          if (r[0]?.rawValue) { trouve(r[0].rawValue); setActif(false); return; }
          await new Promise((x) => setTimeout(x, 250));
        }
      } catch { setActif(false); }
    })();
    return () => { fini = true; flux?.getTracks().forEach((x) => x.stop()); };
  }, [actif, trouve]);
  if (!ok) return null;
  return (
    <>
      <Bouton style="clair" onClick={() => setActif(!actif)}>{actif ? T("Arrêter") : T("Scanner")}</Bouton>
      {actif && (
        <div role="dialog" aria-label={T("Scanner un code")} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/90 p-4">
          <video ref={video} playsInline muted className="max-h-[70vh] w-full max-w-md rounded-lg" />
          <p className="text-white">{T("Visez le code-barres ou le QR.")}</p>
          <Bouton style="clair" onClick={() => setActif(false)}>{T("Fermer")}</Bouton>
        </div>
      )}
    </>
  );
}

// ---------- Inventaire ----------

function Inventaire({ t, faire }: PropsPro) {
  const L = logistique(t);
  const mien = L.lieux.find((l) => l.type === "vehicule" && t.vehicules.some((v) => v.id === l.vehicule && v.trajet?.membre === t.moi.id));
  const [lieu, setLieu] = useState(mien?.id ?? L.lieux[0]?.id ?? "");
  const [comptes, setComptes] = useState<Record<string, string>>({});
  const [tous, setTous] = useState(false);
  useEffect(() => setComptes({}), [lieu]);
  const liste = L.articles.filter((a) => tous || a.stocks.some((s) => s.lieu === lieu)).sort((x, y) => emplacement(x, lieu).localeCompare(emplacement(y, lieu), locale()) || x.nom.localeCompare(y.nom, locale()));
  const changes = liste.filter((a) => comptes[a.id] !== undefined && nombre(comptes[a.id]) !== enStock(a, lieu));
  return (
    <div className="space-y-3">
      <Choix nom={T("Lieu à compter")} valeur={lieu} changer={setLieu} options={L.lieux.map((l) => [l.id, l.nom])} />
      <p className="text-sm">{T("Comptez ce qu'il y a vraiment, rangé par emplacement. Seules les lignes changées sont enregistrées, avec l'écart.")}</p>
      {liste.length === 0 ? <p className="text-gris">{T("Aucun article dans ce lieu.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {liste.map((a) => {
            const v = comptes[a.id] ?? q(enStock(a, lieu));
            const ecart = comptes[a.id] !== undefined ? (nombre(comptes[a.id]) ?? 0) - enStock(a, lieu) : 0;
            return (
              <li key={a.id} className="flex items-end gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold wrap-anywhere">{a.nom}</p>
                  <p className="text-sm text-gris">{[emplacement(a, lieu), T("Prévu : {a}", { a: avecUnite(a, enStock(a, lieu)) })].filter(Boolean).join(" · ")}{ecart !== 0 && <span className="ms-1 font-semibold text-perte">({ecart > 0 ? "+" : ""}{q(ecart)})</span>}</p>
                </div>
                <label className="w-24 shrink-0">
                  <span className="sr-only">{T("Compté : {a}", { a: a.nom })}</span>
                  <input inputMode="decimal" value={v} onChange={(e) => setComptes({ ...comptes, [a.id]: e.currentTarget.value })} aria-label={T("Compté : {a}", { a: a.nom })} className="min-h-12 w-full rounded-lg border border-gris/60 px-2 text-end text-lg" />
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={tous} onChange={(e) => setTous(e.currentTarget.checked)} className="size-6" />
        <span>{T("Montrer aussi les articles jamais rangés ici")}</span>
      </label>
      <Bouton onClick={async () => {
        const lignes = changes.map((a) => ({ article: a.id, quantite: nombre(comptes[a.id]) ?? 0 }));
        if (lignes.some((x) => !Number.isFinite(x.quantite) || x.quantite < 0)) return;
        if (!lignes.length) return void (await faire("stock_inventaire", { p_lieu: lieu, p_comptes: [] }, T("Rien n'a changé : le stock est juste.")));
        if (await faire("stock_inventaire", { p_lieu: lieu, p_comptes: lignes }, T("Inventaire enregistré : {a} écart(s).", { a: lignes.length }))) setComptes({});
      }}>{T("Valider l'inventaire")}</Bouton>
    </div>
  );
}

// ---------- Commandes groupées ----------

function texteCommande(t: Tableau, fournisseur: string | null, lignes: { article: string; quantite: number }[]) {
  const L = logistique(t);
  const f = t.fournisseurs.find((x) => x.id === fournisseur);
  return [
    f ? T("Bonjour {a},", { a: f.nom }) : T("Bonjour,"),
    T("Voici notre commande :"),
    ...lignes.map((l) => {
      const a = L.articles.find((x) => x.id === l.article);
      return a ? `- ${avecUnite(a, l.quantite)} · ${a.nom}${a.ref_fournisseur ? ` (${T("réf. {a}", { a: a.ref_fournisseur })})` : a.reference ? ` (${T("réf. {a}", { a: a.reference })})` : ""}` : "";
    }).filter(Boolean),
    T("Merci de nous confirmer le délai de livraison."),
    t.facturation?.raison || t.structure.nom,
  ].join("\n");
}

function Commandes(p: PropsPro) {
  const { t } = p;
  const L = logistique(t);
  const aCommander = L.articles.filter((a) => niveauStock(a));
  const groupes = useMemo(() => {
    const g = new Map<string, Article[]>();
    for (const a of aCommander) g.set(a.fournisseur ?? "", [...(g.get(a.fournisseur ?? "") ?? []), a]);
    return [...g];
  }, [aCommander]);
  const enCours = L.commandes.filter((c) => c.statut === "a_envoyer" || c.statut === "envoyee");
  const finies = L.commandes.filter((c) => c.statut === "recue" || c.statut === "annulee");
  return (
    <div className="space-y-4">
      <section className="space-y-2" aria-label={T("À commander")}>
        <h3 className="text-lg font-extrabold">{T("À commander")}</h3>
        {groupes.length === 0 ? <p className="text-gris">{T("Rien sous le seuil. Indiquez un seuil « À commander » sur les fiches articles.")}</p> :
          groupes.map(([f, l]) => <Groupe key={f || "aucun"} {...p} fournisseur={f || null} articles={l} />)}
      </section>
      {enCours.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-lg font-extrabold">{T("Commandes en cours")}</h3>
          {enCours.map((c) => <UneCommande key={c.id} {...p} c={c} />)}
        </section>
      )}
      {finies.length > 0 && (
        <Bloc titre={T("Commandes terminées")} range nombre={finies.length}>
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {finies.map((c) => (
              <li key={c.id} className="px-3 py-2 text-sm">
                <span className="font-semibold">{t.fournisseurs.find((f) => f.id === c.fournisseur)?.nom ?? T("Sans fournisseur")}</span> · {c.statut === "recue" ? T("Reçue le {a}", { a: jourHeure(c.maj_le) }) : T("Annulée")} · {T("{a} article(s)", { a: c.lignes.length })}
              </li>
            ))}
          </ul>
        </Bloc>
      )}
      <p className="text-sm text-gris">{T("Les commandes ne partent jamais toutes seules : vous envoyez le message préparé par SMS, WhatsApp ou e-mail.")}</p>
    </div>
  );
}

function Groupe({ t, faire, fournisseur, articles }: PropsPro & { fournisseur: string | null; articles: Article[] }) {
  // Quantité proposée : remonter au double du seuil de commande.
  const propose = (a: Article) => Math.max(1, Math.ceil(Number(a.seuil_commande ?? a.seuil_rupture ?? 0) * 2 - totalArticle(a)));
  const [qtes, setQtes] = useState<Record<string, string>>(() => Object.fromEntries(articles.map((a) => [a.id, String(propose(a))])));
  const f = t.fournisseurs.find((x) => x.id === fournisseur);
  return (
    <div className="space-y-2 rounded-lg border border-trait bg-white p-3">
      <p className="font-extrabold">{f?.nom ?? T("Sans fournisseur attitré")}</p>
      <ul className="space-y-2">
        {articles.map((a) => (
          <li key={a.id} className="flex items-end gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold wrap-anywhere">{a.nom}<Etiquette a={a} /></p>
              <p className="text-sm text-gris">{T("En stock : {a}", { a: avecUnite(a, totalArticle(a)) })}{a.delai !== null ? ` · ${T("Délai : {a} jours", { a: a.delai })}` : ""}</p>
            </div>
            <label className="w-24 shrink-0">
              <span className="sr-only">{T("À commander : {a}", { a: a.nom })}</span>
              <input inputMode="decimal" value={qtes[a.id] ?? ""} onChange={(e) => setQtes({ ...qtes, [a.id]: e.currentTarget.value })} aria-label={T("À commander : {a}", { a: a.nom })} className="min-h-12 w-full rounded-lg border border-gris/60 px-2 text-end text-lg" />
            </label>
          </li>
        ))}
      </ul>
      <Bouton onClick={async () => {
        const lignes = articles.map((a) => ({ article: a.id, quantite: nombre(qtes[a.id] ?? "") ?? 0 })).filter((x) => x.quantite > 0);
        if (!lignes.length) return;
        if (await faire("commande", { p_structure: t.structure.id, p_fournisseur: fournisseur, p_lignes: lignes }, T("Commande préparée. Envoyez-la au fournisseur."))) await partager(texteCommande(t, fournisseur, lignes));
      }}>{T("Préparer la commande")}</Bouton>
    </div>
  );
}

function UneCommande({ t, faire, c }: PropsPro & { c: Log["commandes"][number] }) {
  const L = logistique(t);
  const [recevoir, setRecevoir] = useState(false);
  const [suivi, setSuivi] = useState(c.suivi);
  const f = t.fournisseurs.find((x) => x.id === c.fournisseur);
  return (
    <div className="space-y-2 rounded-lg border border-trait bg-white p-3">
      <p className="font-extrabold">{f?.nom ?? T("Sans fournisseur")} · <span className="font-semibold">{c.statut === "a_envoyer" ? T("À envoyer") : T("Envoyée")}</span></p>
      <ul className="text-sm">
        {c.lignes.map((l) => { const a = L.articles.find((x) => x.id === l.article); return <li key={l.article}>{a ? `${avecUnite(a, l.quantite)} · ${a.nom}` : T("Article retiré")}</li>; })}
      </ul>
      {c.suivi && <p className="text-sm">{T("Suivi : {a}", { a: c.suivi })}</p>}
      {recevoir ? <Reception t={t} faire={faire} c={c} fermer={() => setRecevoir(false)} /> : (
        <div className="flex flex-wrap gap-2">
          {c.statut === "a_envoyer" ? (
            <Bouton onClick={async () => { await partager(texteCommande(t, c.fournisseur, c.lignes)); await faire("commande_etat", { p_id: c.id, p_statut: "envoyee", p_suivi: null }, T("Commande notée comme envoyée.")); }}>{T("Envoyer au fournisseur")}</Bouton>
          ) : <Bouton onClick={() => setRecevoir(true)}>{T("Livraison reçue")}</Bouton>}
          <Plus>
            <div className="space-y-2">
              {c.statut === "envoyee" && <Bouton style="clair" onClick={() => partager(texteCommande(t, c.fournisseur, c.lignes))}>{T("Renvoyer le message")}</Bouton>}
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1"><Texte nom={T("N° de suivi ou de bon de livraison")} valeur={suivi} changer={setSuivi} maxLength={120} /></div>
                <Bouton style="clair" onClick={() => faire("commande_etat", { p_id: c.id, p_statut: c.statut, p_suivi: suivi }, T("Enregistré."))}>{T("Enregistrer")}</Bouton>
              </div>
              <button type="button" onClick={() => confirm(T("Annuler cette commande ?")) && faire("commande_etat", { p_id: c.id, p_statut: "annulee", p_suivi: null }, T("Commande annulée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Annuler la commande")}</button>
            </div>
          </Plus>
        </div>
      )}
    </div>
  );
}

/** Répartir la livraison : chaque article va dans un lieu, ou directement sur un chantier (on peut couper en plusieurs). */
function Reception({ t, faire, c, fermer }: Pick<PropsPro, "t" | "faire"> & { c: Log["commandes"][number]; fermer: () => void }) {
  const L = logistique(t);
  const principal = L.lieux.find((l) => l.type === "entrepot")?.id ?? L.lieux[0]?.id ?? "";
  const [rangs, setRangs] = useState(() => c.lignes.map((l) => ({ article: l.article, quantite: q(l.quantite), dest: principal })));
  const options: [string, string][] = [
    ...L.lieux.map((l) => [l.id, l.nom] as [string, string]),
    ...t.projets.filter((x) => x.actif).map((x) => [`chantier:${x.id}`, T("Chantier : {a}", { a: x.nom })] as [string, string]),
  ];
  const maj = (i: number, k: "quantite" | "dest", v: string) => setRangs(rangs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <Formulaire bouton={T("Valider la réception")} annuler={fermer} envoyer={async () => {
      const rep = rangs.map((r) => {
        const chantier = r.dest.startsWith("chantier:") ? r.dest.slice(9) : null;
        return { article: r.article, quantite: nombre(r.quantite) ?? 0, lieu: chantier ? principal : r.dest, projet: chantier };
      }).filter((r) => r.quantite > 0);
      if (await faire("commande_recevoir", { p_id: c.id, p_repartition: rep }, T("Livraison rangée dans le stock."))) fermer();
    }}>
      {rangs.map((r, i) => {
        const a = L.articles.find((x) => x.id === r.article);
        return (
          <div key={i} className="space-y-1 rounded-lg bg-brume p-2">
            <p className="font-semibold">{a?.nom ?? T("Article retiré")}</p>
            <div className="grid grid-cols-[6rem_1fr] items-end gap-2">
              <Texte nom={T("Quantité")} inputMode="decimal" valeur={r.quantite} changer={(v) => maj(i, "quantite", v)} />
              <Choix nom={T("Où va-t-il ?")} valeur={r.dest} changer={(v) => maj(i, "dest", v)} options={options} />
            </div>
            <button type="button" onClick={() => setRangs([...rangs.slice(0, i + 1), { article: r.article, quantite: "", dest: principal }, ...rangs.slice(i + 1)])} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Répartir vers un autre endroit")}</button>
          </div>
        );
      })}
    </Formulaire>
  );
}

// ---------- Préparations et expédition ----------

const ETATS_PREP: Record<Preparation["statut"], string> = { en_preparation: "En préparation", prete: "Colis prêt", expediee: "Expédié", livree: "Livré" };

function Preparations(p: PropsPro & { chef: boolean }) {
  const { t, chef } = p;
  const L = logistique(t);
  const [nouvelle, setNouvelle] = useState(false);
  const enCours = L.preparations.filter((x) => x.statut !== "livree");
  const finies = L.preparations.filter((x) => x.statut === "livree");
  return (
    <div className="space-y-3">
      {enCours.length === 0 && !nouvelle && <p className="text-gris">{T("Aucune préparation en cours.")}</p>}
      {enCours.map((x) => <UnePreparation key={x.id} {...p} x={x} />)}
      {chef && (nouvelle ? <NouvellePreparation {...p} fermer={() => setNouvelle(false)} /> : <Bouton onClick={() => setNouvelle(true)}>{T("Nouvelle préparation")}</Bouton>)}
      {finies.length > 0 && (
        <Bloc titre={T("Colis livrés")} range nombre={finies.length}>
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {finies.map((x) => <li key={x.id} className="px-3 py-2 text-sm"><span className="font-semibold">{x.nom}</span> · {T("Livré le {a}", { a: jourHeure(x.maj_le) })}{x.suivi ? ` · ${x.suivi}` : ""}</li>)}
          </ul>
        </Bloc>
      )}
    </div>
  );
}

export function NouvellePreparation({ t, faire, fermer, depart }: Pick<PropsPro, "t" | "faire"> & { fermer: () => void; depart?: { nom: string; projet: string | null; lignes: { article: string; quantite: number }[]; lieu?: string } }) {
  const L = logistique(t);
  const [nom, setNom] = useState(depart?.nom ?? "");
  const [lieu, setLieu] = useState(depart?.lieu ?? L.lieux.find((l) => l.type !== "vehicule")?.id ?? L.lieux[0]?.id ?? "");
  const [chantier, setChantier] = useState(depart?.projet ?? "");
  const [vers, setVers] = useState("");
  const [lignes, setLignes] = useState<{ article: string; quantite: string }[]>(depart?.lignes.map((l) => ({ article: l.article, quantite: q(l.quantite) })) ?? [{ article: "", quantite: "1" }]);
  return (
    <Formulaire bouton={T("Créer la préparation")} annuler={fermer} envoyer={async () => {
      const propres = lignes.map((l) => ({ article: l.article, quantite: nombre(l.quantite) ?? 0, fait: false })).filter((l) => l.article && l.quantite > 0);
      if (!nom.trim()) return T("Donnez un nom à la préparation.");
      if (!propres.length) return T("Ajoutez au moins un article.");
      if (await faire("preparation", { p_structure: t.structure.id, p_id: null, p_nom: nom, p_lieu: lieu, p_lignes: propres, p_projet: chantier || null, p_vers: vers || null }, T("Préparation créée."))) fermer();
    }}>
      <Texte nom={T("Nom (client, chantier ou commande)")} valeur={nom} changer={setNom} maxLength={160} />
      <Choix nom={T("Préparée depuis")} valeur={lieu} changer={setLieu} options={L.lieux.map((l) => [l.id, l.nom])} />
      {t.projets.some((x) => x.actif) && <Choix nom={T("Pour quel chantier ?")} valeur={chantier} changer={setChantier} vide={T("Pas de chantier précis")} options={t.projets.filter((x) => x.actif).map((x) => [x.id, x.nom])} />}
      <Choix nom={T("Livrée vers un autre lieu de stock ?")} valeur={vers} changer={setVers} vide={T("Non")} options={L.lieux.filter((l) => l.id !== lieu).map((l) => [l.id, l.nom])} />
      {lignes.map((l, i) => {
        const a = L.articles.find((x) => x.id === l.article);
        return (
          <div key={i} className="grid grid-cols-[1fr_5.5rem] items-end gap-2">
            <Choix nom={T("Article {a}", { a: i + 1 })} valeur={l.article} changer={(v) => setLignes(lignes.map((x, j) => (j === i ? { ...x, article: v } : x)))} vide={T("Choisir")} options={L.articles.map((x) => [x.id, `${x.nom} (${avecUnite(x, enStock(x, lieu))})`])} />
            <Texte nom={a?.unite ? T("Qté ({a})", { a: a.unite }) : T("Qté")} inputMode="decimal" valeur={l.quantite} changer={(v) => setLignes(lignes.map((x, j) => (j === i ? { ...x, quantite: v } : x)))} />
          </div>
        );
      })}
      <button type="button" onClick={() => setLignes([...lignes, { article: "", quantite: "1" }])} className="min-h-11 font-semibold underline underline-offset-4">{T("+ Autre article")}</button>
    </Formulaire>
  );
}

function UnePreparation({ t, faire, x }: PropsPro & { chef: boolean; x: Preparation }) {
  const L = logistique(t);
  const [suivi, setSuivi] = useState(x.suivi);
  // La case se coche tout de suite ; l'enregistrement suit.
  const [coches, setCoches] = useState<Record<string, boolean>>({});
  const fait = (l: Preparation["lignes"][number]) => coches[l.article] ?? l.fait;
  const lieu = L.lieux.find((l) => l.id === x.lieu);
  const vers = L.lieux.find((l) => l.id === x.vers);
  const chantier = t.projets.find((c) => c.id === x.projet);
  // La liste dans l'ordre des emplacements : on fait le tour du dépôt une seule fois.
  const lignes = [...x.lignes].sort((a, b) => {
    const A = L.articles.find((y) => y.id === a.article), B = L.articles.find((y) => y.id === b.article);
    return (A ? emplacement(A, x.lieu) : "").localeCompare(B ? emplacement(B, x.lieu) : "", locale(), { numeric: true });
  });
  const tout = x.lignes.every(fait);
  const bon = () => [
    T("Bon de livraison : {a}", { a: x.nom }),
    chantier ? T("Chantier : {a}", { a: chantier.nom }) : "",
    ...x.lignes.map((l) => { const a = L.articles.find((y) => y.id === l.article); return a ? `- ${avecUnite(a, l.quantite)} · ${a.nom}${a.reference ? ` (${a.reference})` : ""}` : ""; }),
    x.suivi ? T("Suivi : {a}", { a: x.suivi }) : "",
    t.facturation?.raison || t.structure.nom,
  ].filter(Boolean).join("\n");
  return (
    <div className="space-y-2 rounded-lg border border-trait bg-white p-3">
      <p className="font-extrabold wrap-anywhere">{x.nom} · <span className="font-semibold">{T(ETATS_PREP[x.statut])}</span></p>
      <p className="text-sm text-gris">{[lieu && T("Depuis {a}", { a: lieu.nom }), vers && T("Vers {a}", { a: vers.nom }), chantier && T("Chantier : {a}", { a: chantier.nom })].filter(Boolean).join(" · ")}</p>
      <ul className="space-y-1">
        {lignes.map((l) => {
          const a = L.articles.find((y) => y.id === l.article);
          const ou = a ? emplacement(a, x.lieu) : "";
          return (
            <li key={l.article}>
              <label className="flex min-h-11 items-center gap-3">
                <input type="checkbox" checked={fait(l)} disabled={x.sortie_faite} onChange={(e) => { const c = e.currentTarget.checked; setCoches({ ...coches, [l.article]: c }); void faire("preparation_cocher", { p_id: x.id, p_article: l.article, p_fait: c }); }} className="size-6 shrink-0" />
                <span className="min-w-0 wrap-anywhere"><span className="font-semibold">{a ? avecUnite(a, l.quantite) : q(l.quantite)}</span> · {a?.nom ?? T("Article retiré")}{ou && <span className="block text-sm text-gris">{ou}</span>}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        {x.statut === "en_preparation" && <Bouton onClick={() => (tout ? faire("preparation_etat", { p_id: x.id, p_statut: "prete", p_suivi: null }, T("Colis validé. Le stock est mis à jour.")) : alert(T("Cochez d'abord tous les articles du colis.")))}>{T("Colis validé")}</Bouton>}
        {x.statut === "prete" && (
          <>
            <div className="min-w-40 flex-1"><Texte nom={T("N° de suivi (facultatif)")} valeur={suivi} changer={setSuivi} maxLength={120} /></div>
            <Bouton onClick={() => faire("preparation_etat", { p_id: x.id, p_statut: "expediee", p_suivi: suivi }, T("Colis expédié."))}>{T("Expédié")}</Bouton>
          </>
        )}
        {(x.statut === "prete" || x.statut === "expediee") && <Bouton style={x.statut === "expediee" ? "fort" : "clair"} onClick={() => faire("preparation_etat", { p_id: x.id, p_statut: "livree", p_suivi: suivi }, T("Colis livré."))}>{T("Livré")}</Bouton>}
        <Plus>
          <div className="flex flex-wrap gap-2">
            <Bouton style="clair" onClick={() => partager(bon())}>{T("Envoyer le bon de livraison")}</Bouton>
            {!x.sortie_faite && <button type="button" onClick={() => confirm(T("Supprimer cette préparation ?")) && faire("supprimer_stock", { p_type: "preparation", p_id: x.id }, T("Supprimé."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Supprimer")}</button>}
          </div>
        </Plus>
      </div>
    </div>
  );
}

// ---------- Vérification avant chantier ----------

/** Les matériaux du chantier sont-ils dans un véhicule ou au dépôt ? (Les matériaux sont reconnus par leur nom.) */
export function VerifChantier(p: Pick<PropsPro, "t" | "faire" | "droit"> & { projet: { id: string; nom: string } }) {
  const { t, projet } = p;
  const L = logistique(t);
  const [preparer, setPreparer] = useState(false);
  if (!L.articles.length) return null;
  const materiaux = (t.elements ?? []).filter((e) => e.sorte === "materiau" && e.projet === projet.id && e.etat === "a_faire");
  if (!materiaux.length) return null;
  const net = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  const lignes = materiaux.map((m) => {
    const a = L.articles.find((x) => net(x.nom) === net(m.libelle)) ?? L.articles.find((x) => net(m.libelle).includes(net(x.nom)) || net(x.nom).includes(net(m.libelle)));
    const besoin = Number(m.quantite ?? 1);
    const ou = a ? L.lieux.map((l) => ({ l, n: enStock(a, l.id) })).filter((x) => x.n > 0).sort((x, y) => Number(y.l.type === "vehicule") - Number(x.l.type === "vehicule") || y.n - x.n) : [];
    const total = ou.reduce((s, x) => s + x.n, 0);
    return { m, a, besoin, ou, ok: !!a && total >= besoin };
  });
  const manque = lignes.filter((x) => !x.ok).length;
  const source = L.lieux.find((l) => l.type !== "vehicule")?.id ?? L.lieux[0]?.id;
  return (
    <section className="space-y-2 rounded-lg bg-brume p-3" aria-label={T("Les pièces sont-elles prêtes ?")}>
      <h4 className="font-extrabold">{T("Les pièces sont-elles prêtes ?")}</h4>
      <p className={manque ? "font-semibold text-perte" : "font-semibold"}>{manque ? T("{a} matériau(x) manquent ou ne sont pas en stock.", { a: manque }) : T("Tout est en stock.")}</p>
      <ul className="space-y-1 text-sm">
        {lignes.map(({ m, a, besoin, ou, ok }) => (
          <li key={m.id}>
            <span aria-hidden="true">{ok ? "✓ " : "✗ "}</span>
            <span className="font-semibold">{m.libelle}</span> ({q(besoin)}{m.unite ? ` ${m.unite}` : ""}) · {!a ? T("pas dans le stock") : ou.length ? ou.slice(0, 3).map((x) => `${x.l.nom} : ${q(x.n)}`).join(", ") : T("épuisé")}
          </li>
        ))}
      </ul>
      {source && lignes.some((x) => x.a) && (preparer ? (
        <NouvellePreparation {...p} fermer={() => setPreparer(false)} depart={{ nom: projet.nom, projet: projet.id, lieu: source, lignes: lignes.filter((x) => x.a).map((x) => ({ article: x.a!.id, quantite: x.besoin })) }} />
      ) : estChef(p.droit) && <Bouton style="clair" onClick={() => setPreparer(true)}>{T("Préparer le colis pour ce chantier")}</Bouton>)}
    </section>
  );
}

// ---------- Lieux ----------

function Lieux({ t, faire }: PropsPro) {
  const L = logistique(t);
  const [nom, setNom] = useState("");
  const [type, setType] = useState<LieuStock["type"]>("entrepot");
  const [vehicule, setVehicule] = useState("");
  const libres = t.vehicules.filter((v) => !L.lieux.some((l) => l.vehicule === v.id));
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
        {L.lieux.map((l) => {
          const n = L.articles.filter((a) => enStock(a, l.id) > 0).length;
          return (
            <li key={l.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0"><span className="font-semibold wrap-anywhere">{l.nom}</span><span className="block text-sm text-gris">{T(NOMS_LIEU[l.type])} · {T("{a} article(s)", { a: n })}</span></span>
              <button type="button" onClick={() => confirm(T("Retirer le lieu « {a} » ?", { a: l.nom })) && faire("supprimer_stock", { p_type: "lieu", p_id: l.id }, T("Lieu retiré."))} className="min-h-11 shrink-0 text-sm font-semibold underline underline-offset-4">{T("Retirer")}</button>
            </li>
          );
        })}
      </ul>
      <Formulaire bouton={T("Ajouter ce lieu")} envoyer={async () => {
        const v = t.vehicules.find((x) => x.id === vehicule);
        const n = nom.trim() || (v ? (v.nom ? `${v.nom} (${v.plaque})` : v.plaque) : "");
        if (!n) return T("Donnez un nom à ce lieu.");
        if (await faire("lieu_stock", { p_structure: t.structure.id, p_id: null, p_nom: n, p_type: type, p_vehicule: type === "vehicule" ? vehicule : null, p_actif: true }, T("Lieu ajouté."))) { setNom(""); setVehicule(""); }
      }}>
        <SousOnglets nom={T("Type de lieu")} valeur={type} changer={setType} choix={[["entrepot", T("Entrepôt")], ["agence", T("Agence ou secteur")], ...(libres.length ? ([["vehicule", T("Véhicule")]] as [LieuStock["type"], string][]) : [])]} />
        {type === "vehicule" ? <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={libres.map((v) => [v.id, v.nom ? `${v.nom} (${v.plaque})` : v.plaque])} /> :
          <Texte nom={T("Nom du lieu")} valeur={nom} changer={setNom} placeholder={type === "agence" ? T("Agence de Lyon") : T("Entrepôt principal")} maxLength={120} />}
      </Formulaire>
      {libres.length > 1 && (
        <Bouton style="clair" onClick={async () => {
          for (const v of libres) if (!(await faire("lieu_stock", { p_structure: t.structure.id, p_id: null, p_nom: v.nom ? `${v.nom} (${v.plaque})` : v.plaque, p_type: "vehicule", p_vehicule: v.id, p_actif: true }))) return;
        }}>{T("Ajouter le stock de tous les véhicules ({a})", { a: libres.length })}</Bouton>
      )}
    </div>
  );
}

// ---------- Historique ----------

const MOTIFS: Record<string, string> = { entree: "Entrée", sortie: "Sortie", inventaire: "Inventaire", transfert: "Transfert", livraison: "Livraison reçue", preparation: "Colis préparé" };

function Historique({ t }: PropsPro) {
  const L = logistique(t);
  const [lieu, setLieu] = useState("");
  const liste = L.mouvements.filter((m) => !lieu || m.lieu === lieu);
  const nomArt = (id: string) => L.articles.find((a) => a.id === id)?.nom ?? T("Article retiré");
  const nomLieu = (id: string | null) => L.lieux.find((l) => l.id === id)?.nom ?? "";
  const nomChantier = (id: string | null) => t.projets.find((x) => x.id === id)?.nom ?? "";
  return (
    <div className="space-y-3">
      <Choix nom={T("Lieu")} valeur={lieu} changer={setLieu} vide={T("Tous les lieux")} options={L.lieux.map((l) => [l.id, l.nom])} />
      {liste.length === 0 ? <p className="text-gris">{T("Aucun mouvement pour le moment.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {liste.slice(0, 150).map((m) => (
            <li key={m.id} className="px-3 py-2 text-sm">
              <p className="flex justify-between gap-3"><span className="min-w-0 font-semibold wrap-anywhere">{nomArt(m.article)}</span><span className={`shrink-0 font-extrabold ${m.delta < 0 ? "text-perte" : ""}`}>{m.delta > 0 ? "+" : ""}{q(m.delta)}</span></p>
              <p className="text-gris">{[T(MOTIFS[m.motif] ?? m.motif), nomLieu(m.lieu), m.vers && (m.delta < 0 ? T("vers {a}", { a: nomLieu(m.vers) }) : T("depuis {a}", { a: nomLieu(m.vers) })), m.projet && T("Chantier : {a}", { a: nomChantier(m.projet) }), m.nom, jourHeure(m.le)].filter(Boolean).join(" · ")}</p>
              {m.note && <p className="text-gris">{m.note}</p>}
            </li>
          ))}
        </ul>
      )}
      {liste.length > 0 && (
        <Bouton style="clair" onClick={() => telecharger("mouvements-stock.csv", versTableur(
          [T("Date"), T("Article"), T("Lieu"), T("Mouvement"), T("Quantité"), T("Reste"), T("Chantier"), T("Personne"), T("Note")],
          liste.map((m) => [new Date(m.le).toLocaleString(locale()), nomArt(m.article), nomLieu(m.lieu), T(MOTIFS[m.motif] ?? m.motif), m.delta, m.apres, nomChantier(m.projet), m.nom ?? "", m.note]),
        ))}>{T("Télécharger pour un tableur")}</Bouton>
      )}
      <p className="text-sm text-gris">{T("Les 300 derniers mouvements sont affichés.")}</p>
    </div>
  );
}
