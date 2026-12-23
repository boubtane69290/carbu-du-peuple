"use client";
// Clients d'un loueur ou d'un garage : fiche, voitures, rappels acceptés, historique.
import { argent } from "@/lib/monnaie-pro";
import { useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { Dicter, suite } from "@/components/pro/Dicter";
import { Bloc, Bouton, carte, dateHeure, enKmPro, entier, Formulaire, Texte } from "@/components/pro/ui";
import { titre } from "@/components/pro/Atelier";
import { telecharger, versTableur } from "@/lib/export-pro";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { locale, t as T } from "@/lib/langue";
import { GARAGE, STATUTS_ATELIER, type ClientPro, type PropsPro, type Tableau, type VoitureClient } from "@/lib/pro";

export const texteJour = (le: string) => new Date(`${le}T12:00`).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
const simplePlaque = (p = "") => p.replace(/[^a-z0-9]/gi, "").toUpperCase();

/** Fiche client, nouvelle ou à corriger. */
export function FicheClient({ t, c, faire, fini, annuler }: { t: Tableau; c?: ClientPro; faire: PropsPro["faire"]; fini: () => void; annuler?: () => void }) {
  const [nom, setNom] = useState(c?.nom ?? "");
  const [tel, setTel] = useState(c?.telephone ?? "");
  const [email, setEmail] = useState(c?.email ?? "");
  const [adresse, setAdresse] = useState(c?.adresse ?? "");
  const [permis, setPermis] = useState(c?.permis ?? "");
  const [permisLe, setPermisLe] = useState(c?.permis_le ?? "");
  const [note, setNote] = useState(c?.note ?? "");
  const [rappels, setRappels] = useState(c?.rappels ?? true);
  const garage = t.structure.secteur === GARAGE;
  return (
    <Formulaire
      bouton={c ? T("Enregistrer le client") : T("Ajouter le client")}
      annuler={annuler}
      envoyer={async () => {
        if (nom.trim().length < 2) return T("Indiquez le nom du client.");
        if (await faire("client", { p_structure: t.structure.id, p_id: c?.id ?? null, p_nom: nom, p_telephone: tel, p_email: email, p_adresse: adresse, p_note: note, p_permis: permis, p_permis_le: permisLe || null, p_rappels: rappels }, T("Client enregistré."))) fini();
      }}
    >
      <Texte nom={T("Nom et prénom")} autoComplete="off" maxLength={120} valeur={nom} changer={setNom} />
      <Texte nom={T("Téléphone")} type="tel" autoComplete="off" maxLength={30} valeur={tel} changer={setTel} />
      <Texte nom={T("Email")} type="email" autoComplete="off" maxLength={120} valeur={email} changer={setEmail} />
      <Texte nom={T("Adresse")} aide={T("Utile pour désigner le conducteur en cas d'amende.")} autoComplete="off" maxLength={300} valeur={adresse} changer={setAdresse} />
      {!garage && (
        <>
          <Texte nom={T("Numéro du permis de conduire")} aide={T("Facultatif. Seul le numéro est gardé, jamais de photo du permis.")} autoComplete="off" maxLength={30} valeur={permis} changer={setPermis} />
          <Texte nom={T("Date du permis")} type="date" valeur={permisLe} changer={setPermisLe} />
        </>
      )}
      <Texte nom={T("Note")} placeholder={T("Facultatif : client fidèle, demande un siège bébé…")} maxLength={500} valeur={note} changer={setNote} />
      <Dicter ajouter={(x) => setNote(suite(note, x).slice(0, 500))} />
      <Coche coche={rappels} changer={setRappels}>{T("Le client accepte les rappels (contrôle technique, entretien). Il peut dire non à tout moment.")}</Coche>
    </Formulaire>
  );
}

function FicheVoiture({ t, client, w, faire, fini }: { t: Tableau; client: string; w?: VoitureClient; faire: PropsPro["faire"]; fini: () => void }) {
  const [plaque, setPlaque] = useState(w?.plaque ?? "");
  const [nom, setNom] = useState(w?.nom ?? "");
  const [ct, setCt] = useState(w?.ct_le ?? "");
  const [entretien, setEntretien] = useState(w?.entretien_le ?? "");
  const [km, setKm] = useState(w?.entretien_km != null ? String(w.entretien_km) : "");
  const [note, setNote] = useState(w?.note ?? "");
  return (
    <Formulaire
      bouton={w ? T("Enregistrer la voiture") : T("Ajouter la voiture")}
      annuler={fini}
      envoyer={async () => {
        if (!plaque.trim() && !nom.trim()) return T("Indiquez la plaque ou le modèle.");
        const n = km.trim() ? entier(km) : null;
        if (km.trim() && n === null) return T("Ce kilométrage n'est pas valable.");
        if (await faire("voiture_client", { p_structure: t.structure.id, p_id: w?.id ?? null, p_client: client, p_plaque: plaque, p_nom: nom, p_ct: ct || null, p_entretien: entretien || null, p_entretien_km: n, p_note: note }, T("Voiture enregistrée."))) fini();
      }}
    >
      <Texte nom={T("Plaque")} autoComplete="off" maxLength={20} valeur={plaque} changer={setPlaque} />
      <Texte nom={T("Marque et modèle")} placeholder={T("Peugeot 208")} maxLength={80} valeur={nom} changer={setNom} />
      <Texte nom={T("Prochain contrôle technique")} type="date" valeur={ct} changer={setCt} />
      <Texte nom={T("Prochain entretien")} type="date" valeur={entretien} changer={setEntretien} />
      <Texte nom={T("Ou au kilométrage")} inputMode="numeric" valeur={km} changer={setKm} />
      <Texte nom={T("Note")} maxLength={500} valeur={note} changer={setNote} />
    </Formulaire>
  );
}

/** Tout ce qui s'est passé pour ce client : passages à l'atelier, rendez-vous, locations et prêts. */
const ETATS_VENTE: Record<string, string> = { emis: "Envoyé", accepte: "Accepté", refuse: "Refusé" };

/** Toute l'histoire d'un client, de la plus récente à la plus ancienne. */
function histoire(t: Tableau, c: ClientPro) {
  const plaques = new Set((t.voitures_clients ?? []).filter((w) => w.client === c.id && w.plaque).map((w) => simplePlaque(w.plaque)));
  const lignes = [
    ...(t.atelier ?? [])
      .filter((a) => (a.fiche.plaque && plaques.has(simplePlaque(a.fiche.plaque))) || (a.fiche.client && a.fiche.client.trim().toLowerCase() === c.nom.trim().toLowerCase()))
      .map((a) => ({ quand: a.cree, texte: [T("Atelier"), titre(a.fiche), STATUTS_ATELIER[a.statut], a.fiche.travaux].filter(Boolean).join(" · ") })),
    ...(t.rendez_vous ?? []).filter((r) => r.client === c.id).map((r) => ({ quand: `${r.jour}T12:00`, texte: [T("Rendez-vous"), r.heure, r.voiture || r.plaque, r.travaux].filter(Boolean).join(" · ") })),
    // Devis, factures, chantiers et documents signés : toute l'histoire du client au même endroit.
    ...(t.ventes ?? []).filter((v) => v.client_id === c.id && v.statut !== "brouillon").map((v) => ({ quand: v.emis ?? v.cree, texte: [v.numero, argent(v.ttc), T(ETATS_VENTE[v.statut] ?? "")].filter(Boolean).join(" · ") })),
    ...t.projets.filter((p) => p.client === c.id).map((p) => ({ quand: (t.rapports ?? []).filter((r) => r.projet === p.id)[0]?.cree ?? new Date().toISOString(), texte: [T("Chantier : {a}", { a: p.nom }), p.actif ? T("en cours") : T("terminé"), ...(t.rapports ?? []).filter((r) => r.projet === p.id).map((r) => T(r.sorte === "bon" ? "Bon d'intervention" : "PV de réception"))].join(" · ") })),
    ...(t.locations ?? []).filter((l) => l.client_id === c.id).map((l) => ({ quand: l.debut, texte: [l.type === "pret" ? T("Prêt de véhicule n° {a}", { a: l.numero }) : T("Contrat de location n° {a}", { a: l.numero }), t.vehicules.find((v) => v.id === l.vehicule)?.plaque].filter(Boolean).join(" · ") })),
  ].sort((a, b) => Date.parse(b.quand) - Date.parse(a.quand));
  return lignes;
}

function Historique({ t, c }: { t: Tableau; c: ClientPro }) {
  const lignes = histoire(t, c);
  if (lignes.length === 0) return <p className="text-sm text-gris">{T("Rien pour le moment.")}</p>;
  return (
    <ul className="space-y-1 text-sm">
      {lignes.slice(0, 30).map((l, i) => <li key={i}><span className="text-gris">{dateHeure(l.quand)}</span> · {l.texte}</li>)}
    </ul>
  );
}

function UnClient({ c, t, faire }: { c: ClientPro } & PropsPro) {
  const [ouvert, setOuvert] = useState("");
  const voitures = (t.voitures_clients ?? []).filter((w) => w.client === c.id);
  const contrats = (t.locations ?? []).filter((l) => l.client_id === c.id).length;
  const fini = () => setOuvert("");
  return (
    <li className={carte}>
      <p className="font-semibold wrap-anywhere">{c.nom}</p>
      <p className="text-gris wrap-anywhere">{[c.telephone, c.email, contrats > 0 && T("{a} contrat(s)", { a: contrats }), c.rappels === false && T("pas de rappel")].filter(Boolean).join(", ")}</p>
      {c.note && <p className="whitespace-pre-line">{c.note}</p>}
      {voitures.map((w) =>
        ouvert === w.id ? (
          <FicheVoiture key={w.id} t={t} client={c.id} w={w} faire={faire} fini={fini} />
        ) : (
          <div key={w.id} className="rounded-lg bg-brume p-3">
            <p className="font-semibold">{[w.nom, w.plaque].filter(Boolean).join(" · ")}</p>
            <p className="text-sm">
              {[w.ct_le && T("Contrôle technique : {a}", { a: texteJour(w.ct_le) }), w.entretien_le && T("Entretien : {a}", { a: texteJour(w.entretien_le) }), w.entretien_km != null && T("ou à {a}", { a: enKmPro(w.entretien_km) })].filter(Boolean).join(" · ")}
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => setOuvert(w.id)} className="min-h-11 font-semibold underline underline-offset-4">{T("Modifier")}</button>
              <button type="button" onClick={() => confirm(T("Retirer cette voiture ?")) && faire("supprimer_voiture_client", { p_id: w.id }, T("Voiture retirée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer")}</button>
            </div>
          </div>
        ),
      )}
      {ouvert === "voiture" && <FicheVoiture t={t} client={c.id} faire={faire} fini={fini} />}
      {ouvert === "fiche" && <FicheClient t={t} c={c} faire={faire} fini={fini} annuler={fini} />}
      {ouvert === "historique" && <Historique t={t} c={c} />}
      {!ouvert && (
        <div className="flex flex-wrap gap-x-4">
          <button type="button" onClick={() => setOuvert("voiture")} className="min-h-11 font-semibold underline underline-offset-4">{T("Ajouter une voiture")}</button>
          <button type="button" onClick={() => setOuvert("historique")} className="min-h-11 font-semibold underline underline-offset-4">{T("Historique")}</button>
          <button type="button" onClick={() => setOuvert("fiche")} className="min-h-11 font-semibold underline underline-offset-4">{T("Modifier")}</button>
          {telValable(c.telephone) && <a href={`tel:${c.telephone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Appeler")}</a>}
          {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email) && <a href={`mailto:${c.email}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("E-mail")}</a>}
          {telValable(c.telephone) && <a href={lienWhatsApp(c.telephone, "")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">WhatsApp</a>}
          {telValable(c.telephone) && <a href={lienSms(c.telephone, "")} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("SMS")}</a>}
          <button type="button" onClick={() => confirm(T("Supprimer la fiche de {a} ?", { a: c.nom })) && faire("supprimer_client", { p_id: c.id }, T("Fiche supprimée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Supprimer")}</button>
        </div>
      )}
      {ouvert === "historique" && <Bouton style="clair" onClick={fini}>{T("Fermer")}</Bouton>}
    </li>
  );
}

const SIX_MOIS = 182 * 86_400_000;

export function Clients({ t, faire, droit }: PropsPro) {
  const [cherche, setCherche] = useState("");
  const [nouveau, setNouveau] = useState(false);
  const [oublies, setOublies] = useState(false);
  const tous = t.clients ?? [];
  const dernier = new Map(tous.map((c) => [c.id, histoire(t, c)[0]?.quand ?? null]));
  // Clients déjà servis mais sans nouvelles depuis 6 mois : de bons clients à relancer.
  const estOublie = (c: ClientPro) => { const d = dernier.get(c.id); return !!d && Date.now() - Date.parse(d) > SIX_MOIS; };
  const nbOublies = tous.filter(estOublie).length;
  const q = simplePlaque(cherche) || cherche.trim().toLowerCase();
  const plaqueDe = (id: string) => (t.voitures_clients ?? []).filter((w) => w.client === id).map((w) => simplePlaque(w.plaque));
  const liste = tous
    .filter((c) => !oublies || estOublie(c))
    .filter((c) => !cherche.trim() || [c.nom, c.telephone, c.email].some((x) => x.toLowerCase().includes(cherche.trim().toLowerCase())) || plaqueDe(c.id).some((p) => q && p.includes(q)))
    .slice(0, 50);
  const exporter = () => telecharger("clients.csv", versTableur([T("Nom"), T("Téléphone"), T("E-mail"), T("Adresse"), T("Note"), T("Dernière fois")],
    tous.map((c) => [c.nom, c.telephone, c.email, c.adresse, c.note, dernier.get(c.id)?.slice(0, 10) ?? ""])));
  return (
    <Bloc titre={T("Clients")} range nombre={tous.length}>
      <p>{T("Vos clients restent à vous. Une fiche est effacée 3 ans après le dernier contrat, ou dès que vous la supprimez.")}</p>
      {nouveau ? <div className={carte}><FicheClient t={t} faire={faire} fini={() => setNouveau(false)} annuler={() => setNouveau(false)} /></div> : <Bouton style="clair" onClick={() => setNouveau(true)}>{T("Nouveau client")}</Bouton>}
      {tous.length > 5 && <Texte nom={T("Chercher un client")} aide={T("Nom, téléphone ou plaque.")} type="search" valeur={cherche} changer={setCherche} />}
      {(nbOublies > 0 || oublies) && <Coche coche={oublies} changer={setOublies}>{T("Sans nouvelles depuis 6 mois ({a})", { a: nbOublies })}</Coche>}
      <ul className="space-y-2">{liste.map((c) => <UnClient key={c.id} c={c} t={t} faire={faire} droit={droit} />)}</ul>
      {tous.length > 0 && <button type="button" onClick={exporter} className="min-h-11 font-semibold underline underline-offset-4">{T("Exporter la liste (tableur)")}</button>}
    </Bloc>
  );
}
