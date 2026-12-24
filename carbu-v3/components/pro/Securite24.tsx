"use client";
// Paquet 24 : alarme et vidéosurveillance. Le matériel posé chez le client (jamais les codes),
// le rapport de mise en service signé avec chaque appareil testé, et les règles de la vidéo à vérifier.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Coche } from "@/components/pro/Accueil";
import { Signature } from "@/components/pro/Signature";
import { Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { VueDocument } from "@/components/pro/Ventes";
import { type DocumentDessin, enregistrer, partagerFichier, versPdf } from "@/lib/dessin-document";
import { joursAvant } from "@/lib/echeances";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { locale, t as T, traduits } from "@/lib/langue";
import { affiche, base, type ClientPro, type PropsPro, type Rapport, type Tableau } from "@/lib/pro";

export const TYPES_APPAREIL: Record<string, string> = traduits({ centrale: "Centrale d'alarme", detecteur: "Détecteur", sirene: "Sirène", camera: "Caméra", enregistreur: "Enregistreur vidéo", clavier: "Clavier", badge: "Lecteur de badge", autre: "Autre appareil" });
/** Les appareils dont la garantie finit dans les 30 jours (pour la cloche). */
export const garantiesProches = (t: Tableau) => (t.equipements ?? []).filter((x) => x.garantie && joursAvant(x.garantie) >= 0 && joursAvant(x.garantie) <= 30);
export const nomCourtAppareil = (x: NonNullable<Tableau["equipements"]>[number]) => [(x.genre && GENRES_APPAREIL[x.genre]) || TYPES_APPAREIL[x.type], x.modele].filter(Boolean).join(" ");
export const GENRES_APPAREIL: Record<string, string> = traduits({ chauffe_eau: "Chauffe-eau", chaudiere: "Chaudière", pompe_chaleur: "Pompe à chaleur", clim: "Climatisation", adoucisseur: "Adoucisseur d'eau", vmc: "VMC", tableau_electrique: "Tableau électrique", radiateur: "Radiateur", robinetterie: "Robinetterie", sanitaire: "Sanitaire (WC, douche, baignoire…)" });
export const REGLES_VIDEO: [string, string][] = [
  ["panneau", "Un panneau informe que le lieu est filmé"],
  ["voie", "La voie publique et les voisins ne sont pas filmés (ou sont masqués)"],
  ["conservation", "Les images sont gardées 30 jours au plus"],
  ["info", "Le client sait qu'il doit informer ses salariés ou visiteurs"],
];
type Appareil = NonNullable<Tableau["equipements"]>[number];
const jourCourt = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00`).toLocaleDateString(locale());
const nomAppareil = (x: Appareil) => [(x.genre && GENRES_APPAREIL[x.genre]) || TYPES_APPAREIL[x.type], x.modele, x.emplacement && `(${x.emplacement})`].filter(Boolean).join(" ");

/** Dans la fiche d'un client : son matériel et ses rapports de mise en service. */
export function MaterielClient({ t, faire, c }: Pick<PropsPro, "t" | "faire"> & { c: ClientPro }) {
  const secu = affiche(t, "securite");
  const l = (t.equipements ?? []).filter((x) => x.client === c.id);
  const rapports = (t.rapports ?? []).filter((r) => r.contenu.genre === "mes" && r.contenu.client_id === c.id);
  const [vue, setVue] = useState<"" | "nouveau" | "mes" | string>("");
  const [vu, setVu] = useState<Rapport | null>(null);
  return (
    <div className="space-y-2 rounded-lg border border-trait p-3">
      <p className="font-extrabold">{T("Matériel installé")}</p>
      {l.length === 0 && <p className="text-sm text-gris">{T("Aucun appareil noté chez ce client.")}</p>}
      <ul className="space-y-1">
        {l.map((x) => vue === x.id ? <li key={x.id}><FicheAppareil t={t} faire={faire} c={c} x={x} fermer={() => setVue("")} /></li> : (
          <li key={x.id} className="rounded-lg bg-brume p-2 text-sm">
            <p className="font-semibold">{nomAppareil(x)}</p>
            <p>{[x.serie && T("N° de série : {a}", { a: x.serie }), x.pose && T("Posé le {a}", { a: jourCourt(x.pose) })].filter(Boolean).join(" · ")}</p>
            {x.garantie && <p className={joursAvant(x.garantie) < 0 ? "text-gris" : joursAvant(x.garantie) <= 30 ? "font-semibold text-perte" : ""}>{joursAvant(x.garantie) < 0 ? T("Garantie finie le {a}", { a: jourCourt(x.garantie) }) : T("Garantie jusqu'au {a}", { a: jourCourt(x.garantie) })}</p>}
            {x.garantie && joursAvant(x.garantie) >= 0 && joursAvant(x.garantie) <= 60 && telValable(c.telephone) && (() => {
              const texte = T("Bonjour, la garantie de votre {a} se termine le {b}. Pour le garder en bon état, nous pouvons passer faire l'entretien. Dites-nous quand cela vous arrange. {c}", { a: nomAppareil(x), b: jourCourt(x.garantie), c: t.facturation?.raison || t.structure.nom });
              return (
                <p className="flex flex-wrap items-center gap-x-3">
                  <span className="font-semibold">{T("Proposer un entretien :")}</span>
                  <a href={lienSms(c.telephone, texte)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("SMS")}</a>
                  <a href={lienWhatsApp(c.telephone, texte)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">WhatsApp</a>
                </p>
              );
            })()}
            <div className="flex gap-4">
              <button type="button" onClick={() => setVue(x.id)} className="min-h-11 font-semibold underline underline-offset-4">{T("Modifier")}</button>
              <button type="button" onClick={() => confirm(T("Retirer cet appareil ?")) && faire("retirer_equipement", { p_id: x.id }, T("Retiré."))} className="min-h-11 underline underline-offset-4">{T("Retirer")}</button>
            </div>
          </li>
        ))}
      </ul>
      {vue === "nouveau" ? <FicheAppareil t={t} faire={faire} c={c} fermer={() => setVue("")} /> : vue === "mes" ? <MiseEnService t={t} faire={faire} c={c} appareils={l} fermer={() => setVue("")} /> : (
        <div className="flex flex-wrap gap-x-4">
          <button type="button" onClick={() => setVue("nouveau")} className="min-h-11 font-semibold underline underline-offset-4">{T("Ajouter un appareil")}</button>
          {secu && l.length > 0 && <button type="button" onClick={() => setVue("mes")} className="min-h-11 font-semibold underline underline-offset-4">{T("Rapport de mise en service")}</button>}
        </div>
      )}
      {rapports.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
          <span>{T("Mise en service signée par {a} le {b}", { a: r.signe_nom, b: jourCourt(r.cree) })}</span>
          <button type="button" onClick={() => setVu(r)} className="min-h-11 font-semibold underline underline-offset-4">{T("Voir")}</button>
        </div>
      ))}
      {secu && <p className="text-xs text-gris">{T("N'écrivez jamais ici les codes de l'alarme ni les mots de passe des caméras.")}</p>}
      {vu && <VoirMes t={t} c={c} r={vu} fermer={() => setVu(null)} />}
    </div>
  );
}

function FicheAppareil({ t, faire, c, x, fermer }: Pick<PropsPro, "t" | "faire"> & { c: ClientPro; x?: Appareil; fermer: () => void }) {
  const secu = affiche(t, "securite");
  const [type, setType] = useState(x?.genre ? `g:${x.genre}` : x?.type ?? (secu ? "detecteur" : "g:chauffe_eau"));
  const [modele, setModele] = useState(x?.modele ?? "");
  const [serie, setSerie] = useState(x?.serie ?? "");
  const [emplacement, setEmplacement] = useState(x?.emplacement ?? "");
  const [pose, setPose] = useState(x?.pose ?? new Date().toLocaleDateString("sv-SE"));
  const [garantie, setGarantie] = useState(x?.garantie ?? "");
  return (
    <Formulaire bouton={x ? T("Enregistrer") : T("Ajouter l'appareil")} annuler={fermer} envoyer={async () => {
      if (/code|mot de passe|password|pin\b/i.test(`${modele} ${serie} ${emplacement}`)) return T("N'écrivez jamais ici les codes de l'alarme ni les mots de passe des caméras.");
      const genre = type.startsWith("g:") ? type.slice(2) : "";
      let id: string;
      try { id = await base<string>("equipement", { p_structure: t.structure.id, p_id: x?.id ?? null, p_client: c.id, p_type: genre ? "autre" : type, p_modele: modele, p_serie: serie, p_emplacement: emplacement, p_pose: pose || null, p_garantie: garantie || null }); }
      catch (e) { return e instanceof Error ? e.message : T("L'action n'a pas abouti. Réessayez."); }
      if (await faire("appareil_genre", { p_id: id, p_genre: genre }, x ? T("Enregistré.") : T("Appareil ajouté."))) fermer();
    }}>
      <Choix nom={T("Appareil")} valeur={type} changer={setType} options={(() => { const g = Object.keys(GENRES_APPAREIL).map((k) => [`g:${k}`, GENRES_APPAREIL[k]] as [string, string]); const s = Object.keys(TYPES_APPAREIL).filter((k) => secu || k === "autre").map((k) => [k, TYPES_APPAREIL[k]] as [string, string]); return secu ? [...s.filter(([k]) => k !== "autre"), ...g, ["autre", TYPES_APPAREIL.autre] as [string, string]] : [...g, ...s]; })()} />
      <Texte nom={T("Marque et modèle")} maxLength={120} valeur={modele} changer={setModele} />
      <Texte nom={T("Numéro de série")} maxLength={80} valeur={serie} changer={setSerie} />
      <Texte nom={T("Emplacement")} maxLength={120} placeholder={T("Entrée, garage, couloir…")} valeur={emplacement} changer={setEmplacement} />
      <div className="grid grid-cols-2 gap-3">
        <Texte nom={T("Date de pose")} type="date" valeur={pose} changer={setPose} />
        <Texte nom={T("Fin de garantie")} type="date" valeur={garantie} changer={setGarantie} />
      </div>
    </Formulaire>
  );
}

function MiseEnService({ t, faire, c, appareils, fermer }: Pick<PropsPro, "t" | "faire"> & { c: ClientPro; appareils: Appareil[]; fermer: () => void }) {
  const [ok, setOk] = useState<string[]>([]);
  const [regles, setRegles] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [nom, setNom] = useState(c.nom);
  const [signature, setSignature] = useState("");
  const video = appareils.some((x) => x.type === "camera" || x.type === "enregistreur");
  return (
    <div className="rounded-lg border-2 border-asphalte bg-white p-3">
      <h4 className="text-lg font-extrabold">{T("Rapport de mise en service")}</h4>
      <Formulaire bouton={T("Enregistrer avec la signature")} annuler={fermer} envoyer={async () => {
        if (video && regles.length < REGLES_VIDEO.length) return T("Vérifiez les règles de la vidéo avant la mise en service.");
        if (nom.trim().length < 2) return T("Écrivez le nom du client.");
        if (!signature) return T("Le client signe dans le cadre.");
        const contenu = { genre: "mes", client_id: c.id, client: c.nom, adresse: c.adresse, date: new Date().toLocaleDateString("sv-SE"),
          tests: appareils.map((x) => ({ nom: nomAppareil(x), serie: x.serie, ok: ok.includes(x.id) })), ...(video ? { video: regles } : {}), travaux: note };
        if (await faire("rapport", { p_structure: t.structure.id, p_projet: null, p_sorte: "pv", p_contenu: contenu, p_nom: nom, p_signature: signature }, T("Mise en service signée et enregistrée."))) fermer();
      }}>
        <fieldset className="space-y-0.5">
          <legend className="font-semibold">{T("Appareils testés et qui fonctionnent")}</legend>
          {appareils.map((x) => <Coche key={x.id} coche={ok.includes(x.id)} changer={(b) => setOk(b ? [...ok, x.id] : ok.filter((y) => y !== x.id))}>{nomAppareil(x)}</Coche>)}
        </fieldset>
        {video && (
          <fieldset className="space-y-0.5 rounded-lg bg-brume p-3">
            <legend className="font-semibold">{T("Règles de la vidéo")}</legend>
            {REGLES_VIDEO.map(([k, l]) => <Coche key={k} coche={regles.includes(k)} changer={(b) => setRegles(b ? [...regles, k] : regles.filter((y) => y !== k))}>{T(l)}</Coche>)}
          </fieldset>
        )}
        <label className="block">
          <span className="block">{T("Remarques (facultatif)")}</span>
          <textarea value={note} rows={3} maxLength={2000} onChange={(e) => setNote(e.currentTarget.value)} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3" />
        </label>
        <Texte nom={T("Nom du client qui signe")} autoComplete="off" maxLength={120} valeur={nom} changer={setNom} />
        <Signature nom={T("Signature du client")} changer={setSignature} />
      </Formulaire>
    </div>
  );
}

function dessinMes(t: Tableau, c: ClientPro, r: Rapport, signature: string | null): DocumentDessin {
  const x = r.contenu;
  const f = t.facturation ?? {};
  return {
    logo: f.logo || undefined,
    vendeur: [f.raison || t.structure.nom, ...[f.adresse, f.siret && T("SIRET : {a}", { a: f.siret }), f.telephone, f.email].filter(Boolean) as string[]],
    client: [x.client || c.nom, ...(x.adresse ? [x.adresse] : [])],
    titre: T("Rapport de mise en service"),
    infos: [{ texte: T("Date : {a}", { a: jourCourt(x.date || r.cree) }) }, ...(r.par ? [{ texte: T("Intervenant : {a}", { a: r.par }) }] : [])],
    entetes: [T("Appareil"), T("Test")],
    lignes: (x.tests ?? []).map((y) => [[y.nom, y.serie && T("N° de série : {a}", { a: y.serie })].filter(Boolean).join(" · "), y.ok ? T("Fonctionne") : T("À revoir")]),
    totaux: [],
    mentions: [
      ...(x.video ? [{ texte: `${T("Règles de la vidéo vérifiées")} :\n${REGLES_VIDEO.filter(([k]) => x.video!.includes(k)).map(([, l]) => `✓ ${T(l)}`).join("\n")}` }] : []),
      ...(x.travaux ? [{ texte: `${T("Remarques")} :\n${x.travaux}` }] : []),
      { texte: T("Aucun code d'accès ni mot de passe ne figure sur ce document."), gras: true },
    ],
    signature: { titre: T("Signature du client"), image: signature ?? undefined, note: T("Signé par {a} le {b}", { a: r.signe_nom, b: jourCourt(r.cree) }) },
    rtl: document.documentElement.dir === "rtl",
  };
}

function VoirMes({ t, c, r, fermer }: { t: Tableau; c: ClientPro; r: Rapport; fermer: () => void }) {
  const [signature, setSignature] = useState<string | null>(null);
  const [etat, setEtat] = useState("");
  useEffect(() => { if (r.signe) base<string | null>("rapport_signature", { p_id: r.id }).then(setSignature, () => {}); }, [r.id, r.signe]);
  const d = dessinMes(t, c, r, signature);
  const nom = `mise-en-service-${(r.contenu.date || r.cree).slice(0, 10)}.pdf`;
  const fichier = async (partager: boolean) => {
    setEtat(T("Un instant…"));
    try {
      const b = await versPdf(d);
      if (partager) setEtat((await partagerFichier(nom, b, d.titre)) ? "" : T("Votre téléphone ne peut pas partager ce fichier : il est enregistré. Envoyez-le depuis vos fichiers."));
      else { enregistrer(nom, b); setEtat(T("Fichier enregistré : {a}", { a: nom })); }
    } catch { setEtat(T("Le fichier n'a pas pu être créé. Réessayez.")); }
  };
  return createPortal(
    <div className="feuille-contrat fixed inset-0 z-50 overflow-auto bg-white text-[#141212]" role="dialog" aria-modal="true" aria-label={d.titre}>
      <div className="mx-auto max-w-2xl space-y-4 p-5 text-[0.95rem]">
        <div className="space-y-2 print:hidden">
          <div className="grid grid-cols-2 gap-2">
            <Bouton onClick={() => fichier(true)}>{T("Partager au client")}</Bouton>
            <Bouton style="clair" onClick={() => fichier(false)}>{T("Enregistrer en PDF")}</Bouton>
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
