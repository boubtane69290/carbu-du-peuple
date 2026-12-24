"use client";

import { PapiersEquipe } from "@/components/pro/Papiers55";
import { BilanSemaine } from "@/components/pro/Semaine29";
import { PourBienDemarrer } from "@/components/pro/Demarrage";
import { TourneesDuJour } from "@/components/pro/Tournees22";
import { RappelsDemain } from "@/components/pro/Fidelite21";
import { cache } from "@/components/pro/Roles18";
import { DiscussionsALire } from "@/components/pro/Fil17";
import { Annuaire, RappelSoir } from "@/components/pro/Equipe16";
import { MesOutils } from "@/components/pro/Outils15";
import Logistique from "@/components/pro/Logistique";
import { ReleveKm } from "@/components/pro/Vehicules13";
import { MesCles } from "@/components/pro/Acces";
import { DemandesConges, MesConges } from "@/components/pro/Absences";
import { affiche } from "@/lib/pro";
import { MaJourneeTravail } from "@/components/pro/Heures";
import Chantiers, { VerifBord } from "@/components/pro/Chantiers";
import MesReservations from "@/components/pro/Reservations";
import PhotoCompteur from "@/components/pro/PhotoCompteur";
import { MesMissions } from "@/components/pro/Missions";
import InfosVehicule, { LIEUX_CLES } from "@/components/pro/InfosVehicule";
import { useState } from "react";
import { type Alerte, alertes } from "@/lib/echeances";
import { enListe, EtatDesLieux, manquePhotos, Papiers, type PhotosEtat } from "@/components/pro/Fichiers";
import { useChercherVehicule } from "@/components/pro/ChercherVehicule";
import Questions from "@/components/pro/Questions";
import { useProjet } from "@/components/pro/Projets";
import { Consignes, ControleRetour, DernierRetour, Regles, Resume } from "@/components/pro/Accueil";
import { AMettre, Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, nomVehicule, RaisonHs, Texte } from "@/components/pro/ui";
import { demanderPosition } from "@/lib/lieux";
import { ChoixJoint, Envoyer, Recus } from "@/components/pro/Messages";
import { PANNES } from "@/lib/pro";
import type { PropsPro, Reservation, Tableau, Vehicule } from "@/lib/pro";
import { serveur as S, t as T } from "@/lib/langue";

const SANS_POSITION = { p_lat: null, p_lng: null, p_precision: null };

/** Position lue une seule fois, au moment de l'appui. */
async function position() {
  const { coords } = await demanderPosition(T("Vous pouvez aussi demander la clôture à votre responsable."), true);
  return { p_lat: coords.latitude, p_lng: coords.longitude, p_precision: coords.accuracy };
}

/** Panne, choc, voyant… Toute l'équipe peut le signaler, et mettre le véhicule hors service. */
function Probleme({ v, t, faire, fermer, horsService = false }: { v: Vehicule; t: Tableau; faire: PropsPro["faire"]; fermer: () => void; horsService?: boolean }) {
  const [texte, setTexte] = useState("");
  const [categorie, setCategorie] = useState("");
  const [hs, setHs] = useState(horsService);
  const [joint, setJoint] = useState<{ nom: string; donnees: string } | null>(null);
  return (
    <Formulaire
      bouton={T("Envoyer")}
      annuler={fermer}
      envoyer={async () => {
        if (!texte.trim()) return T("Décrivez le problème.");
        if (await faire("message", { p_structure: t.structure.id, p_type: "probleme", p_a: null, p_vehicule: v.id, p_texte: texte, p_categorie: categorie, p_hs: hs, p_fichier: joint?.donnees ?? null, p_nom_fichier: joint?.nom ?? "" }, hs ? T("Véhicule mis hors service. Toute l'équipe le voit.") : T("Problème signalé."))) fermer();
      }}
    >
      <Choix nom={T("Où est le problème ? (facultatif)")} valeur={categorie} changer={setCategorie} vide={T("Choisir")} options={PANNES.map((x) => [x, T(x)])} />
      <Texte nom={T("Que se passe-t-il ?")} aide={T("Par exemple : voyant moteur allumé, pneu crevé, choc à l'arrière")} maxLength={1000} valeur={texte} changer={setTexte} />
      <ChoixJoint joint={joint} changer={setJoint} />
      <label className="flex min-h-12 items-center gap-3 font-semibold">
        <input type="checkbox" className="size-6 shrink-0 accent-asphalte" checked={hs} onChange={(e) => setHs(e.currentTarget.checked)} />
        {T("Le véhicule ne peut plus rouler (hors service)")}
      </label>
      <p className="font-semibold">{T("En cas de danger, arrêtez-vous dans un endroit sûr avant d'écrire.")}</p>
    </Formulaire>
  );
}

function EnCours({ v, t, faire }: { v: Vehicule } & PropsPro) {
  const trajet = v.trajet!;
  const [action, setAction] = useState<"" | "deposer" | "domicile" | "demander" | "probleme" | "etape" | "papiers" | "photos">("");
  const [km, setKm] = useState("");
  const [kmPerso, setKmPerso] = useState("");
  const [cles, setCles] = useState("");
  const [texte, setTexte] = useState("");
  const [photos, setPhotos] = useState<PhotosEtat>({});
  const [propre, setPropre] = useState(false);
  const [niveaux, setNiveaux] = useState<string[]>([]);
  const [manque, setManque] = useState<string[]>([]);
  const projet = t.projets.find((x) => x.id === trajet.projet)?.nom;
  const fermer = () => {
    setAction("");
    setTexte("");
  };

  return (
    <article className={`${carte} border-s-8 ${trajet.pause ? "border-s-signal" : "border-s-gain"}`}>
      <div>
        <h3 className="text-xl font-semibold">{nomVehicule(v)}</h3>
        <p>
          {trajet.pause ? T("En pause. Vous restez responsable du véhicule.") : T("Vous êtes responsable de ce véhicule.")}
        </p>
        <p className="text-gris">{T("Pris {a}, à {b}{c}", { a: dateHeure(trajet.debut!), b: enKmPro(trajet.km!), c: (projet && T(", pour {a}", { a: projet })) || "" })}</p>
        <AMettre v={v} />
        <InfosVehicule v={v} faire={faire} />
        <Expire v={v} />
        {trajet.demande && <p className="font-semibold">{T("Demande de clôture envoyée à votre responsable.")}</p>}
        <Consignes v={v} />
      </div>

      {action === "" && (
        <div className="space-y-2">
          <Bouton onClick={() => setAction("deposer")}>{T("Déposer le véhicule")}</Bouton>
          {t.moi.domicile && <Bouton style="clair" onClick={() => setAction("domicile")}>{T("Rentrer chez moi avec")}</Bouton>}
          {v.etat !== "non" && !trajet.photos && <Bouton style="clair" onClick={() => setAction("photos")}>{T("Faire les photos du véhicule")}</Bouton>}
          <div className="grid grid-cols-2 gap-2">
            <Bouton style="clair" onClick={() => setAction("papiers")}>{T("Papiers du véhicule")}</Bouton>
            <Bouton style="clair" onClick={() => setAction("probleme")}>{T("Signaler un problème")}</Bouton>
            <Bouton style="clair" onClick={() => setAction("etape")}>{T("Noter une étape")}</Bouton>
            <Bouton style="clair" onClick={() => faire("pause", { p_attribution: trajet.id, p_en_pause: !trajet.pause })}>
              {trajet.pause ? T("Reprendre la tournée") : T("Faire une pause")}
            </Bouton>
          </div>
        </div>
      )}

      {action === "papiers" && (
        <div className="space-y-2">
          <Papiers v={v} />
          <Bouton style="clair" onClick={fermer}>{T("Fermer")}</Bouton>
        </div>
      )}

      {action === "photos" && (
        <Formulaire
          bouton={T("Envoyer les photos")}
          annuler={fermer}
          envoyer={async () => {
            if (Object.keys(photos).length === 0 || manquePhotos(v, photos)) return T("Prenez les photos du véhicule.");
            if (await faire("photos_prise", { p_attribution: trajet.id, p_photos: await enListe(photos) }, T("Photos enregistrées."))) {
              setPhotos({});
              fermer();
            }
          }}
        >
          <EtatDesLieux v={v} photos={photos} changer={setPhotos} />
        </Formulaire>
      )}

      {action === "etape" && (
        <Formulaire
          bouton={T("Noter cette étape")}
          annuler={fermer}
          envoyer={async () => {
            if (texte.trim().length < 2) return T("Décrivez l'étape.");
            if (await faire("etape", { p_attribution: trajet.id, p_texte: texte }, T("Étape notée, avec l'heure."))) fermer();
          }}
        >
          <Texte nom={T("Quelle étape ?")} list="etapes" aide={T("L'heure est ajoutée toute seule. Votre position n'est pas lue.")} maxLength={300} valeur={texte} changer={setTexte} />
          <datalist id="etapes">
            {[T("Arrivée chez le client"), T("Départ de chez le client"), T("Livraison faite"), T("Intervention terminée"), T("Prise en charge du patient")].map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </Formulaire>
      )}

      {(action === "deposer" || action === "domicile") && (
        <Formulaire
          bouton={action === "deposer" ? T("Confirmer le dépôt") : T("Confirmer le retour au domicile")}
          annuler={fermer}
          envoyer={async () => {
            const n = entier(km);
            if (n === null) return T("Indiquez le kilométrage du compteur.");
            if (manquePhotos(v, photos)) return T("Prenez les 12 photos du véhicule.");
            const ici = action === "deposer" ? await position() : SANS_POSITION;
            const perso = kmPerso.trim() ? entier(kmPerso) : null;
            if (kmPerso.trim() && (perso === null || perso > n - trajet.km!)) return T("Les kilomètres personnels dépassent ceux du trajet.");
            if (await faire("deposer", { p_attribution: trajet.id, p_km: n, ...ici, p_domicile: action === "domicile", p_photos: await enListe(photos), p_propre: propre, p_niveaux: niveaux, p_km_perso: perso, p_cles: cles }, T("Véhicule déposé.")) && manque.length)
              await faire("manque_bord", { p_vehicule: v.id, p_manque: manque, p_retour: true }, T("Véhicule déposé. Ce qui manque est signalé à votre responsable."));
          }}
        >
          <Texte nom={T("Kilométrage du compteur")} aide={T("Dernier relevé : {a}", { a: enKmPro(v.km) })} inputMode="numeric" valeur={km} changer={setKm} />
          <PhotoCompteur dernier={v.km} lu={(x) => setKm(String(x))} />
          {v.etat !== "non" && <EtatDesLieux v={v} photos={photos} changer={setPhotos} />}
          <Texte nom={T("Dont kilomètres personnels")} aide={T("Trajets privés pendant ce trajet. Facultatif.")} inputMode="numeric" placeholder={T("Facultatif")} valeur={kmPerso} changer={setKmPerso} />
          <label className="block">
            <span className="block">{T("Où laissez-vous les clés ?")}</span>
            <input list="lieux-cles" maxLength={80} placeholder={T("Facultatif")} value={cles} onChange={(e) => setCles(e.currentTarget.value)} className="mt-1 h-12 w-full rounded-lg border border-gris/60 bg-white px-3" />
            <datalist id="lieux-cles">{LIEUX_CLES.map((x) => <option key={x} value={T(x)} />)}</datalist>
          </label>
          <ControleRetour propre={propre} changerPropre={setPropre} niveaux={niveaux} changerNiveaux={setNiveaux} />
          <VerifBord t={t} vehicule={v.id} manque={manque} changer={setManque} />
          <p className="text-[0.95rem] text-gris">
            {action === "deposer"
              ? T("Votre position est lue une seule fois, pour vérifier que vous êtes au dépôt. Elle n'est pas enregistrée.")
              : T("Votre position n'est pas lue.")}
          </p>
          {action === "deposer" && !trajet.demande && (
            <Bouton style="clair" onClick={() => setAction("demander")}>{T("Je ne peux pas aller au dépôt")}</Bouton>
          )}
        </Formulaire>
      )}

      {action === "demander" && (
        <Formulaire
          bouton={T("Demander la clôture")}
          annuler={fermer}
          envoyer={async () => {
            if (!texte.trim()) return T("Expliquez où se trouve le véhicule.");
            if (await faire("demander_cloture", { p_attribution: trajet.id, p_motif: texte }, T("Demande envoyée."))) fermer();
          }}
        >
          <Texte nom={T("Où est le véhicule, et pourquoi ?")} maxLength={300} valeur={texte} changer={setTexte} />
        </Formulaire>
      )}

      {action === "probleme" && <Probleme v={v} t={t} faire={faire} fermer={fermer} />}
    </article>
  );
}

/** Contrôle technique ou assurance dépassés : à savoir avant de prendre la route. */
function Expire({ v }: { v: Vehicule }) {
  if (v.expire.length === 0) return null;
  return <p className="mt-1 font-semibold text-perte">{T("Expiré : {a}. Prévenez votre responsable avant de rouler.", { a: v.expire.map(S).join(", ") })}</p>;
}

const creneau = (r: Reservation) => T("du {a} au {b}", { a: dateHeure(r.debut), b: dateHeure(r.fin) });

interface Controle {
  etat: Record<string, boolean>; // vrai : ça va ; faux : ça ne va pas
  note: string;
}

/** Contrôle avant le départ : chaque point « Ça va » ou « Problème », en une touche. */
function ControleDepart({ points, valeur, changer }: { points: string[]; valeur: Controle; changer: (c: Controle) => void }) {
  const choix = (x: string, ok: boolean) => changer({ ...valeur, etat: { ...valeur.etat, [x]: ok } });
  const bouton = (actif: boolean, couleur: string) => `min-h-11 rounded-3xl border px-4 font-semibold ${actif ? couleur : "border-gris/60 bg-white"}`;
  return (
    <fieldset className="space-y-2">
      <legend className="font-semibold">{T("Contrôle avant le départ")}</legend>
      {points.map((x) => (
        <div key={x} className="flex flex-wrap items-center justify-between gap-2 border-b border-trait py-1">
          <span className="min-w-0 wrap-anywhere">{x}</span>
          <span className="flex gap-2">
            <button type="button" aria-pressed={valeur.etat[x] === true} onClick={() => choix(x, true)} className={bouton(valeur.etat[x] === true, "border-gain bg-gain text-white")}>{T("Ça va")}</button>
            <button type="button" aria-pressed={valeur.etat[x] === false} onClick={() => choix(x, false)} className={bouton(valeur.etat[x] === false, "border-perte bg-perte text-white")}>{T("Problème")}</button>
          </span>
        </div>
      ))}
      {Object.values(valeur.etat).some((x) => x === false) && (
        <Texte nom={T("Qu'est-ce qui ne va pas ?")} maxLength={300} valeur={valeur.note} changer={(note) => changer({ ...valeur, note })} />
      )}
    </fieldset>
  );
}

function Libre({ v, t, faire }: { v: Vehicule; t: Tableau; faire: PropsPro["faire"] }) {
  const [photos, setPhotos] = useState<PhotosEtat>({});
  const [controle, setControle] = useState<Controle>({ etat: {}, note: "" });
  const [manque, setManque] = useState<string[]>([]);
  const [projet, champProjet, retenir] = useProjet(t);
  const suivante = t.reservations.find((r) => r.vehicule === v.id && r.statut !== "demandee");
  const [ouvert, setOuvert] = useState(false);
  const [hs, setHs] = useState(false);
  const [km, setKm] = useState("");
  return (
    <li className={carte}>
      <div>
        <h3 className="text-lg font-semibold">{nomVehicule(v)}</h3>
        <p className="text-gris">
          {enKmPro(v.km)}
          {v.hauteur && T(", hauteur {a} m", { a: String(v.hauteur).replace(".", ",") })}
        </p>
        <AMettre v={v} />
        <InfosVehicule v={v} faire={faire} />
        {v.lieu && <p className="text-gris">{T("Dernier endroit connu : {a}", { a: S(v.lieu) })}</p>}
        {suivante && (
          <p className={suivante.pour_moi ? "font-semibold text-gain" : "font-semibold"}>
            {suivante.pour_moi ? T("Réservé pour vous") : suivante.nom ? T("Réservé pour {a}", { a: suivante.nom }) : T("Réservé")}, {creneau(suivante)}
          </p>
        )}
        <Expire v={v} />
        <DernierRetour v={v} />
      </div>
      {v.statut === "panne" || v.statut === "hors_service" ? (
        <>
          <p className="font-semibold text-perte">{v.statut === "panne" ? T("En panne. Ne le prenez pas.") : T("Hors service. Ne le prenez pas.")}</p>
          <RaisonHs hs={v.hs} />
        </>
      ) : ouvert ? (
        <Formulaire
          bouton={T("Confirmer la prise")}
          annuler={() => setOuvert(false)}
          envoyer={async () => {
            const n = entier(km);
            if (n === null) return T("Indiquez le kilométrage du compteur.");
            if (manquePhotos(v, photos)) return T("Prenez les 12 photos du véhicule.");
            // Prendre un véhicule reste possible sans position.
            const { p_lat, p_lng } = await position().catch(() => SANS_POSITION);
            const points = t.structure.controle ?? [];
            if (points.some((x) => !(x in controle.etat))) return T("Cochez chaque point du contrôle avant le départ.");
            const p_controle = points.length ? { ok: points.filter((x) => controle.etat[x]), ko: points.filter((x) => !controle.etat[x]), note: controle.note } : null;
            const signale = points.some((x) => !controle.etat[x]) || manque.length > 0;
            if (await faire("prendre", { p_vehicule: v.id, p_km: n, p_lat, p_lng, p_projet: projet, p_photos: await enListe(photos), p_controle }, signale ? T("Véhicule pris. Le problème est signalé à votre responsable.") : T("Véhicule pris. Bonne route."))) {
              retenir();
              if (manque.length) await faire("manque_bord", { p_vehicule: v.id, p_manque: manque, p_retour: false }, T("Véhicule pris. Le problème est signalé à votre responsable."));
            }
          }}
        >
          <Texte nom={T("Kilométrage du compteur")} aide={T("Dernier relevé : {a}", { a: enKmPro(v.km) })} inputMode="numeric" valeur={km} changer={setKm} />
          <PhotoCompteur dernier={v.km} lu={(x) => setKm(String(x))} />
          <Regles texte={t.structure.regles} />
          {(t.structure.controle ?? []).length > 0 && <ControleDepart points={t.structure.controle!} valeur={controle} changer={setControle} />}
          <VerifBord t={t} vehicule={v.id} manque={manque} changer={setManque} />
          {champProjet}
          {v.etat !== "non" && <EtatDesLieux v={v} photos={photos} changer={setPhotos} />}
          <p className="text-[0.95rem] text-gris">{T("Votre position est lue une seule fois, pour noter le dépôt de départ. Elle n'est pas enregistrée.")}</p>
        </Formulaire>
      ) : (
        <>
          {!hs && <Bouton onClick={() => setOuvert(true)}>{T("Prendre ce véhicule")}</Bouton>}
          {hs ? <Probleme v={v} t={t} faire={faire} fermer={() => setHs(false)} horsService /> : <Bouton style="clair" onClick={() => setHs(true)}>{T("Signaler hors service")}</Bouton>}
        </>
      )}
    </li>
  );
}

const COULEURS = ["border-s-perte", "border-s-perte", "border-s-signal", ""];
const ETATS = ["Expiré ou dépassé", "Dans les 7 jours", "Bientôt", ""];

/** Résumé affiché à l'ouverture : le plus urgent, et où aller pour le traiter. */
function ATraiter({ liste, aller }: { liste: Alerte[]; aller: (o: Alerte["onglet"], vue?: string) => void }) {
  const [tout, setTout] = useState(false);
  if (liste.length === 0) return null;
  return (
    <Bloc titre={T("À renouveler ou à traiter")}>
      <ul className="space-y-2">
        {liste.slice(0, tout ? undefined : 4).map((a, i) => (
          <li key={i} className={`rounded-lg border border-trait border-s-8 bg-white px-4 py-2 ${COULEURS[a.niveau]}`}>
            <p>
              <strong className="font-semibold">{S(a.titre)}</strong>{a.qui && `, ${a.qui}`}
            </p>
            <p className={a.niveau < 2 ? "font-semibold text-perte" : "text-gris"}>{a.detail ?? (ETATS[a.niveau] && T(ETATS[a.niveau]))}</p>
            {a.onglet !== "journee" && (
              <button type="button" onClick={() => aller(a.onglet, a.vue)} className="h-11 font-semibold underline underline-offset-4">{T("Voir dans {a}", { a: a.onglet === "suivi" ? T("Suivi") : a.onglet === "flotte" ? T("Flotte") : a.onglet === "devis" ? T("Devis et factures") : T("Gestion") })}</button>
            )}
          </li>
        ))}
      </ul>
      {liste.length > 4 && !tout && <Bouton style="clair" onClick={() => setTout(true)}>{T("Voir les {a} points", { a: liste.length })}</Bouton>}
    </Bloc>
  );
}

/** Les gros boutons du haut : ce qu'on fait le plus souvent, en un toucher. */
function Raccourcis({ t, droit, aller, miens, libres }: PropsPro & { aller: (o: Alerte["onglet"] | "tickets" | "chantiers", vue?: string) => void; miens: number; libres: number }) {
  const aller_a = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const chef = droit("trajets") || droit("equipe");
  const boutons: [string, () => void, string][] = [
    ...(miens ? [[T("Mon véhicule"), () => aller_a("mon-vehicule"), "M5 17h14M6 17l1.5-6h9L18 17M8 17v2M16 17v2M7 11l1-3h8l1 3"] as [string, () => void, string]]
      : libres ? [[T("Prendre un véhicule"), () => aller_a("vehicules"), "M5 17h14M6 17l1.5-6h9L18 17M8 17v2M16 17v2M7 11l1-3h8l1 3"] as [string, () => void, string]] : []),
    ...(affiche(t, "chantiers") && (chef || t.projets.some((x) => x.actif)) ? [[T("Mes chantiers"), () => aller("chantiers"), "M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"] as [string, () => void, string]] : []),
    [T("Noter un plein"), () => aller("tickets"), "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M7 7h5v4H7zM15 12h2a1 1 0 0 1 1 1v4a1.5 1.5 0 0 0 3 0V9l-3-3"],
    ...(droit("comptabilite") && affiche(t, "devis") && !cache(t, "devis") ? [[T("Faire un devis"), () => aller("devis"), "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"] as [string, () => void, string]] : []),
    ...(chef && affiche(t, "missions") ? [[T("Planning de l'équipe"), () => (affiche(t, "chantiers") ? aller("chantiers", "planning") : aller("flotte", "missions")), "M4 6h16M4 12h16M4 18h10"] as [string, () => void, string]] : []),
    ...(!droit("trajets") && !droit("entretien") ? [[T("Écrire au responsable"), () => aller_a("ecrire"), "M4 5h16v11H8l-4 4z"] as [string, () => void, string]] : []),
  ];
  return (
    <section aria-label={T("Raccourcis")} className="grid grid-cols-2 gap-2">
      {boutons.slice(0, 4).map(([nom, faire, trace]) => (
        <button key={nom} type="button" onClick={faire} className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-route bg-white px-2 py-2 text-center font-extrabold text-route">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={trace} /></svg>
          <span className="leading-tight">{nom}</span>
        </button>
      ))}
    </section>
  );
}

export default function MaJournee(p: PropsPro & { aller: (o: Alerte["onglet"] | "tickets" | "chantiers", vue?: string) => void }) {
  const { t, faire } = p;
  const miens = t.vehicules.filter((v) => v.trajet?.membre === t.moi.id);
  const libres = t.vehicules.filter((v) => !v.trajet && !v.loue);
  const [trouves, recherche] = useChercherVehicule(t, libres);

  return (
    <div className="space-y-2.5">
      <RappelSoir t={t} />
      {p.droit("equipe") && <PourBienDemarrer t={t} aller={(o) => p.aller(o as Alerte["onglet"])} />}
      <TourneesDuJour t={t} faire={faire} />
      {p.droit("trajets") && <RappelsDemain t={t} />}
      <DiscussionsALire t={t} aller={(id) => { try { sessionStorage.setItem("fx-chantier-ouvrir", id); } catch {} p.aller("chantiers"); }} />
      <Raccourcis {...p} miens={miens.length} libres={libres.length} />
      {affiche(t, "heures") && <MaJourneeTravail {...p} />}
      <ReleveKm {...p} />
      <MesOutils {...p} />
      <ATraiter liste={alertes(t, p.droit("equipe"))} aller={p.aller} />
      <Recus {...p} />
      {p.droit("trajets") && <DemandesConges t={t} faire={faire} />}
      <MesMissions {...p} />
      <MesCles t={p.t} faire={p.faire} />
      {/* Le stock pour l'équipe : prendre une pièce, ranger, transférer, compter sa camionnette. */}
      {!(p.droit("equipe") || p.droit("trajets") || p.droit("entretien") || p.droit("comptabilite")) && affiche(t, "stock") && (t.logistique?.lieux ?? []).length > 0 && <Logistique {...p} />}

      {t.vehicules.length > 0 && <MesReservations {...p} />}
      {miens.length > 0 && (
        <div id="mon-vehicule" className="scroll-mt-4">
        <Bloc titre={miens.length === 1 ? T("Votre véhicule") : T("Vos véhicules")}>
          {miens.map((v) => (
            <EnCours key={v.id} v={v} {...p} />
          ))}
        </Bloc>
        </div>
      )}
      <div id="vehicules" className="scroll-mt-4">
      <Bloc titre={T("Véhicules disponibles")} range nombre={libres.length} ouvert={miens.length === 0}>
        {recherche}
        {libres.length === 0 ? (
          <p>
            {t.vehicules.length === 0
              ? (p.droit("equipe") ? T("Aucun véhicule pour le moment. Ajoutez votre véhicule dans Gestion, « Véhicules ».") : T("Aucun véhicule n'est enregistré. Le responsable peut en ajouter dans l'onglet Gestion."))
              : T("Tous les véhicules sont pris.")}
          </p>
        ) : (
          <ul className="space-y-3">
            {trouves.map((v) => (
              <Libre key={v.id} v={v} t={t} faire={faire} />
            ))}
          </ul>
        )}
      </Bloc>
      </div>
      {!p.droit("trajets") && !p.droit("entretien") && <div id="ecrire" className="scroll-mt-4"><Envoyer {...p} /></div>}
      {/* Bilans et outils secondaires, rangés en bas. */}
      <h2 className="px-1 pt-3 text-base font-extrabold text-gris">{T("Bilans et autres outils")}</h2>
      {(p.droit("trajets") || p.droit("comptabilite")) && <BilanSemaine {...p} />}
      {p.droit("trajets") && t.vehicules.length > 0 && <Bloc titre={T("Le point du jour")} range><Resume t={t} /></Bloc>}
      {t.moi.role !== "patron" && <MesConges t={t} faire={faire} />}
      {t.moi.role !== "patron" && <PapiersEquipe t={t} />}
      <Annuaire {...p} />
      {t.vehicules.length > 0 && <Questions {...p} />}
    </div>
  );
}
