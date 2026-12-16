"use client";

import { useState } from "react";
import { Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, maintenantLocal, nomVehicule, Texte } from "@/components/pro/ui";
import { base, type PropsPro, type Vehicule } from "@/lib/pro";

const EVENEMENTS: Record<string, string> = {
  prise: "a pris",
  attribution: "a reçu",
  pause: "en pause avec",
  reprise: "a repris",
  depot: "a déposé",
  cloture: "trajet clôturé,",
  demande: "demande la clôture de",
};

function Ligne({ v, t, faire }: { v: Vehicule } & PropsPro) {
  const [ouvert, setOuvert] = useState(false);
  const [km, setKm] = useState("");
  const [motif, setMotif] = useState("");
  const [membre, setMembre] = useState("");
  const tr = v.trajet;
  const etat = !tr ? "Disponible" : tr.pause ? `${tr.nom}, en pause` : tr.nom;
  return (
    <li className={`${carte} ${tr?.demande ? "border-l-8 border-l-signal" : ""}`}>
      <div>
        <h3 className="text-lg font-semibold">{nomVehicule(v)}</h3>
        <p className={tr ? "font-semibold" : "text-gain"}>{etat}</p>
        <p className="text-gris">{tr ? `Depuis ${dateHeure(tr.debut!)}` : enKmPro(v.km)}</p>
        {tr?.demande && <p className="mt-1">Demande de clôture : {tr.motif || "sans motif"}</p>}
      </div>
      {!ouvert ? (
        <Bouton style={tr?.demande ? "fort" : "clair"} onClick={() => setOuvert(true)}>
          {tr ? "Clôturer à distance" : "Attribuer à quelqu'un"}
        </Bouton>
      ) : (
        <Formulaire
          bouton={tr ? "Clôturer le trajet" : "Attribuer le véhicule"}
          annuler={() => setOuvert(false)}
          envoyer={async () => {
            const n = entier(km);
            if (n === null) return "Indiquez le kilométrage.";
            if (!tr && !membre) return "Choisissez la personne.";
            const ok = tr
              ? await faire("cloturer", { p_attribution: tr.id, p_km: n, p_motif: motif }, "Trajet clôturé.")
              : await faire("attribuer", { p_vehicule: v.id, p_membre: membre, p_km: n }, "Véhicule attribué.");
            if (ok) setOuvert(false);
          }}
        >
          {!tr && <Choix nom="Conducteur" valeur={membre} changer={setMembre} vide="Choisir" options={t.membres.map((m) => [m.id, m.nom])} />}
          <Texte nom="Kilométrage" aide={`Dernier relevé : ${enKmPro(v.km)}`} inputMode="numeric" valeur={km} changer={setKm} />
          {tr && <Texte nom="Motif (facultatif)" maxLength={300} valeur={motif} changer={setMotif} />}
        </Formulaire>
      )}
    </li>
  );
}

interface Conduite {
  nom: string;
  debut: string;
  fin: string | null;
  km_debut: number;
  km_fin: number | null;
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
  const [resultat, setResultat] = useState<Conduite | null | undefined>(undefined);
  return (
    <Bloc titre="Qui conduisait ?">
      <p>
        Pour une amende : choisissez le véhicule, puis la date et l'heure inscrites sur l'avis. Une société a 45 jours pour
        désigner le conducteur sur antai.gouv.fr.
      </p>
      <div className={carte}>
        <Formulaire
          bouton="Chercher le conducteur"
          envoyer={async () => {
            setResultat(undefined);
            if (!vehicule || !quand) return "Choisissez le véhicule, la date et l'heure.";
            setResultat(await base<Conduite | null>("qui_conduisait", { p_vehicule: vehicule, p_quand: new Date(quand).toISOString() }));
          }}
        >
          <Choix nom="Véhicule" valeur={vehicule} changer={setVehicule} vide="Choisir" options={t.vehicules.map((v) => [v.id, nomVehicule(v)])} />
          <Texte nom="Date et heure" type="datetime-local" max={maintenantLocal()} valeur={quand} changer={setQuand} />
        </Formulaire>
        <div role="status">
          {resultat === null && <p className="font-semibold">Personne n'avait pris ce véhicule à ce moment-là.</p>}
          {resultat && (
            <p>
              <strong className="block text-2xl font-extrabold">{resultat.nom}</strong>
              Du {dateHeure(resultat.debut)} {resultat.fin ? `au ${dateHeure(resultat.fin)}` : "à maintenant"}, {enKmPro(resultat.km_debut)}
              {resultat.km_fin !== null && ` à ${enKmPro(resultat.km_fin)}`}
            </p>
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
    <Bloc titre="Historique">
      <p>Chaque action garde son auteur et son heure. Personne ne peut la modifier. Elle est effacée au bout de 12 mois.</p>
      {lignes && lignes.length > 0 && (
        <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
          {lignes.map((e) => (
            <li key={e.id} className="px-4 py-3">
              <p>
                <strong className="font-semibold">{e.nom}</strong> {EVENEMENTS[e.type] ?? e.type} <strong className="font-semibold">{e.plaque}</strong>
              </p>
              <p className="text-sm text-gris">
                {[dateHeure(e.quand), e.detail, e.auteur !== e.nom && `par ${e.auteur}`].filter(Boolean).join(", ")}
              </p>
            </li>
          ))}
        </ul>
      )}
      {lignes?.length === 0 && <p>Aucun trajet pour le moment.</p>}
      {!fini && (
        <Formulaire
          bouton={lignes ? "Voir la suite" : "Afficher l'historique"}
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
  const liste = [...p.t.vehicules].sort((a, b) => ordre(a) - ordre(b));
  return (
    <div className="space-y-7">
      <Bloc titre="Où en sont les véhicules">
        {liste.length === 0 && <p>Ajoutez vos véhicules dans l'onglet Gestion.</p>}
        <ul className="space-y-3">
          {liste.map((v) => (
            // La clé change avec le trajet : le formulaire repart à zéro.
            <Ligne key={v.id + (v.trajet?.id ?? "")} v={v} {...p} />
          ))}
        </ul>
      </Bloc>
      <QuiConduisait {...p} />
      <Historique {...p} />
    </div>
  );
}
