"use client";
// Paquet 25 : démarrer vite. Des lignes de prix toutes prêtes pour chaque métier, et l'import des clients
// depuis un fichier (tableur CSV ou fiche de contacts .vcf). Tout est lu sur le téléphone, rien n'est envoyé ailleurs.
import { useState } from "react";
import { Bouton, Choix } from "@/components/pro/ui";
import { t as T } from "@/lib/langue";
import { base, type PropsPro } from "@/lib/pro";

/** Désignation, unité, TVA (%) : le prix reste à écrire par l'artisan. */
type Type = [string, string, number];
export const LIGNES_METIER: Record<string, Type[]> = {
  "Plomberie": [["Déplacement", "forfait", 20], ["Main-d'œuvre", "h", 10], ["Recherche de fuite", "forfait", 10], ["Remplacement d'un mitigeur", "u", 10], ["Débouchage de canalisation", "forfait", 10], ["Remplacement d'un chauffe-eau", "u", 10], ["Remplacement d'un mécanisme de chasse d'eau", "u", 10], ["Pose d'un WC", "u", 10]],
  "Électricité": [["Déplacement", "forfait", 20], ["Main-d'œuvre", "h", 10], ["Recherche de panne", "forfait", 10], ["Pose d'une prise", "u", 10], ["Pose d'un interrupteur", "u", 10], ["Remplacement du tableau électrique", "u", 10], ["Pose d'un point lumineux", "u", 10], ["Diagnostic de l'installation", "forfait", 20]],
  "Chauffage et climatisation": [["Déplacement", "forfait", 20], ["Main-d'œuvre", "h", 10], ["Entretien annuel de chaudière", "u", 10], ["Entretien de climatisation", "u", 10], ["Désembouage des radiateurs", "forfait", 10], ["Remplacement d'un radiateur", "u", 10], ["Ramonage", "u", 10]],
  "Peinture": [["Main-d'œuvre", "h", 10], ["Préparation des murs", "m²", 10], ["Peinture des murs (2 couches)", "m²", 10], ["Peinture des plafonds", "m²", 10], ["Pose de papier peint", "m²", 10], ["Protection et nettoyage du chantier", "forfait", 10]],
  "Maçonnerie": [["Main-d'œuvre", "h", 10], ["Démolition", "m²", 10], ["Montage de mur en parpaings", "m²", 10], ["Dalle béton", "m²", 10], ["Enduit de façade", "m²", 10], ["Évacuation des gravats", "forfait", 10]],
  "Menuiserie": [["Main-d'œuvre", "h", 10], ["Pose d'une porte intérieure", "u", 10], ["Pose d'une fenêtre", "u", 10], ["Pose de parquet", "m²", 10], ["Pose de plinthes", "ml", 10], ["Réglage de porte ou de fenêtre", "u", 10]],
  "Nettoyage": [["Ménage de bureaux", "h", 20], ["Nettoyage de vitres", "m²", 20], ["Nettoyage de fin de chantier", "forfait", 20], ["Entretien des parties communes", "forfait", 20], ["Produits et matériel", "forfait", 20]],
  "Espaces verts": [["Tonte de pelouse", "m²", 20], ["Taille de haie", "ml", 20], ["Élagage", "u", 20], ["Débroussaillage", "m²", 20], ["Évacuation des déchets verts", "forfait", 20]],
};

/** Dans « Mes prix » : ajouter d'un coup les lignes habituelles de son métier. */
export function LignesTypes({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const [ouvert, setOuvert] = useState(false);
  const [metier, setMetier] = useState("Plomberie");
  const [prix, setPrix] = useState<Record<string, string>>({});
  const [choix, setChoix] = useState<string[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const deja = new Set((t.prix ?? []).map((x) => x.designation.trim().toLowerCase()));
  const lignes = LIGNES_METIER[metier].filter(([d]) => !deja.has(T(d).toLowerCase()));
  if (!ouvert) return <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Ajouter les lignes types de mon métier")}</Bouton>;
  const ajouter = async () => {
    const l = lignes.filter(([d]) => choix.includes(d));
    if (!l.length) return setErreur(T("Cochez au moins une ligne."));
    const lire = (s: string) => (s.trim() ? Number(s.replace(/\s/g, "").replace(",", ".")) : 0);
    if (l.some(([d]) => !(lire(prix[d] ?? "") >= 0))) return setErreur(T("Une quantité ou un prix n'est pas valable."));
    setEnvoi(true); setErreur("");
    try {
      for (const [d, u, tva] of l.slice(0, -1)) await base("prix", { p_structure: t.structure.id, p_id: null, p_designation: T(d), p_unite: u, p_prix: lire(prix[d] ?? ""), p_tva: tva });
      const [d, u, tva] = l[l.length - 1];
      if (await faire("prix", { p_structure: t.structure.id, p_id: null, p_designation: T(d), p_unite: u, p_prix: lire(prix[d] ?? ""), p_tva: tva }, T("{a} ligne(s) ajoutée(s) à vos prix.", { a: l.length }))) { setOuvert(false); setChoix([]); setPrix({}); }
    } catch (e) {
      setErreur(e instanceof Error ? T(e.message) : T("L'action n'a pas abouti. Vérifiez les champs, puis réessayez."));
    }
    setEnvoi(false);
  };
  return (
    <div className="space-y-2 rounded-lg border-2 border-asphalte bg-white p-3">
      <Choix nom={T("Votre métier")} valeur={metier} changer={(m) => { setMetier(m); setChoix([]); }} options={Object.keys(LIGNES_METIER).map((m) => [m, T(m)])} />
      {lignes.length === 0 ? <p className="text-gris">{T("Ces lignes sont déjà dans vos prix.")}</p> : (
        <ul className="space-y-1">
          {lignes.map(([d, u, tva]) => (
            <li key={d} className="flex flex-wrap items-center gap-2">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
                <input type="checkbox" className="size-6 shrink-0" checked={choix.includes(d)} onChange={(e) => setChoix(e.currentTarget.checked ? [...choix, d] : choix.filter((x) => x !== d))} />
                <span className="min-w-0">{T(d)} <span className="text-sm text-gris">· {u} · {T("TVA {a} %", { a: tva })}</span></span>
              </label>
              {choix.includes(d) && <input aria-label={T("Prix HT de « {a} »", { a: T(d) })} inputMode="decimal" placeholder={T("Prix HT")} value={prix[d] ?? ""} onChange={(e) => setPrix({ ...prix, [d]: e.currentTarget.value })} className="h-11 w-28 rounded-lg border border-gris/60 px-2" />}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-gris">{T("Le prix peut rester vide : vous l'écrirez sur le devis. Vérifiez le taux de TVA avec votre comptable.")}</p>
      {erreur && <p role="alert" className="text-perte">{erreur}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Bouton disabled={envoi} onClick={ajouter}>{envoi ? T("Un instant…") : T("Ajouter à mes prix")}</Bouton>
        <Bouton style="clair" onClick={() => setOuvert(false)}>{T("Annuler")}</Bouton>
      </div>
    </div>
  );
}

// ---------------- Import des clients ----------------

interface Fiche { nom: string; telephone: string; email: string; adresse: string }

/** Découpe une ligne CSV (virgule ou point-virgule, guillemets possibles). */
function decouper(ligne: string, sep: string) {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (q) { if (c === '"' && ligne[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === sep) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

export function lireCsv(texte: string): Fiche[] {
  const lignes = texte.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lignes.length < 2) return [];
  const sep = (lignes[0].match(/;/g)?.length ?? 0) > (lignes[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const tete = decouper(lignes[0], sep).map((x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const col = (...noms: string[]) => tete.findIndex((h) => noms.some((n) => h.includes(n)));
  const iNom = col("nom", "name", "client", "societe", "raison"), iPrenom = col("prenom", "first");
  const iTel = col("tel", "phone", "mobile", "portable"), iMail = col("mail", "courriel"), iAdr = col("adresse", "address", "rue");
  const iCp = col("code postal", "cp", "zip", "postal"), iVille = col("ville", "city", "commune");
  return lignes.slice(1).map((l) => {
    const c = decouper(l, sep);
    const v = (i: number) => (i >= 0 ? c[i] ?? "" : "");
    const nom = [iPrenom >= 0 && iPrenom !== iNom ? v(iPrenom) : "", v(iNom)].filter(Boolean).join(" ");
    return { nom: nom.trim(), telephone: v(iTel), email: v(iMail), adresse: [v(iAdr), [v(iCp), v(iVille)].filter(Boolean).join(" ")].filter(Boolean).join(", ") };
  }).filter((f) => f.nom.length >= 2);
}

export function lireVcf(texte: string): Fiche[] {
  return texte.replace(/\r?\n[ \t]/g, "").split(/BEGIN:VCARD/i).slice(1).map((b) => {
    const champ = (re: RegExp) => b.split(/\r?\n/).find((l) => re.test(l))?.replace(/^[^:]*:/, "").trim() ?? "";
    const adr = champ(/^ADR/i).split(";").map((x) => x.trim()).filter(Boolean).join(", ");
    const n = champ(/^N[;:]/i).split(";");
    return { nom: champ(/^FN/i) || [n[1], n[0]].filter(Boolean).join(" "), telephone: champ(/^TEL/i), email: champ(/^EMAIL/i), adresse: adr };
  }).filter((f) => f.nom.length >= 2);
}

/** Dans « Clients » : importer un fichier de clients. Les clients déjà présents (même nom ou même téléphone) sont passés. */
export function ImportClients({ t, faire }: Pick<PropsPro, "t" | "faire">) {
  const [liste, setListe] = useState<Fiche[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const chiffres = (s: string) => s.replace(/\D/g, "").slice(-9);
  const existants = t.clients ?? [];
  const nouveaux = (liste ?? []).filter((f, i, l) =>
    !existants.some((c) => c.nom.trim().toLowerCase() === f.nom.toLowerCase() || (chiffres(f.telephone).length >= 8 && chiffres(c.telephone) === chiffres(f.telephone)))
    && l.findIndex((y) => y.nom.toLowerCase() === f.nom.toLowerCase()) === i).slice(0, 300);
  const importer = async () => {
    setEnvoi(true); setErreur("");
    try {
      for (const f of nouveaux.slice(0, -1)) await base("client", { p_structure: t.structure.id, p_id: null, p_nom: f.nom.slice(0, 120), p_telephone: f.telephone.slice(0, 40), p_email: f.email.slice(0, 120), p_adresse: f.adresse.slice(0, 300), p_note: "", p_permis: "", p_permis_le: null, p_rappels: true });
      const f = nouveaux[nouveaux.length - 1];
      if (await faire("client", { p_structure: t.structure.id, p_id: null, p_nom: f.nom.slice(0, 120), p_telephone: f.telephone.slice(0, 40), p_email: f.email.slice(0, 120), p_adresse: f.adresse.slice(0, 300), p_note: "", p_permis: "", p_permis_le: null, p_rappels: true }, T("{a} client(s) importé(s).", { a: nouveaux.length }))) setListe(null);
    } catch (e) {
      setErreur(e instanceof Error ? T(e.message) : T("L'action n'a pas abouti. Vérifiez les champs, puis réessayez."));
    }
    setEnvoi(false);
  };
  return (
    <div className="space-y-2">
      {!liste ? (
        <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-gris/60 bg-white px-4 text-center font-semibold">
          {T("Importer des clients (fichier CSV ou contacts .vcf)")}
          <input type="file" accept=".csv,.txt,.vcf,text/csv,text/vcard" className="sr-only" onChange={async (e) => {
            const champ = e.currentTarget;
            const f = champ.files?.[0];
            if (!f) return;
            if (f.size > 2_000_000) return setErreur(T("Ce fichier est trop gros (2 Mo au plus)."));
            const texte = await f.text();
            const l = /BEGIN:VCARD/i.test(texte) ? lireVcf(texte) : lireCsv(texte);
            setErreur(l.length ? "" : T("Aucun client trouvé. La première ligne du fichier doit avoir les titres des colonnes : nom, téléphone, e-mail, adresse."));
            setListe(l.length ? l : null);
            champ.value = "";
          }} />
        </label>
      ) : (
        <div className="space-y-2 rounded-lg border-2 border-asphalte bg-white p-3">
          <p className="font-semibold">{T("{a} client(s) à importer", { a: nouveaux.length })}{liste.length > nouveaux.length ? ` · ${T("{a} déjà présent(s), passé(s)", { a: liste.length - nouveaux.length })}` : ""}</p>
          <ul className="max-h-56 overflow-auto text-sm">{nouveaux.slice(0, 50).map((f, i) => <li key={i} className="wrap-anywhere">{f.nom}{f.telephone ? ` · ${f.telephone}` : ""}{f.email ? ` · ${f.email}` : ""}</li>)}</ul>
          {nouveaux.length > 50 && <p className="text-sm text-gris">{T("Et {a} autre(s).", { a: nouveaux.length - 50 })}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Bouton disabled={envoi || !nouveaux.length} onClick={importer}>{envoi ? T("Un instant…") : T("Importer")}</Bouton>
            <Bouton style="clair" onClick={() => setListe(null)}>{T("Annuler")}</Bouton>
          </div>
        </div>
      )}
      {erreur && <p role="alert" className="text-perte">{erreur}</p>}
    </div>
  );
}

/** Sur la page de connexion : ce que l'Espace Pro change pour un artisan, seul ou avec une petite équipe. */
export function PourLesArtisans() {
  const points: [string, string][] = [
    ["Le devis se fait chez le client", "Sur le téléphone, même dicté à la voix. Le client signe sur l'écran."],
    ["La facture en un geste", "Le devis signé devient une facture, avec les mentions obligatoires et le PDF prêt à envoyer."],
    ["Les clients reviennent", "Rappel des entretiens annuels, du rendez-vous la veille, et des factures en retard."],
    ["L'apprenti et la camionnette", "Ses heures, ses photos de chantier, et les rappels du contrôle technique."],
  ];
  return (
    <section aria-labelledby="artisans" className="mt-10 space-y-3">
      <h2 id="artisans" className="text-2xl font-extrabold">{T("Pour les artisans : moins de soirées sur les papiers")}</h2>
      <ul className="space-y-2">
        {points.map(([titre, texte]) => (
          <li key={titre} className="rounded-lg bg-white p-4">
            <p className="font-extrabold">{T(titre)}</p>
            <p>{T(texte)}</p>
          </li>
        ))}
      </ul>
      <a href="/entreprises/batiment" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Tout ce que l'appli fait pour le bâtiment")}</a>
    </section>
  );
}
