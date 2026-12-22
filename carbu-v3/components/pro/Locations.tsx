"use client";
// Location et prêt de véhicule à des clients : contrat signé sur le téléphone, caution, état des lieux, frais au retour.
// Rien n'est encaissé ici : la caution et le paiement se font comme d'habitude (carte, chèque, virement), l'application garde la trace.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Partager from "@/components/Partager";
import { Coche } from "@/components/pro/Accueil";
import { Comparer, enListe, EtatDesLieux, manquePhotos, type PhotosEtat } from "@/components/pro/Fichiers";
import PhotoCompteur from "@/components/pro/PhotoCompteur";
import { Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, nomVehicule, Plus, SousOnglets, Texte } from "@/components/pro/ui";
import { locale, t as T } from "@/lib/langue";
import { etatLocation, fraisAuto, jours, total } from "@/lib/location";
import { argent } from "@/lib/monnaie-pro";
import { base, type ClientPro, type FraisLocation, type LocationPro, type PropsPro, type Tableau, type Vehicule } from "@/lib/pro";

const NIVEAUX: [string, string][] = Array.from({ length: 9 }, (_, i) => [String(i), i === 0 ? T("Vide") : i === 8 ? T("Plein") : i === 4 ? T("La moitié") : `${i}/8`]);
const ETATS: Record<string, [string, string]> = {
  a_venir: ["À venir", "border-s-signal"],
  en_cours: ["Chez le client", "border-s-route"],
  retard: ["En retard", "border-s-perte"],
  rendu: ["Rendu", "border-s-gain"],
};
const NOMS_FRAIS: Record<FraisLocation["type"], string> = {
  km: "Kilomètres en plus",
  carburant: "Carburant ou batterie manquant",
  retard: "Retard",
  degats: "Dégâts",
  nettoyage: "Nettoyage",
  autre: "Autre",
};
const nomFrais = (f: FraisLocation) =>
  [T(NOMS_FRAIS[f.type]), f.type === "km" && enKmPro(f.quantite ?? 0), f.type === "carburant" && T("{a} litres", { a: (f.quantite ?? 0).toLocaleString(locale()) }), f.type === "retard" && T("{a} jour(s)", { a: f.quantite ?? 0 }), f.libelle]
    .filter(Boolean)
    .join(", ");
export const CONDITIONS = () =>
  T("Le véhicule est rendu à la date, à l'heure et au lieu prévus, avec le même niveau de carburant ou de batterie. Le locataire paie les amendes, les péages et le stationnement pendant la location : il sera désigné comme conducteur auprès de l'ANTAI. Le véhicule ne peut pas être conduit par une autre personne que le locataire. Il est interdit de fumer dans le véhicule. Tout dégât est signalé au loueur sans attendre.");
const enLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const nombre = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" ? null : Number.isFinite(n) && n >= 0 ? n : NaN;
};

/** Le client signe avec le doigt. Rendu en JPEG blanc, léger. */
function Signature({ nom, changer }: { nom: string; changer: (image: string) => void }) {
  const toile = useRef<HTMLCanvasElement | null>(null);
  const trace = useRef(false);
  const [vide, setVide] = useState(true);
  useEffect(() => {
    const c = toile.current!;
    const g = c.getContext("2d");
    if (!g) return;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
  }, []);
  const point = (e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * e.currentTarget.width) / r.width, ((e.clientY - r.top) * e.currentTarget.height) / r.height];
  };
  const effacer = () => {
    const c = toile.current!;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
    }
    setVide(true);
    changer("");
  };
  return (
    <fieldset>
      <legend className="font-semibold">{nom}</legend>
      <canvas
        ref={toile}
        width={600}
        height={220}
        aria-label={nom}
        className="mt-1 h-40 w-full touch-none rounded-lg border-2 border-dashed border-gris/60 bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          trace.current = true;
          const g = e.currentTarget.getContext("2d");
          if (!g) return;
          const [x, y] = point(e);
          g.strokeStyle = "#141212";
          g.lineWidth = 4;
          g.lineCap = "round";
          g.lineJoin = "round";
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 0.1, y + 0.1);
          g.stroke();
        }}
        onPointerMove={(e) => {
          if (!trace.current) return;
          const g = e.currentTarget.getContext("2d");
          if (!g) return;
          const [x, y] = point(e);
          g.lineTo(x, y);
          g.stroke();
        }}
        onPointerUp={(e) => {
          if (!trace.current) return;
          trace.current = false;
          setVide(false);
          changer(e.currentTarget.toDataURL("image/jpeg", 0.6));
        }}
      />
      <div className="flex items-center justify-between">
        <p className="text-sm text-gris">{vide ? T("Signez avec le doigt dans le cadre.") : T("Signature faite.")}</p>
        {!vide && <button type="button" onClick={effacer} className="min-h-11 font-semibold underline underline-offset-4">{T("Recommencer")}</button>}
      </div>
    </fieldset>
  );
}

/** Fiche client, nouvelle ou à corriger. */
function FicheClient({ t, c, faire, fini, annuler }: { t: Tableau; c?: ClientPro; faire: PropsPro["faire"]; fini: () => void; annuler?: () => void }) {
  const [nom, setNom] = useState(c?.nom ?? "");
  const [tel, setTel] = useState(c?.telephone ?? "");
  const [email, setEmail] = useState(c?.email ?? "");
  const [adresse, setAdresse] = useState(c?.adresse ?? "");
  const [permis, setPermis] = useState(c?.permis ?? "");
  const [permisLe, setPermisLe] = useState(c?.permis_le ?? "");
  const [note, setNote] = useState(c?.note ?? "");
  return (
    <Formulaire
      bouton={c ? T("Enregistrer le client") : T("Ajouter le client")}
      annuler={annuler}
      envoyer={async () => {
        if (nom.trim().length < 2) return T("Indiquez le nom du client.");
        if (await faire("client", { p_structure: t.structure.id, p_id: c?.id ?? null, p_nom: nom, p_telephone: tel, p_email: email, p_adresse: adresse, p_note: note, p_permis: permis, p_permis_le: permisLe || null }, T("Client enregistré."))) fini();
      }}
    >
      <Texte nom={T("Nom et prénom")} autoComplete="off" maxLength={120} valeur={nom} changer={setNom} />
      <Texte nom={T("Téléphone")} type="tel" autoComplete="off" maxLength={30} valeur={tel} changer={setTel} />
      <Texte nom={T("Email")} type="email" autoComplete="off" maxLength={120} valeur={email} changer={setEmail} />
      <Texte nom={T("Adresse")} aide={T("Utile pour désigner le conducteur en cas d'amende.")} autoComplete="off" maxLength={300} valeur={adresse} changer={setAdresse} />
      <Texte nom={T("Numéro du permis de conduire")} aide={T("Facultatif. Seul le numéro est gardé, jamais de photo du permis.")} autoComplete="off" maxLength={30} valeur={permis} changer={setPermis} />
      <Texte nom={T("Date du permis")} type="date" valeur={permisLe} changer={setPermisLe} />
      <Texte nom={T("Note")} placeholder={T("Facultatif : client fidèle, demande un siège bébé…")} maxLength={500} valeur={note} changer={setNote} />
    </Formulaire>
  );
}

function NouveauContrat({ t, faire, fermer }: PropsPro & { fermer: () => void }) {
  const clients = t.clients ?? [];
  const derniere = (t.locations ?? [])[0];
  const [type, setType] = useState<"location" | "pret">(t.structure.secteur === "Garage ou mécanicien" ? "pret" : "location");
  const [client, setClient] = useState("");
  const [nouveau, setNouveau] = useState(clients.length === 0);
  // Le client qui vient d'être créé est choisi tout seul, dès que la liste revient de la base.
  const avant = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!avant.current) return;
    const neuf = clients.find((c) => !avant.current!.has(c.id));
    if (neuf) {
      setClient(neuf.id);
      avant.current = null;
    }
  }, [clients]);
  const [vehicule, setVehicule] = useState("");
  const heure = (decalage: number) => enLocal(new Date(Math.ceil((Date.now() + decalage) / 1_800_000) * 1_800_000).toISOString());
  const [debut, setDebut] = useState(heure(0));
  const [fin, setFin] = useState(heure(86_400_000));
  const [prix, setPrix] = useState("");
  const [caution, setCaution] = useState(derniere?.caution != null ? String(derniere.caution) : "");
  const [kmInclus, setKmInclus] = useState(derniere?.km_inclus != null ? String(derniere.km_inclus) : "");
  const [prixKm, setPrixKm] = useState(derniere?.prix_km != null ? String(derniere.prix_km) : "");
  const [prixRetard, setPrixRetard] = useState(derniere?.prix_retard != null ? String(derniere.prix_retard) : "");
  const [prixLitre, setPrixLitre] = useState(derniere?.prix_litre != null ? String(derniere.prix_litre) : "");
  const [conditions, setConditions] = useState(derniere?.conditions || CONDITIONS());
  const libres = t.vehicules.filter((v) => v.statut !== "hors_service");
  return (
    <div className={carte}>
      <h3 className="text-lg font-semibold">{T("Nouveau contrat")}</h3>
      <SousOnglets nom={T("Type de contrat")} valeur={type} changer={setType} choix={[["location", T("Location")], ["pret", T("Prêt de courtoisie")]]} />
      {nouveau ? (
        <div className="rounded-lg border border-trait p-3">
          <h4 className="font-semibold">{T("Nouveau client")}</h4>
          <FicheClient
            t={t}
            faire={faire}
            fini={() => {
              avant.current = new Set(clients.map((c) => c.id));
              setNouveau(false);
            }}
            annuler={clients.length > 0 ? () => setNouveau(false) : undefined}
          />
        </div>
      ) : (
        <div>
          <Choix nom={T("Client")} valeur={client} changer={setClient} vide={T("Choisir")} options={clients.map((c) => [c.id, [c.nom, c.telephone].filter(Boolean).join(", ")])} />
          <button type="button" onClick={() => setNouveau(true)} className="min-h-11 font-semibold underline underline-offset-4">{T("Nouveau client")}</button>
        </div>
      )}
      {!nouveau && (
        <Formulaire
          bouton={T("Créer le contrat")}
          annuler={fermer}
          envoyer={async () => {
            if (!client) return T("Choisissez le client.");
            if (!vehicule) return T("Choisissez le véhicule.");
            if (!debut || !fin || Date.parse(fin) <= Date.parse(debut)) return T("La fin doit être après le début.");
            const n = [prix, caution, prixKm, prixRetard, prixLitre].map(nombre);
            const km = kmInclus.trim() === "" ? null : entier(kmInclus);
            if (n.some((x) => Number.isNaN(x)) || (kmInclus.trim() !== "" && km === null)) return T("Écrivez les montants avec des chiffres.");
            const ok = await faire("location", {
              p_structure: t.structure.id, p_id: null, p_vehicule: vehicule, p_client: client, p_type: type,
              p_debut: new Date(debut).toISOString(), p_fin: new Date(fin).toISOString(),
              p_prix: type === "pret" ? 0 : n[0], p_caution: n[1], p_km_inclus: km, p_prix_km: n[2], p_prix_retard: n[3], p_prix_litre: n[4], p_conditions: conditions,
            }, T("Contrat créé."));
            if (ok) fermer();
          }}
        >
          <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={libres.map((v) => [v.id, nomVehicule(v)])} />
          <Texte nom={T("Début")} type="datetime-local" valeur={debut} changer={setDebut} />
          <Texte nom={T("Retour prévu")} type="datetime-local" valeur={fin} changer={setFin} />
          {type === "location" && <Texte nom={T("Prix de la location")} aide={debut && fin && Date.parse(fin) > Date.parse(debut) ? T("{a} jour(s)", { a: jours(new Date(debut).toISOString(), new Date(fin).toISOString()) }) : undefined} inputMode="decimal" valeur={prix} changer={setPrix} />}
          <Texte nom={T("Caution")} aide={T("Facultatif. Elle est prise par carte, chèque ou espèces, comme d'habitude : l'application ne garde aucun numéro de carte.")} inputMode="decimal" valeur={caution} changer={setCaution} />
          <fieldset className="space-y-3 rounded-lg border border-trait p-3">
            <legend className="px-1 font-semibold">{T("Frais au retour (facultatif)")}</legend>
            <Texte nom={T("Kilomètres compris")} aide={T("Vide : kilométrage illimité.")} inputMode="numeric" valeur={kmInclus} changer={setKmInclus} />
            <Texte nom={T("Prix par kilomètre en plus")} inputMode="decimal" valeur={prixKm} changer={setPrixKm} />
            <Texte nom={T("Prix par jour de retard")} aide={T("1 heure de tolérance, puis chaque jour commencé.")} inputMode="decimal" valeur={prixRetard} changer={setPrixRetard} />
            <Texte nom={T("Prix par litre manquant")} aide={T("Calculé avec la taille du réservoir du véhicule.")} inputMode="decimal" valeur={prixLitre} changer={setPrixLitre} />
          </fieldset>
          <label className="block">
            <span className="font-semibold">{T("Conditions du contrat")}</span>
            <textarea className="mt-1 min-h-40 w-full rounded-lg border border-gris/60 bg-white p-3" maxLength={3000} value={conditions} onChange={(e) => setConditions(e.currentTarget.value)} />
          </label>
        </Formulaire>
      )}
    </div>
  );
}

function Depart({ l, v, t, faire, fermer }: { l: LocationPro; v: Vehicule; fermer: () => void } & Pick<PropsPro, "t" | "faire">) {
  const [lire, setLire] = useState(false);
  const [km, setKm] = useState(String(v.km || ""));
  const [niveau, setNiveau] = useState("8");
  const [permis, setPermis] = useState(false);
  const [caution, setCaution] = useState(false);
  const [signature, setSignature] = useState("");
  const [photos, setPhotos] = useState<PhotosEtat>({});
  const [note, setNote] = useState("");
  const vp: Vehicule = { ...v, etat: v.etat === "non" ? "proposees" : v.etat };
  return (
    <Formulaire
      bouton={T("Remettre les clés")}
      annuler={fermer}
      envoyer={async () => {
        const n = entier(km);
        if (n === null) return T("Indiquez le kilométrage.");
        if (!permis) return T("Vérifiez le permis de conduire du client avant de remettre les clés.");
        if (manquePhotos(vp, photos)) return T("Prenez les 5 photos du véhicule.");
        if (!signature) return T("Le client doit signer le contrat.");
        const ok = await faire("location_depart", { p_id: l.id, p_km: n, p_niveau: Number(niveau), p_permis: permis, p_caution_prise: caution, p_signature: signature, p_photos: enListe(photos), p_note: note }, T("Clés remises. Bonne route au client."));
        if (ok) fermer();
      }}
    >
      <Texte nom={T("Kilométrage du compteur")} aide={T("Dernier relevé : {a}", { a: enKmPro(v.km) })} inputMode="numeric" valeur={km} changer={setKm} />
      <PhotoCompteur dernier={v.km} lu={(x) => setKm(String(x))} />
      <Choix nom={T("Carburant ou batterie")} valeur={niveau} changer={setNiveau} options={NIVEAUX} />
      <Coche coche={permis} changer={setPermis}>{T("J'ai vu le permis de conduire du client, il est valable.")}</Coche>
      {(l.caution ?? 0) > 0 && <Coche coche={caution} changer={setCaution}>{T("Caution de {a} prise", { a: argent(l.caution!) })}</Coche>}
      <EtatDesLieux v={vp} photos={photos} changer={setPhotos} />
      <Texte nom={T("Remarques au départ")} placeholder={T("Facultatif : rayure sur la porte arrière, siège bébé…")} maxLength={1000} valeur={note} changer={setNote} />
      <p className="rounded-lg bg-brume p-3 text-sm">{T("Le client lit le contrat sur l'écran, puis signe. Il accepte les conditions et l'état du véhicule.")}</p>
      <Bouton style="clair" onClick={() => setLire(true)}>{T("Lire le contrat avec le client")}</Bouton>
      {lire && <Contrat l={l} t={t} fermer={() => setLire(false)} />}
      <Signature nom={T("Signature du client")} changer={setSignature} />
    </Formulaire>
  );
}

function Retour({ l, v, faire, fermer }: { l: LocationPro; v: Vehicule; fermer: () => void } & Pick<PropsPro, "faire">) {
  const [km, setKm] = useState("");
  const [niveau, setNiveau] = useState(String(l.niveau_depart ?? 8));
  const [autres, setAutres] = useState<{ type: "degats" | "nettoyage" | "autre"; libelle: string; montant: string }[]>([]);
  const [signature, setSignature] = useState("");
  const [photos, setPhotos] = useState<PhotosEtat>({});
  const [note, setNote] = useState("");
  const n = entier(km);
  const auto = n !== null && n >= (l.km_depart ?? 0) ? fraisAuto(l, n, Number(niveau), Date.now(), v.reservoir) : [];
  const mains: FraisLocation[] = autres.map((a) => ({ type: a.type, libelle: a.libelle, montant: nombre(a.montant) || 0 }));
  const somme = total([...auto, ...mains]);
  const prise = l.caution_statut === "prise";
  const [garde, setGarde] = useState("");
  const [decision, setDecision] = useState<"rendue" | "retenue">("rendue");
  const vp: Vehicule = { ...v, etat: v.etat === "non" ? "proposees" : v.etat };
  return (
    <Formulaire
      bouton={T("Valider le retour")}
      annuler={fermer}
      envoyer={async () => {
        if (n === null) return T("Indiquez le kilométrage.");
        if (n < (l.km_depart ?? 0)) return T("Le kilométrage ne peut pas être inférieur au départ ({a}).", { a: enKmPro(l.km_depart ?? 0) });
        if (autres.some((a) => !(nombre(a.montant)! > 0))) return T("Indiquez le montant des frais.");
        const retenue = decision === "retenue" ? nombre(garde || String(Math.min(somme, l.caution ?? 0))) : null;
        if (prise && decision === "retenue" && !(retenue! > 0 && retenue! <= (l.caution ?? 0))) return T("La somme gardée doit être entre 0 et la caution ({a}).", { a: argent(l.caution ?? 0) });
        const ok = await faire(
          "location_retour",
          { p_id: l.id, p_km: n, p_niveau: Number(niveau), p_autres: mains, p_caution_statut: prise ? decision : "aucune", p_retenue: retenue, p_signature: signature || null, p_photos: enListe(photos), p_note: note },
          T("Retour enregistré."),
        );
        if (ok) fermer();
      }}
    >
      <Texte nom={T("Kilométrage du compteur")} aide={T("Au départ : {a}", { a: enKmPro(l.km_depart ?? 0) })} inputMode="numeric" valeur={km} changer={setKm} />
      <PhotoCompteur dernier={l.km_depart ?? 0} lu={(x) => setKm(String(x))} />
      <Choix nom={T("Carburant ou batterie")} aide={T("Au départ : {a}", { a: NIVEAUX[l.niveau_depart ?? 8][1] })} valeur={niveau} changer={setNiveau} options={NIVEAUX} />
      <EtatDesLieux v={vp} photos={photos} changer={setPhotos} />
      <fieldset className="space-y-2">
        <legend className="font-semibold">{T("Autres frais")}</legend>
        {autres.map((a, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-trait p-3">
            <Choix nom={T("Type de frais")} valeur={a.type} changer={(x) => setAutres(autres.map((b, j) => (j === i ? { ...b, type: x as typeof a.type } : b)))} options={[["degats", T("Dégâts")], ["nettoyage", T("Nettoyage")], ["autre", T("Autre")]]} />
            <Texte nom={T("Détail")} maxLength={120} valeur={a.libelle} changer={(x) => setAutres(autres.map((b, j) => (j === i ? { ...b, libelle: x } : b)))} />
            <Texte nom={T("Montant")} inputMode="decimal" valeur={a.montant} changer={(x) => setAutres(autres.map((b, j) => (j === i ? { ...b, montant: x } : b)))} />
            <button type="button" onClick={() => setAutres(autres.filter((_, j) => j !== i))} className="min-h-11 font-semibold underline underline-offset-4">{T("Retirer")}</button>
          </div>
        ))}
        {autres.length < 10 && <Bouton style="clair" onClick={() => setAutres([...autres, { type: "degats", libelle: "", montant: "" }])}>{T("Ajouter des frais")}</Bouton>}
      </fieldset>
      <div className="rounded-lg bg-brume p-3" role="status">
        <p className="font-semibold">{T("Frais à payer")}</p>
        {[...auto, ...mains].length === 0 ? <p>{T("Aucun frais.")}</p> : (
          <ul>{[...auto, ...mains].map((f, i) => <li key={i} className="flex justify-between gap-3"><span>{nomFrais(f)}</span><span className="font-semibold">{argent(f.montant)}</span></li>)}</ul>
        )}
        <p className="mt-1 flex justify-between text-lg font-extrabold"><span>{T("Total")}</span><span>{argent(somme)}</span></p>
      </div>
      {prise && (
        <>
          <SousOnglets nom={T("La caution de {a}", { a: argent(l.caution!) })} valeur={decision} changer={setDecision} choix={[["rendue", T("Rendue au client")], ["retenue", T("Gardée en partie ou en tout")]]} />
          {decision === "retenue" && <Texte nom={T("Somme gardée sur la caution")} placeholder={String(Math.min(somme, l.caution ?? 0))} inputMode="decimal" valeur={garde} changer={setGarde} />}
        </>
      )}
      <Texte nom={T("Remarques au retour")} maxLength={1000} valeur={note} changer={setNote} />
      <Signature nom={T("Signature du client (facultatif s'il est absent)")} changer={setSignature} />
    </Formulaire>
  );
}

/** Le contrat, lisible à l'écran, imprimable ou à enregistrer en PDF. */
function Contrat({ l, t, fermer }: { l: LocationPro; t: Tableau; fermer: () => void }) {
  const [plus, setPlus] = useState<{ signature_depart: string | null; signature_retour: string | null; photos: { id: string; usage: string; vue: string }[] } | null>(null);
  useEffect(() => {
    base<typeof plus>("location_contrat", { p_id: l.id }).then(setPlus, () => {});
  }, [l.id]);
  const v = t.vehicules.find((x) => x.id === l.vehicule);
  const ligne = (nom: string, valeur: string | false | null | undefined) => valeur ? <p><span className="text-gris">{nom} : </span><strong className="font-semibold">{valeur}</strong></p> : null;
  return createPortal(
    <div className="feuille-contrat fixed inset-0 z-50 overflow-auto bg-white text-[#141212]" role="dialog" aria-modal="true" aria-label={T("Contrat n° {a}", { a: l.numero })}>
      <div className="mx-auto max-w-2xl space-y-4 p-5">
        <div className="flex gap-2 print:hidden">
          <Bouton onClick={() => window.print()}>{T("Imprimer ou enregistrer en PDF")}</Bouton>
          <Bouton style="clair" onClick={fermer}>{T("Fermer")}</Bouton>
        </div>
        <h2 className="text-2xl font-extrabold">{l.type === "pret" ? T("Prêt de véhicule n° {a}", { a: l.numero }) : T("Contrat de location n° {a}", { a: l.numero })}</h2>
        <section>
          <h3 className="font-semibold">{T("Loueur")}</h3>
          <p>{t.structure.nom}</p>
        </section>
        <section>
          <h3 className="font-semibold">{T("Client")}</h3>
          {ligne(T("Nom"), l.client.nom)}
          {ligne(T("Adresse"), l.client.adresse)}
          {ligne(T("Téléphone"), l.client.telephone)}
          {ligne(T("Email"), l.client.email)}
          {ligne(T("Permis de conduire"), [l.client.permis, l.client.permis_le && T("du {a}", { a: new Date(`${l.client.permis_le}T12:00`).toLocaleDateString(locale()) })].filter(Boolean).join(" ") || false)}
          {l.permis && <p>{T("Permis vu et vérifié par le loueur.")}</p>}
        </section>
        <section>
          <h3 className="font-semibold">{T("Véhicule")}</h3>
          {ligne(T("Véhicule"), v ? nomVehicule(v) : "")}
          {ligne(T("Du"), dateHeure(l.debut))}
          {ligne(T("Retour prévu"), dateHeure(l.fin))}
          {l.type === "location" && ligne(T("Prix"), l.prix != null && argent(l.prix))}
          {ligne(T("Caution"), (l.caution ?? 0) > 0 && argent(l.caution!))}
          {ligne(T("Kilomètres compris"), l.km_inclus != null ? enKmPro(l.km_inclus) : T("Illimité"))}
          {ligne(T("Kilomètre en plus"), (l.prix_km ?? 0) > 0 && argent(l.prix_km!))}
          {ligne(T("Jour de retard"), (l.prix_retard ?? 0) > 0 && argent(l.prix_retard!))}
          {ligne(T("Litre manquant"), (l.prix_litre ?? 0) > 0 && argent(l.prix_litre!))}
        </section>
        {l.parti && (
          <section>
            <h3 className="font-semibold">{T("Départ")}</h3>
            {ligne(T("Le"), dateHeure(l.parti))}
            {ligne(T("Compteur"), enKmPro(l.km_depart ?? 0))}
            {ligne(T("Carburant ou batterie"), NIVEAUX[l.niveau_depart ?? 0][1])}
            {ligne(T("Caution"), l.caution_statut !== "aucune" && T("prise"))}
            {l.note_depart && <p className="whitespace-pre-line">{l.note_depart}</p>}
          </section>
        )}
        {l.rendu && (
          <section>
            <h3 className="font-semibold">{T("Retour")}</h3>
            {ligne(T("Le"), dateHeure(l.rendu))}
            {ligne(T("Compteur"), `${enKmPro(l.km_retour ?? 0)} (${enKmPro((l.km_retour ?? 0) - (l.km_depart ?? 0))})`)}
            {ligne(T("Carburant ou batterie"), NIVEAUX[l.niveau_retour ?? 0][1])}
            {l.frais.map((f, i) => <p key={i} className="flex justify-between gap-3"><span>{nomFrais(f)}</span><strong>{argent(f.montant)}</strong></p>)}
            {ligne(T("Total des frais"), argent(l.total_frais))}
            {ligne(T("Caution"), l.caution_statut === "rendue" ? T("rendue") : l.caution_statut === "retenue" ? T("{a} gardés", { a: argent(l.caution_retenue ?? 0) }) : false)}
            {l.note_retour && <p className="whitespace-pre-line">{l.note_retour}</p>}
          </section>
        )}
        <section>
          <h3 className="font-semibold">{T("Conditions")}</h3>
          <p className="whitespace-pre-line text-sm">{l.conditions}</p>
        </section>
        <section className="grid grid-cols-2 gap-4">
          {(["signature_depart", "signature_retour"] as const).map((s) => (
            <div key={s}>
              <p className="font-semibold">{s === "signature_depart" ? T("Signature au départ") : T("Signature au retour")}</p>
              {plus?.[s] ? <img src={plus[s]!} alt={T("Signature du client")} className="h-24 w-full object-contain" /> : <p className="text-sm text-gris">—</p>}
            </div>
          ))}
        </section>
        {plus && plus.photos.length > 0 && (
          <section className="print:hidden">
            <h3 className="font-semibold">{T("Photos du véhicule")}</h3>
            <Comparer photos={plus.photos.map((p) => ({ id: p.id, vue: p.vue, moment: p.usage === "loc_depart" ? "prise" : "retour" }))} />
          </section>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Ligne({ l, t, faire }: { l: LocationPro } & PropsPro) {
  const [action, setAction] = useState<"" | "depart" | "retour" | "contrat">("");
  const v = t.vehicules.find((x) => x.id === l.vehicule);
  const e = etatLocation(l);
  const [nom, bord] = ETATS[e];
  return (
    <li className={`${carte} border-s-8 ${bord}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold wrap-anywhere">{T("N° {a}", { a: l.numero })} · {l.client.nom}</h3>
          <p>{v ? nomVehicule(v) : ""}{l.type === "pret" && `, ${T("prêt de courtoisie")}`}</p>
          <p className="text-gris">{T("Du {a} au {b}", { a: dateHeure(l.parti ?? l.debut), b: dateHeure(l.rendu ?? l.fin) })}</p>
          {e === "rendu" && l.total_frais > 0 && <p className="font-semibold">{T("Frais : {a}", { a: argent(l.total_frais) })}</p>}
          {l.litige && <p className="font-semibold text-perte">{T("Litige en cours : les photos sont gardées.")}</p>}
        </div>
        <span className={`shrink-0 rounded-full px-3 py-0.5 text-sm font-semibold ${e === "retard" ? "bg-perte text-white" : e === "rendu" ? "bg-gain text-white" : "bg-signal"}`}>{T(nom)}</span>
      </div>
      {!action && v && (
        <div className="flex flex-wrap gap-2">
          {e === "a_venir" && <Bouton onClick={() => setAction("depart")}>{T("Remettre les clés")}</Bouton>}
          {(e === "en_cours" || e === "retard") && <Bouton onClick={() => setAction("retour")}>{T("Retour du véhicule")}</Bouton>}
          <Bouton style="clair" onClick={() => setAction("contrat")}>{T("Voir le contrat")}</Bouton>
        </div>
      )}
      {action === "depart" && v && <Depart l={l} v={v} t={t} faire={faire} fermer={() => setAction("")} />}
      {action === "retour" && v && <Retour l={l} v={v} faire={faire} fermer={() => setAction("")} />}
      {action === "contrat" && <Contrat l={l} t={t} fermer={() => setAction("")} />}
      <Plus>
        {l.client.telephone && (
          <a className="inline-flex min-h-11 items-center font-semibold text-route underline underline-offset-4" href={`tel:${l.client.telephone.replace(/[^\d+]/g, "")}`}>{T("Appeler le client")}</a>
        )}
        <Partager
          nom={T("Envoyer le résumé au client")}
          texte={() => [
            t.structure.nom,
            l.type === "pret" ? T("Prêt de véhicule n° {a}", { a: l.numero }) : T("Contrat de location n° {a}", { a: l.numero }),
            v && nomVehicule(v),
            T("Du {a} au {b}", { a: dateHeure(l.parti ?? l.debut), b: dateHeure(l.rendu ?? l.fin) }),
            l.type === "location" && l.prix != null && T("Prix : {a}", { a: argent(l.prix) }),
            (l.caution ?? 0) > 0 && T("Caution : {a}", { a: argent(l.caution!) }),
            l.rendu && T("Frais : {a}", { a: argent(l.total_frais) }),
            ...l.frais.map((f) => `- ${nomFrais(f)} : ${argent(f.montant)}`),
          ]}
        />
        {e === "a_venir" && <button type="button" onClick={() => confirm(T("Annuler ce contrat ?")) && faire("location_annuler", { p_id: l.id }, T("Contrat annulé."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Annuler le contrat")}</button>}
        {e !== "a_venir" && (
          <button type="button" onClick={() => faire("location_litige", { p_id: l.id, p_litige: !l.litige }, l.litige ? T("Litige réglé.") : T("Litige noté : les photos sont gardées."))} className="min-h-11 font-semibold underline underline-offset-4">
            {l.litige ? T("Le litige est réglé") : T("Signaler un litige")}
          </button>
        )}
      </Plus>
    </li>
  );
}

function Clients({ t, faire }: PropsPro) {
  const [cherche, setCherche] = useState("");
  const [ouvert, setOuvert] = useState("");
  const tous = t.clients ?? [];
  const q = cherche.trim().toLowerCase();
  const liste = tous.filter((c) => !q || [c.nom, c.telephone, c.email].some((x) => x.toLowerCase().includes(q))).slice(0, 50);
  const fini = () => setOuvert("");
  return (
    <Bloc titre={T("Clients")} range nombre={tous.length}>
      <p>{T("Vos clients restent à vous. Une fiche est effacée 3 ans après le dernier contrat, ou dès que vous la supprimez.")}</p>
      {ouvert === "nouveau" ? <div className={carte}><FicheClient t={t} faire={faire} fini={fini} annuler={() => setOuvert("")} /></div> : <Bouton style="clair" onClick={() => setOuvert("nouveau")}>{T("Nouveau client")}</Bouton>}
      {tous.length > 5 && <Texte nom={T("Chercher un client")} type="search" valeur={cherche} changer={setCherche} />}
      <ul className="space-y-2">
        {liste.map((c) => {
          const contrats = (t.locations ?? []).filter((l) => l.client_id === c.id).length;
          return (
            <li key={c.id} className={carte}>
              <p className="font-semibold wrap-anywhere">{c.nom}</p>
              <p className="text-gris wrap-anywhere">{[c.telephone, c.email, contrats > 0 && T("{a} contrat(s)", { a: contrats })].filter(Boolean).join(", ")}</p>
              {c.note && <p className="whitespace-pre-line">{c.note}</p>}
              {ouvert === c.id ? (
                <FicheClient t={t} c={c} faire={faire} fini={fini} annuler={() => setOuvert("")} />
              ) : (
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={() => setOuvert(c.id)} className="min-h-11 font-semibold underline underline-offset-4">{T("Modifier")}</button>
                  <button type="button" onClick={() => confirm(T("Supprimer la fiche de {a} ?", { a: c.nom })) && faire("supprimer_client", { p_id: c.id }, T("Fiche supprimée."))} className="min-h-11 font-semibold underline underline-offset-4">{T("Supprimer")}</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Bloc>
  );
}

export default function Locations(p: PropsPro) {
  const { t } = p;
  const [nouveau, setNouveau] = useState(false);
  const toutes = t.locations ?? [];
  const ordre = { retard: 0, a_venir: 1, en_cours: 2, rendu: 3 } as const;
  const liste = [...toutes].sort((a, b) => ordre[etatLocation(a)] - ordre[etatLocation(b)] || (etatLocation(a) === "rendu" ? Date.parse(b.rendu!) - Date.parse(a.rendu!) : Date.parse(a.debut) - Date.parse(b.debut)));
  const actives = liste.filter((l) => etatLocation(l) !== "rendu");
  const rendues = liste.filter((l) => etatLocation(l) === "rendu");
  const chezClient = toutes.filter((l) => l.parti && !l.rendu).length;
  const encaisse = rendues.filter((l) => new Date(l.rendu!).getMonth() === new Date().getMonth() && new Date(l.rendu!).getFullYear() === new Date().getFullYear()).reduce((s, l) => s + (l.prix ?? 0) + l.total_frais, 0);
  return (
    <div className="space-y-4">
      <p>{T("Contrat signé sur le téléphone, état des lieux en photos, frais calculés au retour. Un véhicule chez un client ne peut pas être pris par l'équipe.")}</p>
      <div className="grid grid-cols-2 gap-2">
        <div className={carte}><p className="text-gris">{T("Chez un client")}</p><p className="text-2xl font-extrabold">{chezClient}</p></div>
        <div className={carte}><p className="text-gris">{T("Ce mois-ci")}</p><p className="text-2xl font-extrabold">{argent(encaisse)}</p></div>
      </div>
      {nouveau ? <NouveauContrat {...p} fermer={() => setNouveau(false)} /> : <Bouton onClick={() => setNouveau(true)}>{T("Nouveau contrat")}</Bouton>}
      {actives.length > 0 ? <ul className="space-y-3">{actives.map((l) => <Ligne key={l.id} l={l} {...p} />)}</ul> : <p>{T("Aucune location en cours.")}</p>}
      {rendues.length > 0 && (
        <Bloc titre={T("Rendus")} range nombre={rendues.length}>
          <ul className="space-y-3">{rendues.slice(0, 100).map((l) => <Ligne key={l.id} l={l} {...p} />)}</ul>
        </Bloc>
      )}
      <Clients {...p} />
    </div>
  );
}
