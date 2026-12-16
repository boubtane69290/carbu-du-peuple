"use client";

import { type FormEvent, Fragment, useEffect, useRef, useState } from "react";
import Annonce, { annonceApres } from "@/components/Annonce";
import type { Brouillon } from "@/components/Carnet";
import CarteStation from "@/components/CarteStation";
import ChoixCarburant, { nomCarburant } from "@/components/ChoixCarburant";
import ListeBornes, { ChoixPuissance } from "@/components/ListeBornes";
import { joliNom } from "@/lib/format";
import { arrondi, chercherVille, type Commune, demanderPosition, lireReponse } from "@/lib/lieux";
import { useStocke } from "@/lib/stockage";
import type { Carburant, ReponseBornes, ReponseTrajet } from "@/lib/types";

const AUCUN: string[] = [];
const ECARTS = [1, 2, 5, 10];

interface Point {
  lat: number;
  lng: number;
  nom: string;
}

const nomCommune = (c: Commune) => (c.departement ? `${c.nom} (${c.departement.nom})` : c.nom);
const versPoint = (c: Commune): Point => ({
  lat: c.centre!.coordinates[1],
  lng: c.centre!.coordinates[0],
  nom: c.nom,
});

/** Champ ville avec propositions pendant la frappe. */
function ChampVille({ id, nom, aide, texte, ecrire, choisir }: { id: string; nom: string; aide: string; texte: string; ecrire: (t: string) => void; choisir: (c: Commune) => void }) {
  const [propositions, setPropositions] = useState<Commune[]>([]);
  const demande = useRef(0);
  const minuterie = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function fermer() {
    demande.current++;
    clearTimeout(minuterie.current);
    setPropositions([]);
  }

  function changer(t: string) {
    ecrire(t);
    clearTimeout(minuterie.current);
    const n = ++demande.current;
    if (t.trim().length < 2) return setPropositions([]);
    minuterie.current = setTimeout(() => {
      chercherVille(t.trim())
        .then((v) => n === demande.current && setPropositions(v))
        .catch(() => {}); // sans propositions, la validation du formulaire cherchera la ville
    }, 250);
  }

  return (
    <div
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) fermer();
      }}
    >
      <label htmlFor={id} className="block text-white">
        {nom}
      </label>
      <input
        id={id}
        value={texte}
        onChange={(e) => changer(e.currentTarget.value)}
        placeholder={aide}
        autoComplete="off"
        enterKeyHint="search"
        className="mt-1 h-12 w-full rounded-lg bg-white px-3 text-lg text-asphalte placeholder:text-gris"
      />
      {propositions.length > 0 && (
        <ul aria-label={`Villes proposées pour ${nom.toLowerCase()}`} className="mt-1 rounded-lg bg-white p-1 text-asphalte">
          {propositions.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                // Garde le focus : sinon la liste se ferme avant l'appui.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  fermer();
                  choisir(c);
                }}
                className="min-h-11 w-full rounded px-2 text-left active:bg-brume"
              >
                {nomCommune(c)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function duree(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, "0")}`;
}

function ChoixEcart({ valeur, changer }: { valeur: number; changer: (km: number) => void }) {
  return (
    <label className="flex items-center gap-2">
      Écart
      <select value={valeur} onChange={(e) => changer(Number(e.currentTarget.value))} className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold">
        {ECARTS.map((k) => (
          <option key={k} value={k}>
            {k} km
          </option>
        ))}
      </select>
    </label>
  );
}

export default function Trajet({ noterPlein }: { noterPlein: (b: Brouillon) => void }) {
  const [carburant, setCarburant] = useStocke<Carburant>("carburant", "Gazole");
  const [electrique, setElectrique] = useStocke<boolean>("electrique", false);
  const [puissance, setPuissance] = useStocke<number>("puissance", 0);
  const [favoris, setFavoris] = useStocke<string[]>("favoris", AUCUN);
  const [ecart, setEcart] = useStocke<number>("ecart", 2);
  const [texteDe, setTexteDe] = useState("");
  const [texteVers, setTexteVers] = useState("");
  const [choixDe, setChoixDe] = useState<Commune | null>(null);
  const [choixVers, setChoixVers] = useState<Commune | null>(null);
  const [trajet, setTrajet] = useState<{ de: Point; vers: Point } | null>(null);
  const [resultat, setResultat] = useState<ReponseTrajet | null>(null);
  const [bornes, setBornes] = useState<ReponseBornes | null>(null);
  const [tri, setTri] = useState<"prix" | "route">("prix");
  const [attente, setAttente] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const derniere = useRef(0);

  async function lancer(message: string, action: (aJour: () => boolean) => Promise<void>) {
    const n = ++derniere.current;
    const aJour = () => n === derniere.current;
    setAttente(message);
    setErreur(null);
    try {
      await action(aJour);
    } catch (e) {
      if (aJour()) {
        setResultat(null);
        setBornes(null);
        setErreur(e instanceof Error && e.message ? e.message : "La recherche a échoué. Réessayez.");
      }
    } finally {
      if (aJour()) setAttente(null);
    }
  }

  async function chercher(t: { de: Point; vers: Point }, km: number, aJour: () => boolean, kw = puissance) {
    const q = new URLSearchParams({
      de: `${t.de.lat},${t.de.lng}`,
      vers: `${t.vers.lat},${t.vers.lng}`,
      ecart: String(km),
    });
    if (electrique) {
      q.set("puissance", String(Math.max(50, kw)));
      const rep = await lireReponse<ReponseBornes>(`/api/bornes?${q}`);
      if (aJour()) {
        setBornes(rep);
        setResultat(null);
      }
      return;
    }
    q.set("carburant", carburant);
    const rep = await lireReponse<ReponseTrajet>(`/api/trajet?${q}`);
    if (aJour()) {
      setResultat(rep);
      setBornes(null);
    }
  }

  const recharger = (km = ecart, kw = puissance) => {
    if (trajet) lancer("Recherche sur votre trajet…", (aJour) => chercher(trajet, km, aJour, kw));
  };

  // Le carburant est partagé avec la recherche autour de moi.
  useEffect(() => {
    recharger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carburant, electrique]);

  async function resoudre(texte: string, choix: Commune | null): Promise<Point> {
    if (choix) return versPoint(choix);
    let villes: Commune[];
    try {
      villes = await chercherVille(texte);
    } catch {
      throw new Error("La recherche de ville ne répond pas. Réessayez dans une minute.");
    }
    if (villes.length === 0) throw new Error(`Aucune ville trouvée pour « ${texte} ». Vérifiez l'orthographe.`);
    return versPoint(villes[0]);
  }

  function soumettre(e: FormEvent) {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    const de = texteDe.trim();
    const vers = texteVers.trim();
    if (!vers) {
      derniere.current++;
      setAttente(null);
      return setErreur("Écrivez votre ville d'arrivée.");
    }
    lancer(de ? "Recherche sur votre trajet…" : "Recherche de votre position…", async (aJour) => {
      setTrajet(null);
      const arrivee = await resoudre(vers, choixVers);
      let depart: Point;
      if (de) depart = await resoudre(de, choixDe);
      else {
        const { coords } = await demanderPosition("écrivez votre ville de départ");
        depart = { lat: arrondi(coords.latitude), lng: arrondi(coords.longitude), nom: "votre position" };
      }
      if (!aJour()) return;
      if (depart.lat === arrivee.lat && depart.lng === arrivee.lng) {
        throw new Error("Le départ et l'arrivée sont au même endroit.");
      }
      const t = { de: depart, vers: arrivee };
      setTrajet(t);
      setAttente("Recherche sur votre trajet…");
      await chercher(t, ecart, aJour);
    });
  }

  const liste = resultat
    ? tri === "route"
      ? [...resultat.stations].sort((a, b) => a.kmTrajet - b.kmTrajet)
      : resultat.stations
    : [];

  return (
    <>
      <section aria-label="Votre trajet" className="space-y-4 bg-route px-4 pb-5">
        <ChoixCarburant groupe="carburant-trajet" valeur={electrique ? "Electrique" : carburant} changer={(e) => {
            setElectrique(e === "Electrique");
            if (e !== "Electrique") setCarburant(e);
          }}
        />
        <form onSubmit={soumettre} className="space-y-3">
          <ChampVille
            id="depart"
            nom="Départ"
            aide="Ma position actuelle"
            texte={texteDe}
            ecrire={(t) => {
              setTexteDe(t);
              setChoixDe(null);
            }}
            choisir={(c) => {
              setTexteDe(c.nom);
              setChoixDe(c);
            }}
          />
          <ChampVille
            id="arrivee"
            nom="Arrivée"
            aide="Ville ou code postal"
            texte={texteVers}
            ecrire={(t) => {
              setTexteVers(t);
              setChoixVers(null);
            }}
            choisir={(c) => {
              setTexteVers(c.nom);
              setChoixVers(c);
            }}
          />
          <button type="submit" className="h-14 w-full rounded-lg bg-signal text-lg font-extrabold text-asphalte active:brightness-95">
            Trouver sur mon trajet
          </button>
        </form>
      </section>

      <div className="space-y-3 px-3 py-4" aria-busy={attente !== null}>
        <p role="status" className={attente ? "px-1 py-6 text-center text-lg" : "sr-only"}>
          {attente}
        </p>

        {erreur && (
          <div role="alert" className="rounded-lg border-l-8 border-perte bg-white p-4">
            <p>{erreur}</p>
            {trajet && (
              <button type="button" onClick={() => recharger()} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
                Réessayer
              </button>
            )}
          </div>
        )}

        {!attente && !erreur && !resultat && !bornes && (
          <div className="px-1 py-2">
            <h2 className="text-xl font-extrabold">Où allez-vous ?</h2>
            <p className="mt-1 max-w-prose">
              Écrivez votre arrivée.{" "}
              {electrique
                ? "Vous verrez les bornes rapides (50 kW et plus) le long de la route, avec l'endroit où vous les croiserez."
                : "Vous verrez les stations les moins chères le long de la route, avec l'endroit où vous les croiserez."}
            </p>
          </div>
        )}

        {!attente && bornes?.trajet && trajet && (
          <>
            <div className="px-1">
              <h2 className="text-xl leading-snug font-extrabold">
                Bornes rapides entre {trajet.de.nom} et {trajet.vers.nom}
              </h2>
              <p>
                {bornes.trajet.distanceKm} km, environ {duree(bornes.trajet.dureeMin)} sans les bouchons ni la recharge
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <ChoixEcart valeur={ecart} changer={(km) => { setEcart(km); recharger(km); }} />
                <ChoixPuissance minimum={50} valeur={puissance} changer={(kw) => { setPuissance(kw); recharger(ecart, kw); }} />
              </div>
            </div>
            {bornes.bornes.length === 0 ? (
              <p className="rounded-lg bg-white p-4">Aucune borne rapide à moins de {bornes.rayonKm} km de cette route. Choisissez un écart plus grand.</p>
            ) : (
              <ListeBornes r={bornes} vers={trajet.vers} />
            )}
          </>
        )}

        {!attente && resultat && trajet && (
          <>
            <div className="px-1">
              <h2 className="text-xl leading-snug font-extrabold">
                {nomCarburant(resultat.carburant)} entre {trajet.de.nom} et {trajet.vers.nom}
              </h2>
              <p>
                {resultat.distanceKm} km, environ {duree(resultat.dureeMin)} sans les bouchons
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <ChoixEcart valeur={ecart} changer={(km) => { setEcart(km); recharger(km); }} />
                <label className="flex items-center gap-2">
                  Trier par
                  <select value={tri} onChange={(e) => setTri(e.currentTarget.value as "prix" | "route")} className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold">
                    <option value="prix">prix</option>
                    <option value="route">ordre du trajet</option>
                  </select>
                </label>
              </div>
              {resultat.perime && <p className="mt-2 text-perte">Le site officiel ne répond pas : ces prix ne sont pas à jour.</p>}
              {resultat.total > resultat.stations.length && (
                <p className="mt-2 text-gris">
                  {resultat.total} stations trouvées. Voici les {resultat.stations.length} moins chères.
                </p>
              )}
            </div>

            {liste.length === 0 && (
              <p className="rounded-lg bg-white p-4">
                Aucune station ne vend de {nomCarburant(resultat.carburant)} à moins de {resultat.ecartKm} km de cette route.
                {resultat.ecartKm < 10 && " Choisissez un écart plus grand."}
              </p>
            )}

            <ul className="space-y-3">
              {liste.map((s, i) => (
                <Fragment key={s.id}>
                  <li>
                    <CarteStation
                      station={s}
                      trajet={{ km: s.kmTrajet, vers: trajet.vers }}
                      favori={favoris.includes(s.id)}
                      basculerFavori={() =>
                        setFavoris(favoris.includes(s.id) ? favoris.filter((f) => f !== s.id) : [...favoris, s.id].slice(-50))
                      }
                      noterPlein={() => noterPlein({ prix: s.prix, lieu: [s.enseigne, joliNom(s.ville)].filter(Boolean).join(", ") })}
                    />
                  </li>
                  {annonceApres(i) && (
                    <li>
                      <Annonce index={i} />
                    </li>
                  )}
                </Fragment>
              ))}
            </ul>
            {liste.length > 0 && (
              <p className="px-1 text-sm text-gris">
                Itinéraire : IGN, Géoplateforme. L'écart est mesuré à vol d'oiseau depuis la route : le vrai détour peut être
                plus long, surtout depuis une autoroute. Prix : prix-carburants.gouv.fr. Enseignes : Chiffrex, d'après
                OpenStreetMap. Le prix affiché à la pompe fait foi.
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
