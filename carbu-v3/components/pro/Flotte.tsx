"use client";

import { affiche } from "@/lib/pro";
import { PlanMissions } from "@/components/pro/Missions";
import Locations from "@/components/pro/Locations";
import InfosVehicule from "@/components/pro/InfosVehicule";
import Partager from "@/components/Partager";
import { useState } from "react";
import Etats from "@/components/pro/Etats";
import Journal from "@/components/pro/Journal";
import Absences from "@/components/pro/Absences";
import Planning from "@/components/pro/Planning";
import { AMettre, Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, maintenantLocal, nomVehicule, PartagerVehicule, Plus, SousOnglets, Texte, RaisonHs } from "@/components/pro/ui";
import { useChercherVehicule } from "@/components/pro/ChercherVehicule";
import Usage from "@/components/pro/Usage";
import { EVENEMENTS } from "@/lib/export-pro";
import { etatVehicule } from "@/lib/parc";
import { STATUTS, TYPES } from "@/lib/pro";
import { base, type PropsPro, type Vehicule } from "@/lib/pro";
import { locale, serveur as S, t as T } from "@/lib/langue";

function Ligne({ v, t, faire }: { v: Vehicule } & PropsPro) {
  const [ouvert, setOuvert] = useState(false);
  const [km, setKm] = useState("");
  const [motif, setMotif] = useState("");
  const [membre, setMembre] = useState("");
  const tr = v.trajet;
  const pastille = etatVehicule(v, t);
  const etat = !tr ? T("Disponible") : tr.pause ? T("{a}, en pause", { a: tr.nom }) : tr.nom;
  return (
    <li className={`${carte} ${tr?.demande ? "border-s-8 border-s-signal" : ""}`}>
      <div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold">{nomVehicule(v)}</h3>
          <span className={`shrink-0 rounded-full px-3 py-0.5 text-sm font-semibold ${pastille.couleur}`}>{T(pastille.nom)}</span>
        </div>
        {tr && <p className="font-semibold">{etat}</p>}
        {v.loue && <p className="font-semibold">{T("Chez {a} jusqu'au {b}", { a: v.loue.client ?? T("un client"), b: dateHeure(v.loue.fin) || "" })}</p>}
        <p className="text-gris">
          {tr
            ? [T("Depuis {a}", { a: dateHeure(tr.debut!) }), t.projets.find((x) => x.id === tr.projet)?.nom].filter(Boolean).join(", ")
            : [enKmPro(v.km), v.lieu && T("rendu {a} : {b}", { a: dateHeure(v.lieu_le!), b: S(v.lieu) })].filter(Boolean).join(", ")}
        </p>
        <AMettre v={v} />
        <InfosVehicule v={v} faire={faire} />
        <RaisonHs hs={v.hs} />
        {v.note && <p className="whitespace-pre-line">{v.note}</p>}
        {v.expire.length > 0 && <p className="font-semibold text-perte">{T("Expiré : {a}", { a: v.expire.map(S).join(", ") })}</p>}
        {tr?.demande && <p className="mt-1">{T("Demande de clôture : {a}", { a: tr.motif || T("sans motif") })}</p>}
      </div>
      {!ouvert ? (
        <Bouton style={tr?.demande ? "fort" : "clair"} onClick={() => setOuvert(true)}>
          {tr ? T("Clôturer à distance") : T("Attribuer à quelqu'un")}
        </Bouton>
      ) : (
        <Formulaire
          bouton={tr ? T("Clôturer le trajet") : T("Attribuer le véhicule")}
          annuler={() => setOuvert(false)}
          envoyer={async () => {
            const n = entier(km);
            if (n === null) return T("Indiquez le kilométrage.");
            if (!tr && !membre) return T("Choisissez la personne.");
            const ok = tr
              ? await faire("cloturer", { p_attribution: tr.id, p_km: n, p_motif: motif }, T("Trajet clôturé."))
              : await faire("attribuer", { p_vehicule: v.id, p_membre: membre, p_km: n }, T("Véhicule attribué."));
            if (ok) setOuvert(false);
          }}
        >
          {!tr && <Choix nom={T("Conducteur")} valeur={membre} changer={setMembre} vide={T("Choisir")} options={t.membres.map((m) => [m.id, m.nom])} />}
          <Texte nom={T("Kilométrage")} aide={T("Dernier relevé : {a}", { a: enKmPro(v.km) })} inputMode="numeric" valeur={km} changer={setKm} />
          {tr && <Texte nom={T("Motif (facultatif)")} maxLength={300} valeur={motif} changer={setMotif} />}
        </Formulaire>
      )}
      <Plus>
        {!tr && <Choix nom={T("Statut")} valeur={v.statut} changer={(s) => faire("statut", { p_vehicule: v.id, p_statut: s }, T("Statut changé."))} options={Object.entries(STATUTS)} />}
        <PartagerVehicule v={v} />
        {tr && <Partager nom={T("Partager où il en est")} texte={() => [nomVehicule(v), etat, T("Depuis {a}", { a: dateHeure(tr.debut!) })]} />}
      </Plus>
    </li>
  );
}

interface Conduite {
  nom: string;
  debut: string;
  fin: string | null;
  km_debut: number;
  km_fin: number | null;
  locataire?: boolean; // véhicule loué : c'est le client qu'il faut désigner
  adresse?: string;
  telephone?: string;
  permis?: string;
  contrat?: number;
}
interface Evenement {
  id: number;
  type: string;
  quand: string;
  plaque: string;
  nom: string;
  auteur: string;
  detail: string;
}

function QuiConduisait({ t }: PropsPro) {
  const [vehicule, setVehicule] = useState("");
  const [quand, setQuand] = useState("");
  const [copie, setCopie] = useState(false);
  const [resultat, setResultat] = useState<Conduite | null | undefined>(undefined);
  return (
    <Bloc titre={T("Qui conduisait ?")} range>
      <p>{T("Pour une amende : choisissez le véhicule, puis la date et l'heure inscrites sur l'avis. Une société a 45 jours pour désigner le conducteur sur antai.gouv.fr.")}</p>
      <div className={carte}>
        <Formulaire
          bouton={T("Chercher le conducteur")}
          envoyer={async () => {
            setResultat(undefined);
            setCopie(false);
            if (!vehicule || !quand) return T("Choisissez le véhicule, la date et l'heure.");
            setResultat(await base<Conduite | null>("qui_conduisait", { p_vehicule: vehicule, p_quand: new Date(quand).toISOString() }));
          }}
        >
          <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={t.vehicules.map((v) => [v.id, nomVehicule(v)])} />
          <Texte nom={T("Date et heure")} type="datetime-local" max={maintenantLocal()} valeur={quand} changer={setQuand} />
        </Formulaire>
        <div role="status">
          {resultat === null && <p className="font-semibold">{T("Personne n'avait pris ce véhicule à ce moment-là.")}</p>}
          {resultat && (
            <p>
              {resultat.locataire && <span className="block font-semibold">{T("Loué à un client, contrat n° {a}", { a: resultat.contrat ?? "" })}</span>}
              <strong className="block text-2xl font-extrabold">{resultat.nom}</strong>
              {resultat.adresse && <span className="block">{resultat.adresse}</span>}
              {resultat.fin ? T("Du {a} au {b}", { a: dateHeure(resultat.debut), b: dateHeure(resultat.fin) }) : T("Depuis {a}", { a: dateHeure(resultat.debut) })}, {enKmPro(resultat.km_debut)}
              {resultat.km_fin !== null && ` – ${enKmPro(resultat.km_fin)}`}
            </p>
          )}
          {resultat && (
            <div className="mt-2 space-y-2">
              <a className="flex min-h-12 items-center justify-center rounded-lg bg-asphalte px-4 font-semibold text-white" href="https://www.antai.gouv.fr" target="_blank" rel="noopener noreferrer">{T("Désigner sur antai.gouv.fr")}</a>
              <Bouton
                style="clair"
                onClick={() =>
                  navigator.clipboard
                    ?.writeText(resultat.locataire
                      ? `Désignation du locataire\nLocataire : ${resultat.nom}\nAdresse : ${resultat.adresse || "à compléter"}\nPermis : ${resultat.permis || "à compléter"}\nContrat de location n° ${resultat.contrat}\nVéhicule : ${t.vehicules.find((v) => v.id === vehicule)?.plaque}\nInfraction : ${new Date(quand).toLocaleString(locale())}\nLoueur : ${t.structure.nom}`
                      : `Désignation du conducteur\nConducteur : ${resultat.nom}\nVéhicule : ${t.vehicules.find((v) => v.id === vehicule)?.plaque}\nInfraction : ${new Date(quand).toLocaleString(locale())}\nEntreprise : ${t.structure.nom}\nÀ compléter avec la personne : adresse, date de naissance, numéro de permis.`)
                    .then(() => setCopie(true), () => {})
                }
              >
                {copie ? T("Copié") : T("Copier les informations")}
              </Bouton>
              <p className="text-sm text-gris">{T("La désignation se fait sur le site officiel, avec le numéro de l'avis. Elle ne se fait pas par email.")}</p>
            </div>
          )}
        </div>
      </div>
    </Bloc>
  );
}

function Historique({ t }: PropsPro) {
  const [lignes, setLignes] = useState<Evenement[] | null>(null);
  const [fini, setFini] = useState(false);
  return (
    <Bloc titre={T("Historique")} range>
      <p>{T("Chaque action garde son auteur et son heure. Personne ne peut la modifier. Elle est effacée au bout de 12 mois.")}</p>
      {lignes && lignes.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {lignes.map((e) => (
            <li key={e.id} className="px-4 py-3">
              <p>
                <strong className="font-semibold">{e.nom}</strong> {EVENEMENTS[e.type]?.[0] ?? e.type} <strong className="font-semibold">{e.plaque}</strong>
              </p>
              <p className="text-sm text-gris">
                {[dateHeure(e.quand), e.detail, e.auteur !== e.nom && T("par {a}", { a: e.auteur })].filter(Boolean).join(", ")}
              </p>
            </li>
          ))}
        </ul>
      )}
      {lignes?.length === 0 && <p>{T("Aucun trajet pour le moment.")}</p>}
      {!fini && (
        <Formulaire
          bouton={lignes ? T("Voir la suite") : T("Afficher l'historique")}
          envoyer={async () => {
            const suite = await base<Evenement[]>("historique", { p_structure: t.structure.id, p_vehicule: null, p_avant: lignes?.at(-1)?.id ?? null });
            setLignes([...(lignes ?? []), ...suite]);
            setFini(suite.length < 50);
          }}
        >
          {null}
        </Formulaire>
      )}
    </Bloc>
  );
}

export default function Flotte(p: PropsPro) {
  const ordre = (v: Vehicule) => (v.trajet?.demande ? 0 : v.trajet ? 1 : 2);
  const [vue, setVue] = useState<"vehicules" | "planning" | "etats" | "historique" | "missions" | "locations" | "usage">(() => {
    // « Voir dans Flotte » depuis une alerte de location ouvre directement les locations.
    try {
      const v = sessionStorage.getItem("fx-flotte-vue");
      sessionStorage.removeItem("fx-flotte-vue");
      if (v === "locations" || v === "planning") return v;
    } catch {}
    return "vehicules";
  });
  const [filtre, setFiltre] = useState("");
  const { t } = p;
  const distincts = (f: (v: Vehicule) => string) => [...new Set(t.vehicules.map(f))].sort();
  const filtres: [string, string][] = [
    ...distincts((v) => etatVehicule(v, t).nom).map((x): [string, string] => [`etat:${x}`, T(x)]),
    ...t.depots.filter((d) => t.vehicules.some((v) => v.depot === d.id)).map((d): [string, string] => [`depot:${d.id}`, T("Dépôt {a}", { a: d.nom })]),
    ...distincts((v) => v.type).map((x): [string, string] => [`type:${x}`, TYPES[x]]),
    ...[...new Set(t.vehicules.flatMap((v) => [v.carburant, v.carburant2 ?? ""]))].filter(Boolean).map((x): [string, string] => [`carburant:${x}`, S(x)]),
  ];
  const garde = (v: Vehicule) => !filtre || [`etat:${etatVehicule(v, t).nom}`, `depot:${v.depot}`, `type:${v.type}`, `carburant:${v.carburant}`, `carburant:${v.carburant2}`].includes(filtre);
  const [trouves, recherche] = useChercherVehicule(t, t.vehicules);
  const liste = trouves.filter(garde).sort((a, b) => ordre(a) - ordre(b));
  return (
    <div className="space-y-2.5">
      <SousOnglets nom={T("Flotte")} valeur={vue} changer={setVue} choix={[["vehicules", T("Véhicules")], ["planning", T("Planning des véhicules")], ["etats", T("État des lieux")], ["historique", T("Historique")], ...(affiche(t, "missions") || vue === "missions" ? [["missions", T("Planning de l'équipe")] as ["missions", string]] : []), ...(t.structure.secteur !== "Famille" || (t.locations ?? []).length > 0 ? [["locations", T("Locations")] as ["locations", string]] : []), ["usage", T("Coûts et usage")]]} />
      {vue === "missions" && <PlanMissions {...p} />}
      {vue === "locations" && <Locations {...p} />}
      {vue === "vehicules" && (
      <Bloc titre={T("Où en sont les véhicules")}>
        {recherche}
        {t.vehicules.length > 3 && <Choix nom={T("Afficher")} valeur={filtre} changer={setFiltre} vide={T("Tous les véhicules")} options={filtres} />}
        {t.vehicules.length === 0 && <p>{T("Ajoutez vos véhicules dans l'onglet Gestion.")}</p>}
        <ul className="space-y-3">
          {liste.map((v) => (
            // La clé change avec le trajet : le formulaire repart à zéro.
            <Ligne key={v.id + (v.trajet?.id ?? "")} v={v} {...p} />
          ))}
        </ul>
      </Bloc>
      )}
      {vue === "planning" && (
        <>
          <Planning {...p} />
          <Absences {...p} />
        </>
      )}
      {vue === "usage" && <Usage {...p} />}
      {vue === "etats" && <Etats {...p} />}
      {vue === "historique" && (
        <>
          <QuiConduisait {...p} />
          <Journal {...p} />
          <Historique {...p} />
        </>
      )}
    </div>
  );
}
