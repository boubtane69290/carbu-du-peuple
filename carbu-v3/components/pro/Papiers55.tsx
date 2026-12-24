"use client";
// Paquet 55 : les papiers de l'équipe. Le responsable envoie fiches de paie, contrats de travail et avenants ;
// le salarié envoie ses justificatifs d'absence et le volet « employeur » de son arrêt de travail.
// Chaque papier n'est vu que par le salarié concerné et le responsable. Les justificatifs s'effacent seuls après 2 ans.
import { useCallback, useEffect, useState } from "react";
import { ChoisirFichier } from "@/components/pro/Fichiers";
import { Bloc, Bouton, Choix, Texte } from "@/components/pro/ui";
import { enregistrer } from "@/lib/dessin-document";
import { locale, serveur as S, t as T } from "@/lib/langue";
import { compresser } from "@/lib/photo";
import { base, type Tableau } from "@/lib/pro";

interface Papier { id: string; membre: string; nom: string; sorte: string; titre: string; periode: string; mime: string; taille: number; par: string | null; lu: string | null; efface: string | null; cree: string }
const SORTES: Record<string, string> = { paie: "Fiche de paie", contrat: "Contrat de travail", avenant: "Avenant au contrat", autre: "Autre papier", justificatif: "Justificatif d'absence", arret: "Arrêt de travail (volet employeur)" };
const jour = (iso: string) => new Date(iso).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
const moisLong = (p: string) => (/^\d{4}-\d{2}$/.test(p) ? new Date(`${p}-15T12:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" }) : p);

async function lire(f: File): Promise<string> {
  if (f.type === "application/pdf") {
    if (f.size > 2_000_000) throw new Error(T("Ce PDF est trop lourd : 2 Mo au maximum. Prenez le papier en photo."));
    return new Promise((oui, non) => { const l = new FileReader(); l.onload = () => oui(String(l.result)); l.onerror = non; l.readAsDataURL(f); });
  }
  return compresser(f, 1800, 380_000);
}

export function PapiersEquipe({ t }: { t: Tableau }) {
  const patron = t.moi.role === "patron";
  const [liste, setListe] = useState<Papier[] | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const charger = useCallback(() => base<Papier[]>("papiers", { p_structure: t.structure.id }).then(setListe, () => setListe([])), [t.structure.id]);
  useEffect(() => { charger(); }, [charger]);
  const salaries = t.membres.filter((m) => m.id !== t.moi.id || !patron);
  const [membre, setMembre] = useState("");
  const [sorte, setSorte] = useState(patron ? "paie" : "justificatif");
  const [periode, setPeriode] = useState(() => { const d = new Date(); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString("sv-SE").slice(0, 7); });
  const [titre, setTitre] = useState("");
  const [fichier, setFichier] = useState<{ nom: string; donnees: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const pour = patron ? membre : t.moi.id;
  const sortes = patron ? ["paie", "contrat", "avenant", "autre", "justificatif", "arret"] : ["justificatif", "arret"];
  const nouveaux = (liste ?? []).filter((p) => (patron ? ["justificatif", "arret"].includes(p.sorte) && !p.lu && p.par !== t.moi.nom : p.membre === t.moi.id && !p.lu && !["justificatif", "arret"].includes(p.sorte))).length;

  const envoyer = async () => {
    setMsg(null);
    if (!pour) return setMsg({ t: T("Choisissez la personne."), ok: false });
    if (!fichier) return setMsg({ t: T("Choisissez une photo ou un PDF."), ok: false });
    setEnvoi(true);
    try {
      await base("papier_deposer", { p_structure: t.structure.id, p_membre: pour, p_sorte: sorte, p_titre: titre, p_periode: sorte === "paie" ? periode : "", p_fichier: fichier.donnees, p_absence: null });
      setFichier(null); setTitre("");
      setMsg({ t: patron && pour !== t.moi.id ? T("Papier envoyé. Seule cette personne et vous pouvez le voir.") : T("Papier envoyé au responsable."), ok: true });
      await charger();
    } catch (e) { setMsg({ t: e instanceof Error ? S(e.message) : T("L'action n'a pas abouti. Réessayez."), ok: false }); }
    finally { setEnvoi(false); }
  };
  const ouvrir = async (p: Papier) => {
    try { const d = await base<string>("papier_fichier", { p_id: p.id }); const b = await (await fetch(d)).blob();
      enregistrer(`${T(SORTES[p.sorte])}-${p.nom}-${p.periode || p.cree.slice(0, 10)}.${p.mime === "application/pdf" ? "pdf" : "jpg"}`.replace(/[^\p{L}\p{N} ._-]+/gu, " "), b); await charger(); }
    catch (e) { setMsg({ t: e instanceof Error ? S(e.message) : T("L'action n'a pas abouti. Réessayez."), ok: false }); }
  };
  const groupes = new Map<string, Papier[]>();
  for (const p of liste ?? []) groupes.set(p.nom, [...(groupes.get(p.nom) ?? []), p]);

  return (
    <Bloc titre={patron ? T("Papiers de l'équipe") : T("Mes papiers")} range nombre={nouveaux || undefined}>
      <p className="text-sm text-gris">{patron
        ? T("Fiches de paie, contrats, avenants pour chaque salarié ; justificatifs d'absence reçus. Chaque papier n'est vu que par la personne concernée et par vous.")
        : T("Vos fiches de paie et votre contrat envoyés par le responsable. Envoyez ici vos justificatifs d'absence. Personne d'autre que vous et le responsable ne les voit.")}</p>
      <div className="space-y-2 rounded-lg bg-brume p-3">
        <p className="font-semibold">{T("Envoyer un papier")}</p>
        {patron && <Choix nom={T("Pour qui ?")} valeur={membre} vide={T("Choisir")} changer={setMembre} options={salaries.map((m) => [m.id, m.nom])} />}
        <Choix nom={T("Quel papier ?")} valeur={sorte} changer={setSorte} options={sortes.map((s) => [s, T(SORTES[s])])} />
        {sorte === "paie" && <Texte nom={T("Mois")} type="month" valeur={periode} changer={setPeriode} />}
        {sorte !== "paie" && <Texte nom={T("Précision (facultatif)")} maxLength={120} placeholder={sorte === "justificatif" || sorte === "arret" ? T("ex. du 3 au 7 mars") : T("ex. CDI à partir du 1er avril")} valeur={titre} changer={setTitre} />}
        {sorte === "arret" && <p className="rounded-lg border-s-8 border-perte bg-white p-2 text-sm font-semibold">{T("Envoyez seulement le volet pour l'employeur (volet 3). Jamais le volet qui donne le motif médical.")}</p>}
        <ChoisirFichier accept="image/*,application/pdf" choisi={async (f) => { setMsg(null); try { setFichier({ nom: f.type === "application/pdf" ? f.name : T("Photo prête"), donnees: await lire(f) }); } catch (e) { setMsg({ t: e instanceof Error ? e.message : T("Ce fichier ne peut pas être lu. Choisissez une photo ou un PDF."), ok: false }); } }}>
          {fichier ? fichier.nom : T("Choisir une photo ou un PDF")}
        </ChoisirFichier>
        <Bouton disabled={envoi} onClick={envoyer}>{envoi ? T("Un instant…") : T("Envoyer")}</Bouton>
        {msg && <p role={msg.ok ? "status" : "alert"} className={`font-semibold ${msg.ok ? "" : "text-perte"}`}>{msg.t}</p>}
      </div>
      {liste === null ? <p className="text-gris">{T("Chargement…")}</p> : liste.length === 0 ? <p className="text-gris">{T("Aucun papier pour le moment.")}</p> : (
        [...groupes].map(([nom, l]) => (
          <div key={nom} className="space-y-1">
            {patron && <p className="font-extrabold">{nom}</p>}
            <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
              {l.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="min-w-0 wrap-anywhere">
                    <span className="font-semibold">{T(SORTES[p.sorte])}{p.periode ? ` · ${moisLong(p.periode)}` : ""}{p.titre ? ` · ${p.titre}` : ""}</span>
                    <span className="block text-sm text-gris">{[T("Envoyé le {a}", { a: jour(p.cree) }), p.par && T("par {a}", { a: p.par }), p.lu ? T("ouvert le {a}", { a: jour(p.lu) }) : T("pas encore ouvert"), p.efface && T("effacé le {a}", { a: jour(p.efface) })].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex gap-3">
                    <button type="button" onClick={() => ouvrir(p)} className="min-h-11 font-semibold underline underline-offset-4">{T("Ouvrir")}</button>
                    {(patron || (["justificatif", "arret"].includes(p.sorte) && p.par === t.moi.nom)) && (
                      <button type="button" onClick={async () => { if (!confirm(T("Retirer ce papier ?"))) return; try { await base("papier_retirer", { p_id: p.id }); await charger(); } catch (e) { setMsg({ t: e instanceof Error ? S(e.message) : T("L'action n'a pas abouti. Réessayez."), ok: false }); } }} className="min-h-11 underline underline-offset-4">{T("Retirer")}</button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </Bloc>
  );
}
