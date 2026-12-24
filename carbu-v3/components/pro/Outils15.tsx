"use client";
// Paquet 15 : le matériel. Qui a l'outil et sur quel chantier, son historique, le contrôle annuel (échelles, extincteurs, EPI…),
// l'outil cassé ou manquant avec photo, l'étiquette QR et la valeur du parc.
import { useState } from "react";
import { CodeQR } from "@/components/pro/CodeQR";
import { PhotoJointe } from "@/components/pro/Fichiers";
import { Scanner } from "@/components/pro/Logistique";
import { Bloc, Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { joursAvant } from "@/lib/echeances";
import { locale, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { pourEnvoi } from "@/lib/stockage-fichiers";
import type { Element, PropsPro, Tableau } from "@/lib/pro";

export const CONTROLES: [string, string][] = [["", "Aucun contrôle obligatoire"], ["echelle", "Échelle ou escabeau"], ["extincteur", "Extincteur"], ["epi", "EPI (harnais, casque…)"], ["electrique", "Outil électrique"], ["autre", "Autre contrôle"]];
const QUOI: Record<string, string> = { ajoute: "Ajouté", confie: "Confié à {a}", rendu: "Rendu par {a}", chantier: "Parti sur le chantier {a}", casse: "Signalé cassé", manquant: "Signalé manquant", ok: "Remis en bon état", controle: "Contrôle fait, prochain le {a}" };
const date = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
const QR = (id: string) => `FX-OUTIL:${id}`;

export const outilsDe = (t: Tableau) => (t.elements ?? []).filter((e) => e.sorte === "outil");
/** Contrôles en retard ou dans les 30 jours. */
export const controlesProches = (t: Tableau) => outilsDe(t).filter((e) => e.controle && e.controle_le && joursAvant(e.controle_le) <= 30);
const nomChantier = (t: Tableau, id?: string | null) => (id ? t.projets.find((p) => p.id === id)?.nom ?? "" : "");

function Etat({ t, e }: { t: Tableau; e: Element }) {
  const ou = [e.membre && e.depuis ? T("Chez {a} depuis le {b}", { a: e.nom ?? "", b: date(e.depuis) }) : T("Au dépôt"), e.chez ? T("Chantier : {a}", { a: nomChantier(t, e.chez) }) : ""].filter(Boolean).join(" · ");
  const j = e.controle && e.controle_le ? joursAvant(e.controle_le) : null;
  return (
    <>
      <p className={e.membre ? "" : "text-gris"}>{ou}</p>
      {e.etat_outil && e.etat_outil !== "ok" && <p className="font-semibold text-perte">{e.etat_outil === "casse" ? T("Cassé") : T("Manquant")}</p>}
      {j !== null && <p className={j < 0 ? "font-semibold text-perte" : j <= 30 ? "font-semibold" : "text-sm text-gris"}>{j < 0 ? T("Contrôle en retard depuis le {a}", { a: date(e.controle_le!) }) : T("Prochain contrôle le {a}", { a: date(e.controle_le!) })}</p>}
    </>
  );
}

/** Pour le responsable, dans Gestion. */
export default function Outils(p: PropsPro) {
  const { t } = p;
  const outils = outilsDe(t);
  const [ouvert, setOuvert] = useState("");
  const [fiche, setFiche] = useState<"" | "nouveau" | string>("");
  const [scan, setScan] = useState("");
  const valeur = outils.reduce((s, e) => s + (e.prix_ht ?? 0), 0);
  const aControler = controlesProches(t).length;
  return (
    <Bloc titre={T("Outils prêtés")} range nombre={outils.filter((e) => e.membre).length || undefined}>
      {outils.length > 0 && (
        <div className="rounded-lg bg-brume p-3 text-sm">
          <p className="font-semibold">{T("{a} outil(s), valeur du parc : {b}", { a: outils.length, b: argent(valeur) })}</p>
          {aControler > 0 && <p className="font-semibold text-perte">{T("{a} contrôle(s) à faire dans les 30 jours", { a: aControler })}</p>}
        </div>
      )}
      <Scanner trouve={(c) => { const id = c.startsWith("FX-OUTIL:") ? c.slice(9) : ""; if (outils.some((e) => e.id === id)) { setOuvert(id); setScan(""); } else setScan(T("Ce code n'est pas un de vos outils.")); }} />
      {scan && <p role="alert" className="text-perte">{scan}</p>}
      {outils.length === 0 ? <p className="text-gris">{T("Aucun outil. Ajoutez la perceuse, la nacelle, le laser… pour savoir qui les a.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {outils.map((e) => (
            <li key={e.id} className="space-y-1 px-3 py-2">
              <button type="button" aria-expanded={ouvert === e.id} onClick={() => setOuvert(ouvert === e.id ? "" : e.id)} className="min-h-11 w-full text-start">
                <span className="block font-semibold wrap-anywhere">{e.libelle}</span>
                <span className="block text-sm"><Etat t={t} e={e} /></span>
              </button>
              {ouvert === e.id && (fiche === e.id ? <FicheOutil {...p} e={e} fermer={() => setFiche("")} /> : <UnOutil {...p} e={e} modifier={() => setFiche(e.id)} />)}
            </li>
          ))}
        </ul>
      )}
      {fiche === "nouveau" ? <FicheOutil {...p} fermer={() => setFiche("")} /> : <Bouton style="clair" onClick={() => setFiche("nouveau")}>{T("Ajouter un outil")}</Bouton>}
    </Bloc>
  );
}

function UnOutil(p: PropsPro & { e: Element; modifier: () => void }) {
  const { t, faire, e } = p;
  const [vue, setVue] = useState<"" | "qr" | "histo" | "signaler">("");
  const histo = (t.outil_histo ?? []).filter((h) => h.element === e.id);
  const chantiers = t.projets.filter((x) => x.actif);
  return (
    <div className="space-y-2 pt-1">
      <Choix nom={T("Qui l'a ?")} valeur={e.membre ?? ""} vide={T("Au dépôt")} options={t.membres.map((m) => [m.id, m.nom])}
        changer={(m) => faire("element_etat", { p_id: e.id, p_etat: "a_faire", p_membre: m || null }, m ? T("Outil prêté.") : T("Outil rendu."))} />
      {chantiers.length > 0 && <Choix nom={T("Sur quel chantier ?")} valeur={e.chez ?? ""} vide={T("Aucun chantier")} options={chantiers.map((x) => [x.id, x.nom])}
        changer={(c) => faire("outil_chantier", { p_id: e.id, p_projet: c || null }, c ? T("Outil envoyé sur le chantier.") : T("Outil revenu du chantier."))} />}
      {e.controle && <Bouton style="clair" onClick={() => faire("outil_controle", { p_id: e.id }, T("Contrôle noté. Prochain dans un an."))}>{T("Contrôle fait aujourd'hui")}</Bouton>}
      {e.etat_outil && e.etat_outil !== "ok" ? <Bouton style="clair" onClick={() => faire("outil_signaler", { p_id: e.id, p_etat: "ok" }, T("Outil remis en bon état."))}>{T("Remettre en bon état")}</Bouton>
        : <Bouton style="clair" onClick={() => setVue(vue === "signaler" ? "" : "signaler")}>{T("Signaler cassé ou manquant")}</Bouton>}
      {vue === "signaler" && <Signaler {...p} fermer={() => setVue("")} />}
      <div className="flex flex-wrap gap-x-4">
        <button type="button" onClick={() => setVue(vue === "histo" ? "" : "histo")} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Historique")}</button>
        <button type="button" onClick={() => setVue(vue === "qr" ? "" : "qr")} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Étiquette QR")}</button>
        <button type="button" onClick={p.modifier} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Modifier")}</button>
        <button type="button" onClick={() => confirm(T("Supprimer « {a} » ?", { a: e.libelle })) && faire("supprimer_element", { p_id: e.id }, T("Supprimé."))} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Supprimer")}</button>
      </div>
      {vue === "qr" && <CodeQR texte={QR(e.id)} legende={e.libelle} />}
      {vue === "histo" && (histo.length === 0 ? <p className="text-gris">{T("Pas encore d'historique.")}</p> : (
        <ul className="space-y-1 text-sm" aria-label={T("Historique")}>
          {histo.map((h, i) => <li key={i}><span className="text-gris">{date(h.quand)}</span> · {T(QUOI[h.quoi] ?? h.quoi, { a: h.quoi === "controle" && h.detail ? date(h.detail) : h.detail })}{h.par ? ` (${h.par})` : ""}</li>)}
        </ul>
      ))}
    </div>
  );
}

function FicheOutil({ t, faire, e, fermer }: PropsPro & { e?: Element; fermer: () => void }) {
  const [nom, setNom] = useState(e?.libelle ?? "");
  const [val, setVal] = useState(e?.prix_ht != null ? String(e.prix_ht).replace(".", ",") : "");
  const [controle, setControle] = useState(e?.controle ?? "");
  const [le, setLe] = useState(e?.controle_le ?? "");
  return (
    <Formulaire bouton={e ? T("Enregistrer") : T("Ajouter l'outil")} annuler={fermer} envoyer={async () => {
      const v = val.trim() ? Number(val.replace(/\s/g, "").replace(",", ".")) : null;
      if (v !== null && !(v >= 0)) return T("Une quantité ou un prix n'est pas valable.");
      if (controle && !le) return T("Indiquez la date du prochain contrôle.");
      if (await faire("outil", { p_structure: t.structure.id, p_id: e?.id ?? null, p_libelle: nom, p_valeur: v, p_controle: controle, p_controle_le: controle ? le : null }, e ? T("Enregistré.") : T("Outil ajouté."))) fermer();
    }}>
      <Texte nom={T("Outil")} maxLength={200} valeur={nom} changer={setNom} placeholder={T("Perceuse, nacelle, échelle…")} />
      <Texte nom={T("Valeur (facultatif)")} inputMode="decimal" valeur={val} changer={setVal} />
      <Choix nom={T("Contrôle obligatoire")} valeur={controle} changer={setControle} options={CONTROLES.map(([k, l]) => [k, T(l)])} />
      {controle && <Texte nom={T("Date du prochain contrôle")} type="date" valeur={le} changer={setLe} />}
    </Formulaire>
  );
}

function Signaler({ faire, e, fermer }: PropsPro & { e: Element; fermer: () => void }) {
  const [etat, setEtat] = useState("casse");
  const [texte, setTexte] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  return (
    <Formulaire bouton={T("Prévenir le responsable")} annuler={fermer} envoyer={async () => {
      if (await faire("outil_signaler", { p_id: e.id, p_etat: etat, p_texte: texte, p_photo: photo ? await pourEnvoi(photo) : null }, T("Le responsable est prévenu."))) fermer();
    }}>
      <Choix nom={T("Que se passe-t-il ?")} valeur={etat} changer={setEtat} options={[["casse", T("Il est cassé")], ["manquant", T("Il est manquant")]]} />
      <Texte nom={T("Précisions (facultatif)")} maxLength={300} valeur={texte} changer={setTexte} />
      <PhotoJointe photo={photo} changer={setPhoto} nom={T("Ajouter une photo")} />
    </Formulaire>
  );
}

/** Pour chacun, dans Ma journée : les outils qu'on a, le chantier où on les laisse, et signaler un outil cassé ou manquant. */
export function MesOutils(p: PropsPro) {
  const { t, faire } = p;
  const miens = outilsDe(t).filter((e) => e.membre === t.moi.id);
  const tous = outilsDe(t);
  const [choisi, setChoisi] = useState("");
  const [signaler, setSignaler] = useState(false);
  if (!tous.length) return null;
  const chantiers = t.projets.filter((x) => x.actif);
  const e = tous.find((x) => x.id === choisi);
  return (
    <Bloc titre={T("Mes outils")} range nombre={miens.length || undefined}>
      {miens.length === 0 ? <p className="text-gris">{T("Aucun outil à votre nom.")}</p> : (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {miens.map((x) => (
            <li key={x.id} className="space-y-1 px-3 py-2">
              <p className="font-semibold wrap-anywhere">{x.libelle}</p>
              {chantiers.length > 0 && <Choix nom={T("Sur quel chantier ?")} valeur={x.chez ?? ""} vide={T("Aucun chantier")} options={chantiers.map((c) => [c.id, c.nom])}
                changer={(c) => faire("outil_chantier", { p_id: x.id, p_projet: c || null }, c ? T("Outil envoyé sur le chantier.") : T("Outil revenu du chantier."))} />}
            </li>
          ))}
        </ul>
      )}
      {!signaler ? <Bouton style="clair" onClick={() => setSignaler(true)}>{T("Signaler un outil cassé ou manquant")}</Bouton> : (
        <div className="space-y-2">
          <Choix nom={T("Quel outil ?")} valeur={choisi} vide={T("Choisir")} changer={setChoisi} options={tous.map((x) => [x.id, x.libelle])} />
          {e && <Signaler {...p} e={e} fermer={() => { setSignaler(false); setChoisi(""); }} />}
        </div>
      )}
    </Bloc>
  );
}
