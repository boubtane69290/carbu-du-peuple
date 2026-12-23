"use client";
// Sur la fiche du chantier : le bon d'intervention et le PV de réception signés par le client, et le rapport photo.
import { lireFichier, pourEnvoi } from "@/lib/stockage-fichiers";
import { Dicter, PhrasesPretes, suite } from "@/components/pro/Dicter";
import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { Signature } from "@/components/pro/Signature";
import { Bouton, carte, Formulaire, SousOnglets, Texte } from "@/components/pro/ui";
import { VueDocument } from "@/components/pro/Ventes";
import { type DocumentDessin, enregistrer, partagerFichier, versPdf } from "@/lib/dessin-document";
import { locale, t as T } from "@/lib/langue";
import { compresser } from "@/lib/photo";
import { inscrire } from "@/lib/photo-inscrite";
import { useStocke } from "@/lib/stockage";
import { base, type LigneVente, type PhotoChantier, type Projet, type PropsPro, type Rapport, type Tableau } from "@/lib/pro";

const jour = (iso: string) => new Date(iso).toLocaleDateString(locale());
const MOMENTS: [PhotoChantier["moment"], string][] = [["avant", "Avant"], ["pendant", "Pendant"], ["apres", "Après"]];
const TITRES = { bon: "Bon d'intervention", pv: "Procès-verbal de réception des travaux" } as const;
const ascii = (s: string) => s.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "chantier";

function vendeur(t: Tableau) {
  const f = t.facturation ?? {};
  return [f.raison || t.structure.nom, ...[f.adresse, f.siret && T("SIRET : {a}", { a: f.siret }), f.telephone, f.email].filter(Boolean) as string[]];
}

/** Le document dessiné, pour l'écran, le PDF et le partage. */
function dessin(t: Tableau, p: Projet, r: Rapport, signature: string | null): DocumentDessin {
  const c = r.contenu;
  const materiel = (c.materiel ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  return {
    logo: t.facturation?.logo || undefined,
    vendeur: vendeur(t),
    client: [c.client || p.client_nom || r.signe_nom, ...(c.adresse || p.adresse ? [c.adresse || p.adresse!] : [])],
    titre: T(TITRES[r.sorte]),
    infos: [
      { texte: T("Chantier : {a}", { a: p.nom }), gras: true },
      { texte: T("Date : {a}", { a: jour(c.date || r.cree) }) },
      ...(c.arrivee ? [{ texte: T("Arrivée : {a}", { a: c.arrivee }) }] : []),
      ...(c.depart ? [{ texte: T("Départ : {a}", { a: c.depart }) }] : []),
      ...(c.heures ? [{ texte: T("Temps passé : {a}", { a: c.heures }) }] : []),
      ...(r.par ? [{ texte: T("Intervenant : {a}", { a: r.par }) }] : []),
    ],
    entetes: materiel.length ? [T("Matériel utilisé"), ""] : [],
    lignes: materiel.map((x) => [x, ""]),
    totaux: [],
    mentions: [
      ...(c.panne ? [{ texte: `${T("Panne constatée")} :\n${c.panne}` }] : []),
      ...(c.travaux ? [{ texte: `${T(r.sorte === "bon" ? "Travaux faits" : "Travaux reçus")} :\n${c.travaux}` }] : []),
      ...(c.satisfaction ? [{ texte: T("Satisfaction du client : {a} sur 5", { a: c.satisfaction }), gras: true }] : []),
      ...(r.sorte === "pv" ? [c.sans_reserve
        ? { texte: T("Le client reçoit les travaux sans réserve."), gras: true }
        : { texte: `${T("Le client reçoit les travaux avec les réserves suivantes :")}\n${c.reserves || ""}`, gras: true }] : []),
      ...(r.sorte === "pv" ? [{ texte: T("La date de ce procès-verbal fait courir les garanties de parfait achèvement (1 an), de bon fonctionnement (2 ans) et décennale (10 ans).") }] : []),
    ],
    signature: { titre: T("Signature du client"), image: signature ?? undefined, note: T("Signé par {a} le {b}", { a: r.signe_nom, b: jour(r.cree) }) },
    rtl: document.documentElement.dir === "rtl",
  };
}

function Voir({ t, p, r, fermer, aller }: { t: Tableau; p: Projet; r: Rapport; fermer: () => void; aller?: (type: "facture", lignes: LigneVente[]) => void }) {
  const [signature, setSignature] = useState<string | null>(null);
  const [etat, setEtat] = useState("");
  useEffect(() => {
    if (r.signe) base<string | null>("rapport_signature", { p_id: r.id }).then(setSignature, () => {});
  }, [r.id, r.signe]);
  const d = dessin(t, p, r, signature);
  const nom = `${r.sorte === "bon" ? "bon-intervention" : "pv-reception"}-${ascii(p.nom)}-${(r.contenu.date || r.cree).slice(0, 10)}.pdf`;
  const fichier = async (partager: boolean) => {
    setEtat(T("Un instant…"));
    try {
      const b = await versPdf(d);
      if (partager) setEtat((await partagerFichier(nom, b, T(TITRES[r.sorte]))) ? "" : T("Votre téléphone ne peut pas partager ce fichier : il est enregistré. Envoyez-le depuis vos fichiers."));
      else { enregistrer(nom, b); setEtat(T("Fichier enregistré : {a}", { a: nom })); }
    } catch {
      setEtat(T("Le fichier n'a pas pu être créé. Réessayez."));
    }
  };
  return createPortal(
    <div className="feuille-contrat fixed inset-0 z-50 overflow-auto bg-white text-[#141212]" role="dialog" aria-modal="true" aria-label={d.titre}>
      <div className="mx-auto max-w-2xl space-y-4 p-5 text-[0.95rem]">
        <div className="space-y-2 print:hidden">
          <div className="grid grid-cols-2 gap-2">
            <Bouton onClick={() => fichier(true)}>{T("Partager au client")}</Bouton>
            <Bouton style="clair" onClick={() => fichier(false)}>{T("Enregistrer en PDF")}</Bouton>
            {r.sorte === "bon" && aller && <Bouton style="clair" onClick={() => aller("facture", [
              ...(r.contenu.heures ? [{ designation: T("Main-d'œuvre : {a}", { a: r.contenu.heures }), quantite: 1, unite: "forfait", prix_ht: 0, tva: 20 }] : []),
              ...(r.contenu.materiel ?? "").split("\n").map((x) => x.trim()).filter(Boolean).map((x) => ({ designation: x, quantite: 1, unite: "u", prix_ht: 0, tva: 20 })),
            ])}>{T("Faire la facture")}</Bouton>}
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

/** « 08:15 » et « 10:45 » donnent « 2 h 30 ». */
export function dureeEntre(a: string, b: string) {
  const [ha, ma] = a.split(":").map(Number), [hb, mb] = b.split(":").map(Number);
  let m = hb * 60 + mb - (ha * 60 + ma);
  if (!Number.isFinite(m)) return "";
  if (m < 0) m += 24 * 60;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

function Nouveau({ t, faire, p, sorte, fermer }: Pick<PropsPro, "t" | "faire"> & { p: Projet; sorte: Rapport["sorte"]; fermer: () => void }) {
  const [travaux, setTravaux] = useState("");
  const [heures, setHeures] = useState("");
  const [materiel, setMateriel] = useState(() => (t.elements ?? []).filter((e) => e.sorte === "materiau" && e.projet === p.id && e.etat === "pose").map((e) => `${e.libelle}${e.quantite !== null ? ` × ${e.quantite.toLocaleString(locale())} ${e.unite}` : ""}`.trim()).join("\n"));
  const [reserves, setReserves] = useState("");
  const [sansReserve, setSansReserve] = useState(true);
  const [nom, setNom] = useState(p.client_nom ?? "");
  const [signature, setSignature] = useState("");
  const [arrivee, setArrivee] = useState("");
  const [depart, setDepart] = useState("");
  const [panne, setPanne] = useState("");
  const [note, setNote] = useState(0);
  const zone = (n: string, v: string, c: (x: string) => void, aide?: string) => (
    <label className="block">
      <span className="block">{n}</span>
      {aide && <span className="block text-sm text-gris">{aide}</span>}
      <textarea value={v} rows={3} maxLength={4000} onChange={(e) => c(e.currentTarget.value)} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3" />
      <Dicter ajouter={(x) => c(suite(v, x))} />
      <PhrasesPretes t={t} faire={faire} texte={v} ajouter={(x) => c(suite(v, x))} />
    </label>
  );
  return (
    <div className={carte}>
      <h4 className="text-lg font-extrabold">{T(TITRES[sorte])}</h4>
      <Formulaire bouton={T("Enregistrer avec la signature")} annuler={fermer} envoyer={async () => {
        if (nom.trim().length < 2) return T("Écrivez le nom du client.");
        if (!signature) return T("Le client signe dans le cadre.");
        if (sorte === "pv" && !sansReserve && !reserves.trim()) return T("Écrivez les réserves, ou cochez « sans réserve ».");
        const duree = !heures.trim() && arrivee && depart ? dureeEntre(arrivee, depart) : "";
        const contenu = { date: new Date().toLocaleDateString("sv-SE"), travaux, heures: heures.trim() || duree, materiel, ...(sorte === "bon" ? { arrivee, depart, panne } : {}), ...(note ? { satisfaction: note } : {}), ...(sorte === "pv" ? { reserves, sans_reserve: sansReserve } : {}), adresse: p.adresse ?? "", client: p.client_nom ?? "" };
        if (await faire("rapport", { p_structure: t.structure.id, p_projet: p.id, p_sorte: sorte, p_contenu: contenu, p_nom: nom, p_signature: signature }, T("Document signé et enregistré."))) fermer();
      }}>
        {sorte === "bon" && (
          <div className="grid grid-cols-2 gap-2">
            <Texte nom={T("Heure d'arrivée")} type="time" valeur={arrivee} changer={setArrivee} />
            <Texte nom={T("Heure de départ")} type="time" valeur={depart} changer={setDepart} />
          </div>
        )}
        {sorte === "bon" && !arrivee && <button type="button" onClick={() => setArrivee(new Date().toTimeString().slice(0, 5))} className="min-h-11 font-semibold underline underline-offset-4">{T("Je suis arrivé maintenant")}</button>}
        {sorte === "bon" && zone(T("Panne constatée"), panne, setPanne, T("Pour un dépannage : ce que vous avez trouvé en arrivant."))}
        {zone(T(sorte === "bon" ? "Travaux faits" : "Travaux reçus"), travaux, setTravaux)}
        {sorte === "bon" && <Texte nom={T("Temps passé")} placeholder={T("Par exemple : 3 h 30, 2 personnes")} maxLength={80} valeur={heures} changer={setHeures} />}
        {sorte === "bon" && zone(T("Matériel utilisé"), materiel, setMateriel, T("Une ligne par article. Les matériaux posés du chantier sont déjà écrits."))}
        {sorte === "pv" && (
          <>
            <Coche coche={sansReserve} changer={setSansReserve}>{T("Travaux reçus sans réserve")}</Coche>
            {!sansReserve && zone(T("Réserves"), reserves, setReserves, T("Ce qui reste à reprendre, avec un délai."))}
          </>
        )}
        <Texte nom={T("Nom du client qui signe")} autoComplete="off" maxLength={120} valeur={nom} changer={setNom} />
        <fieldset className="space-y-1">
          <legend className="font-semibold">{T("Le client est-il satisfait ? (facultatif)")}</legend>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" aria-pressed={note >= n} aria-label={T("{a} sur 5", { a: n })} onClick={() => setNote(note === n ? 0 : n)} className={`size-12 rounded-full text-2xl ${note >= n ? "text-signal" : "text-gris/50"}`}>★</button>
            ))}
          </div>
        </fieldset>
        <Signature nom={T("Signature du client")} changer={setSignature} />
      </Formulaire>
    </div>
  );
}

/** Bons et PV du chantier. */
export function DocumentsChantier({ t, faire, droit, p, aller }: PropsPro & { p: Projet; aller?: (type: "facture", lignes: LigneVente[]) => void }) {
  const [nouveau, setNouveau] = useState<Rapport["sorte"] | null>(null);
  const [vu, setVu] = useState<Rapport | null>(null);
  const liste = (t.rapports ?? []).filter((r) => r.projet === p.id);
  return (
    <div className="space-y-3">
      {nouveau ? <Nouveau t={t} faire={faire} p={p} sorte={nouveau} fermer={() => setNouveau(null)} /> : (
        <div className="grid grid-cols-2 gap-2">
          <Bouton onClick={() => setNouveau("bon")}>{T("Bon d'intervention")}</Bouton>
          <Bouton style="clair" onClick={() => setNouveau("pv")}>{T("PV de réception")}</Bouton>
        </div>
      )}
      {liste.length === 0 ? <p className="text-gris">{T("Aucun document signé pour ce chantier.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {liste.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="block font-semibold">{T(r.sorte === "bon" ? "Bon d'intervention" : "PV de réception")}</span>
                <span className="block text-sm text-gris">{T("Signé par {a} le {b}", { a: r.signe_nom, b: jour(r.cree) })}</span>
              </span>
              <span className="flex shrink-0 gap-3">
                <button type="button" onClick={() => setVu(r)} className="min-h-11 font-semibold underline underline-offset-4">{T("Voir")}</button>
                {(droit("trajets") || droit("equipe")) && <button type="button" onClick={() => confirm(T("Supprimer ce document ?")) && faire("supprimer_rapport", { p_id: r.id }, T("Supprimé."))} className="min-h-11 text-sm underline underline-offset-4">{T("Supprimer")}</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {vu && <Voir t={t} p={p} r={vu} fermer={() => setVu(null)} aller={droit("comptabilite") ? aller : undefined} />}
    </div>
  );
}

/** Les photos « avant » et « après » côte à côte, une paire par ligne. */
function AvantApres({ photos, images }: { photos: PhotoChantier[]; images: Record<string, string> }) {
  const avant = photos.filter((x) => x.moment === "avant"), apres = photos.filter((x) => x.moment === "apres");
  const n = Math.min(avant.length, apres.length);
  if (!n) return null;
  return (
    <div className="space-y-2">
      <h4 className="font-semibold">{T("Avant / Après")}</h4>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="grid grid-cols-2 gap-2">
          {[avant[i], apres[i]].map((x, j) => (
            <figure key={x.id} className="space-y-1">
              <div className="aspect-[4/3] overflow-hidden rounded-lg bg-brume">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {images[x.id] && <img src={images[x.id]} alt={T(j ? "Après" : "Avant")} className="size-full object-cover" />}
              </div>
              <figcaption className="text-sm font-semibold">{T(j ? "Après" : "Avant")}</figcaption>
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Photos du chantier et rapport photo à envoyer au client. */
export function PhotosChantier({ t, faire, droit, p }: PropsPro & { p: Projet }) {
  const photos = (t.photos_chantier ?? []).filter((x) => x.projet === p.id);
  const [images, setImages] = useState<Record<string, string>>({});
  const [moment, setMoment] = useState<PhotoChantier["moment"]>("pendant");
  const [legende, setLegende] = useState("");
  const [etat, setEtat] = useState("");
  const [grande, setGrande] = useState<string | null>(null);
  const [inscrite, setInscrite] = useStocke("pro-photo-inscrite", true);
  useEffect(() => {
    let fini = false;
    (async () => {
      for (const x of photos) {
        if (fini || images[x.id]) continue;
        const img = await lireFichier("chantier", x.id).catch(() => "");
        if (!fini && img) setImages((m) => ({ ...m, [x.id]: img }));
      }
    })();
    return () => { fini = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos.map((x) => x.id).join()]);
  async function ajouter(f: File | undefined) {
    if (!f) return;
    setEtat(T("Un instant…"));
    try {
      let img = await compresser(f, 1400, 300_000);
      if (inscrite) img = await inscrire(img, [new Date().toLocaleString(locale(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }), p.adresse ?? "", p.nom]);
      if (await faire("photo_chantier", { p_projet: p.id, p_moment: moment, p_legende: legende, p_photo: await pourEnvoi(img) }, T("Photo ajoutée."))) setLegende("");
      setEtat("");
    } catch {
      setEtat(T("Cette photo n'a pas pu être lue. Essayez-en une autre."));
    }
  }
  async function rapport() {
    setEtat(T("Un instant…"));
    try {
      const ordre = MOMENTS.flatMap(([m]) => photos.filter((x) => x.moment === m));
      const toutes = await Promise.all(ordre.map(async (x) => images[x.id] || ((await lireFichier("chantier", x.id)) ?? "")));
      const d: DocumentDessin = {
        logo: t.facturation?.logo || undefined,
        vendeur: vendeur(t),
        client: [p.client_nom || "", ...(p.adresse ? [p.adresse] : [])].filter(Boolean),
        titre: T("Rapport photo : {a}", { a: p.nom }),
        infos: [{ texte: T("Date : {a}", { a: jour(new Date().toISOString()) }) }, { texte: T("{a} photos", { a: photos.length }) }],
        entetes: [], lignes: [], totaux: [], mentions: [],
        photos: ordre.map((x, i) => ({ image: toutes[i], legende: [T(MOMENTS.find(([m]) => m === x.moment)![1]), jour(x.cree), x.legende].filter(Boolean).join(" · ") })),
        rtl: document.documentElement.dir === "rtl",
      };
      const b = await versPdf(d);
      const ok = await partagerFichier(`rapport-photo-${ascii(p.nom)}.pdf`, b, T("Rapport photo : {a}", { a: p.nom }));
      setEtat(ok ? "" : T("Votre téléphone ne peut pas partager ce fichier : il est enregistré. Envoyez-le depuis vos fichiers."));
    } catch {
      setEtat(T("Le fichier n'a pas pu être créé. Réessayez."));
    }
  }
  return (
    <div className="space-y-3">
      <SousOnglets nom={T("Moment de la photo")} valeur={moment} changer={setMoment} choix={MOMENTS.map(([m, n]) => [m, T(n)])} />
      <Texte nom={T("Légende (facultatif)")} maxLength={200} valeur={legende} changer={setLegende} />
      <Coche coche={inscrite} changer={setInscrite}>{T("Inscrire la date, l'heure et l'adresse sur la photo")}</Coche>
      <label className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-lg bg-route px-3 font-semibold text-white">
        {T("Prendre ou choisir une photo")}
        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { ajouter(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }} />
      </label>
      {etat && <p role="status" className="font-semibold">{etat}</p>}
      {photos.length === 0 ? <p className="text-gris">{T("Aucune photo. Prenez le chantier avant, pendant et après les travaux.")}</p> : (
        <>
          {MOMENTS.map(([m, n]) => {
            const l = photos.filter((x) => x.moment === m);
            return l.length > 0 && (
              <div key={m}>
                <h4 className="font-semibold">{T(n)} ({l.length})</h4>
                <ul className="mt-1 grid grid-cols-3 gap-2">
                  {l.map((x) => (
                    <li key={x.id} className="space-y-1">
                      <button type="button" onClick={() => setGrande(x.id)} className="block aspect-square w-full overflow-hidden rounded-lg bg-brume" aria-label={x.legende || T("Voir la photo")}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {images[x.id] && <img src={images[x.id]} alt="" className="size-full object-cover" />}
                      </button>
                      {x.legende && <p className="text-xs wrap-anywhere">{x.legende}</p>}
                      {(droit("trajets") || droit("equipe") || x.membre === t.moi.id) && <button type="button" onClick={() => confirm(T("Supprimer cette photo ?")) && faire("supprimer_photo_chantier", { p_id: x.id }, T("Supprimé."))} className="min-h-9 text-xs underline underline-offset-4">{T("Supprimer")}</button>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <AvantApres photos={photos} images={images} />
          <Bouton style="clair" onClick={rapport}>{T("Envoyer le rapport photo au client (PDF)")}</Bouton>
        </>
      )}
      {grande && images[grande] && createPortal(
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col bg-black/90 p-3" onClick={() => setGrande(null)}>
          <button type="button" className="ms-auto min-h-11 px-3 font-semibold text-white underline">{T("Fermer")}</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[grande]} alt="" className="m-auto max-h-[85dvh] max-w-full object-contain" />
        </div>,
        document.body,
      )}
    </div>
  );
}

