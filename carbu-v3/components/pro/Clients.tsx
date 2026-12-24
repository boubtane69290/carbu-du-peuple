"use client";
// Clients d'un loueur ou d'un garage : fiche, voitures, rappels acceptés, historique.
import { useStocke } from "@/lib/stockage";
import { ApresTravaux } from "@/components/pro/Apres28";
import { ImportClients } from "@/components/pro/Demarrer25";
import { MaterielClient } from "@/components/pro/Securite24";
import { EntretiensAPrevoir, FideliteClient, UnAnApres } from "@/components/pro/Fidelite21";
import { argent } from "@/lib/monnaie-pro";
import { useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { Dicter, suite } from "@/components/pro/Dicter";
import { Bloc, Bouton, carte, dateHeure, enKmPro, entier, Formulaire, Texte } from "@/components/pro/ui";
import { titre } from "@/components/pro/Atelier";
import { telecharger, versTableur } from "@/lib/export-pro";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { locale, t as T } from "@/lib/langue";
import { partager } from "@/lib/partage";
import { affiche, base, GARAGE, STATUTS_ATELIER, type ClientPro, type PropsPro, type Tableau, type VoitureClient } from "@/lib/pro";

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

function UnClient(p: { c: ClientPro } & PropsPro) {
  const { c, t, faire } = p;
  const [ouvert, setOuvert] = useState("");
  const [info, setInfo] = useState("");
  // Espace client : un seul lien pour tous ses devis et factures, à envoyer par SMS, WhatsApp ou e-mail.
  const envoyerEspace = async (x: ClientPro) => {
    setInfo("");
    try {
      const lien = await base<string>("lien_client", { p_id: x.id });
      const url = `${location.origin}/client#${lien}`;
      await partager([T("Bonjour {a},", { a: x.nom }), T("Voici votre espace client chez {a} : vos devis à signer, vos factures en PDF, et un endroit pour nous poser vos questions.", { a: t.facturation?.raison || t.structure.nom }), url].join("\n"));
      setInfo(T("Lien de l'espace client prêt. Gardez-le pour ce client : il marche tant que vous ne le remplacez pas."));
    } catch (e) {
      setInfo(e instanceof Error ? T(e.message) : T("L'action n'a pas abouti. Vérifiez les champs, puis réessayez."));
    }
  };
  const voitures = (t.voitures_clients ?? []).filter((w) => w.client === c.id);
  const contrats = (t.locations ?? []).filter((l) => l.client_id === c.id).length;
  const fini = () => setOuvert("");
  return (
    <li className={carte}>
      <p className="font-semibold wrap-anywhere">{c.nom}</p>
      <p className="text-gris wrap-anywhere">{[c.telephone, c.email, contrats > 0 && T("{a} contrat(s)", { a: contrats }), c.rappels === false && T("pas de rappel")].filter(Boolean).join(", ")}</p>
      {c.note && <p className="whitespace-pre-line">{c.note}</p>}
      <FideliteClient t={t} faire={faire} c={c} />
      <ApresTravaux t={t} faire={faire} c={c} />
      {(affiche(t, "securite") || t.structure.secteur === "Artisan ou BTP") && <MaterielClient t={t} faire={faire} c={c} />}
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
          {p.droit("comptabilite") && <button type="button" onClick={() => envoyerEspace(c)} className="min-h-11 font-semibold underline underline-offset-4">{T("Espace client")}</button>}
          <button type="button" onClick={() => confirm(T("Supprimer la fiche de {a} ?", { a: c.nom })) && faire("supprimer_client", { p_id: c.id }, T("Fiche supprimée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Supprimer")}</button>
        </div>
      )}
      {ouvert === "historique" && <Bouton style="clair" onClick={fini}>{T("Fermer")}</Bouton>}
      {info && <p role="status" className="font-semibold">{info}</p>}
    </li>
  );
}

const SIX_MOIS = 182 * 86_400_000;

export function Clients(p: PropsPro) {
  const { t, faire } = p;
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
      {!nouveau && <ImportClients t={t} faire={faire} />}
      {tous.length > 5 && <Texte nom={T("Chercher un client")} aide={T("Nom, téléphone ou plaque.")} type="search" valeur={cherche} changer={setCherche} />}
      {(nbOublies > 0 || oublies) && <Coche coche={oublies} changer={setOublies}>{T("Sans nouvelles depuis 6 mois ({a})", { a: nbOublies })}</Coche>}
      <DemandesClients t={t} faire={faire} />
      <EntretiensAPrevoir t={t} faire={faire} />
      <UnAnApres t={t} />
      <ul className="space-y-2">{liste.map((c) => <UnClient key={c.id} {...p} c={c} />)}</ul>
      {tous.length > 0 && <button type="button" onClick={exporter} className="min-h-11 font-semibold underline underline-offset-4">{T("Exporter la liste (tableur)")}</button>}
    </Bloc>
  );
}

/** Les questions et réclamations envoyées par les clients depuis leur espace (paquet 20). */
function DemandesClients({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const toutes = t.demandes_client ?? [];
  const [voirTout, setVoirTout] = useState(false);
  const liste = toutes.filter((d) => voirTout || !d.traitee);
  if (!toutes.length) return null;
  return (
    <section className="space-y-2 rounded-lg border-s-8 border-s-route bg-white p-3" aria-label={T("Questions des clients")}>
      <h3 className="text-lg font-extrabold">{T("Questions des clients")}{toutes.some((d) => !d.traitee) ? ` (${toutes.filter((d) => !d.traitee).length})` : ""}</h3>
      {liste.length === 0 && <p className="text-gris">{T("Tout est traité.")}</p>}
      {liste.map((d) => <UneDemande key={d.id} d={d} t={t} faire={faire} />)}
      <Coche coche={voirTout} changer={setVoirTout}>{T("Voir aussi les demandes traitées")}</Coche>
    </section>
  );
}

const REPONSES = ["Merci pour votre message, je vous rappelle aujourd'hui.", "Pouvez-vous m'envoyer une photo du problème ?", "Je passe demain, je vous confirme l'heure.", "Je vous prépare un devis cette semaine.", "Votre document est dans votre espace client."];

function UneDemande({ d, t, faire }: { d: NonNullable<Tableau["demandes_client"]>[number] } & Pick<PropsPro, "t" | "faire">) {
  const [reponse, setReponse] = useState(d.reponse ?? "");
  const [mesReponses, setMesReponses] = useStocke<string[]>("pro-reponses-clients", []);
  const [photo, setPhoto] = useState("");
  const client = (t.clients ?? []).find((c) => c.id === d.client);
  const doc = (t.ventes ?? []).find((v) => v.id === d.vente);
  return (
    <div className={`space-y-2 rounded-lg p-3 ${d.traitee ? "bg-brume/60" : "bg-brume"}`}>
      <p className="font-semibold wrap-anywhere">{d.nom} · <span className="font-normal text-gris">{texteJour(d.cree_le.slice(0, 10))}{doc ? ` · ${doc.numero ?? ""}` : ""}</span></p>
      {d.panne && <p className="inline-block rounded-full bg-perte px-3 py-0.5 text-sm font-bold text-white">{T("Panne")}</p>}
      <p className="whitespace-pre-line">{d.texte}</p>
      {d.photo && (photo ? <img src={photo} alt={T("Photo envoyée par le client")} className="max-h-64 rounded-lg" /> : (
        <button type="button" onClick={async () => { try { setPhoto((await base<string>("photo_demande", { p_id: d.id })) ?? ""); } catch {} }} className="min-h-11 font-semibold underline underline-offset-4">{T("Voir la photo")}</button>
      ))}
      <label className="block font-semibold">
        {T("Votre réponse (le client la voit dans son espace)")}
        <textarea value={reponse} onChange={(e) => setReponse(e.currentTarget.value)} maxLength={1000} rows={3} className="mt-1 w-full rounded-lg border border-gris/60 bg-white p-3 font-normal" />
      </label>
      {/* Paquet 33 : répondre vite. Une phrase toute prête ou la voix, puis on relit et on envoie. */}
      <div className="flex flex-wrap gap-2" aria-label={T("Réponses rapides")}>
        {REPONSES.map((x) => <button key={x} type="button" onClick={() => setReponse(suite(reponse, T(x)))} className="min-h-11 rounded-3xl border border-asphalte bg-white px-3 text-start text-sm font-semibold">{T(x)}</button>)}
        {mesReponses.map((x) => (
          <span key={x} className="inline-flex items-center rounded-3xl border border-asphalte bg-white">
            <button type="button" onClick={() => setReponse(suite(reponse, x))} className="min-h-11 ps-3 text-start text-sm font-semibold">{x}</button>
            <button type="button" aria-label={T("Retirer « {a} »", { a: x })} onClick={() => setMesReponses(mesReponses.filter((y) => y !== x))} className="min-h-11 px-2">×</button>
          </span>
        ))}
      </div>
      {reponse.trim().length > 3 && !mesReponses.includes(reponse.trim()) && <button type="button" onClick={() => setMesReponses([...mesReponses, reponse.trim().slice(0, 200)].slice(-20))} className="min-h-11 text-sm font-semibold underline underline-offset-4">{T("Garder cette réponse pour la prochaine fois")}</button>}
      <Dicter ajouter={(x) => setReponse(suite(reponse, x))} />
      <div className="flex flex-wrap items-center gap-2">
        <Bouton onClick={() => reponse.trim() && faire("repondre_demande", { p_id: d.id, p_reponse: reponse, p_traitee: true }, T("Réponse envoyée dans l'espace du client."))}>{T("Répondre")}</Bouton>
        {client && telValable(client.telephone) && reponse.trim() && <a href={lienSms(client.telephone, reponse)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Aussi par SMS")}</a>}
        {client && telValable(client.telephone) && reponse.trim() && <a href={lienWhatsApp(client.telephone, reponse)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Aussi par WhatsApp")}</a>}
        {!d.traitee ? <button type="button" onClick={() => faire("repondre_demande", { p_id: d.id, p_reponse: null, p_traitee: true }, T("Demande traitée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Marquer comme traitée")}</button>
          : <button type="button" onClick={() => faire("repondre_demande", { p_id: d.id, p_reponse: null, p_traitee: false }, T("Demande rouverte."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Rouvrir")}</button>}
      </div>
    </div>
  );
}
