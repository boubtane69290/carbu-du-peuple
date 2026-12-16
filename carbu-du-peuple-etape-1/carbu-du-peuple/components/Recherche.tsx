"use client";

import { type FormEvent, Fragment, useMemo, useRef, useState } from "react";
import Annonce, { annonceApres } from "@/components/Annonce";
import type { Brouillon } from "@/components/Carnet";
import CarteStation from "@/components/CarteStation";
import ChoixCarburant, { nomCarburant } from "@/components/ChoixCarburant";
import { economieNette, type Vehicule } from "@/lib/economie";
import { deVille, enDecimal, joliNom, lireNombre } from "@/lib/format";
import { useStocke } from "@/lib/stockage";
import type { Carburant, Centre, ReponseStations, StationResultat } from "@/lib/types";

const VEHICULE: Vehicule = { reservoir: 50, conso: 6 };
const AUCUN: string[] = [];
const RAYONS = [5, 10, 20, 50];

type Lieu = { type: "gps" | "ville"; lat: number; lng: number; nom: string } | { type: "cp"; cp: string };
type Tri = "prix" | "economie" | "distance";

interface Commune {
  code: string;
  nom: string;
  departement?: { nom: string };
  centre?: { coordinates: [number, number] };
}

async function appeler(lieu: Lieu, carburant: Carburant, rayon: number): Promise<ReponseStations> {
  const q = new URLSearchParams({ carburant, rayon: String(rayon), limite: "100" });
  if (lieu.type === "cp") q.set("cp", lieu.cp);
  else {
    q.set("lat", String(lieu.lat));
    q.set("lng", String(lieu.lng));
  }
  let rep: Response;
  try {
    rep = await fetch(`/api/stations?${q}`);
  } catch {
    throw new Error("Pas de connexion internet. Vérifiez votre réseau, puis réessayez.");
  }
  const corps = await rep.json().catch(() => null);
  if (!rep.ok || !corps) throw new Error(corps?.erreur ?? "Le service ne répond pas. Réessayez dans une minute.");
  return corps;
}

async function chercherVille(nom: string): Promise<Commune[]> {
  const q = new URLSearchParams({ nom, fields: "nom,code,centre,departement", boost: "population", limit: "6" });
  const rep = await fetch(`https://geo.api.gouv.fr/communes?${q}`);
  if (!rep.ok) throw new Error();
  return ((await rep.json()) as Commune[]).filter((c) => c.centre);
}

function demanderPosition(): Promise<GeolocationPosition> {
  return new Promise((ok, ko) => {
    if (!("geolocation" in navigator)) return ko(new Error("Cet appareil ne donne pas sa position. Cherchez votre ville."));
    navigator.geolocation.getCurrentPosition(
      ok,
      (e) =>
        ko(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? "La localisation est refusée. Autorisez-la dans les réglages du téléphone, ou cherchez votre ville."
              : "Position introuvable. Réessayez dehors, ou cherchez votre ville.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 120_000 },
    );
  });
}

/** Champ numérique qui accepte la virgule et ignore les valeurs absurdes. */
function ChampNombre({ id, nom, unite, valeur, min, max, changer }: { id: string; nom: string; unite: string; valeur: number; min: number; max: number; changer: (n: number) => void }) {
  const [saisie, setSaisie] = useState<string | null>(null);
  const n = lireNombre(saisie ?? "");
  const invalide = saisie !== null && !(n >= min && n <= max);
  return (
    <div className="flex-1">
      <label htmlFor={id} className="block text-[0.95rem]">
        {nom}
      </label>
      <div className={`mt-1 flex h-12 items-center rounded-lg border bg-white px-3 ${invalide ? "border-perte" : "border-gris/60"}`}>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={invalide}
          aria-describedby={invalide ? `${id}-aide` : undefined}
          value={saisie ?? enDecimal(valeur)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setSaisie(e.currentTarget.value);
            const v = lireNombre(e.currentTarget.value);
            if (v >= min && v <= max) changer(v);
          }}
          onBlur={() => setSaisie(null)}
          className="w-full min-w-0 text-lg font-semibold outline-none"
        />
        <span className="shrink-0 text-gris">{unite}</span>
      </div>
      {invalide && (
        <p id={`${id}-aide`} className="mt-1 text-sm text-perte">
          Entre {min} et {max}
        </p>
      )}
    </div>
  );
}

export default function Recherche({ noterPlein }: { noterPlein: (b: Brouillon) => void }) {
  const [carburant, setCarburant] = useStocke<Carburant>("carburant", "Gazole");
  const [vehicule, setVehicule] = useStocke<Vehicule>("vehicule", VEHICULE);
  const [favoris, setFavoris] = useStocke<string[]>("favoris", AUCUN);
  const [rayon, setRayon] = useStocke<number>("rayon", 10);
  const [calcul, setCalcul] = useState(false); // calculateur replié par défaut
  const [tri, setTri] = useState<Tri>("prix");
  const [saisie, setSaisie] = useState("");
  const [villes, setVilles] = useState<Commune[]>([]);
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [resultat, setResultat] = useState<ReponseStations | null>(null);
  const [attente, setAttente] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const derniere = useRef(0);

  /** Lance une action ; seule la plus récente a le droit de modifier l'écran. */
  async function lancer(message: string, action: (aJour: () => boolean) => Promise<void>) {
    const n = ++derniere.current;
    const aJour = () => n === derniere.current;
    setAttente(message);
    setErreur(null);
    setVilles([]);
    try {
      await action(aJour);
    } catch (e) {
      if (aJour()) {
        setResultat(null);
        setErreur(e instanceof Error && e.message ? e.message : "La recherche a échoué. Réessayez.");
      }
    } finally {
      if (aJour()) setAttente(null);
    }
  }

  function charger(l: Lieu, c: Carburant = carburant, r: number = rayon) {
    setLieu(l);
    return lancer("Recherche des prix…", async (aJour) => {
      const rep = await appeler(l, c, r);
      if (aJour()) setResultat(rep);
    });
  }

  function autourDeMoi() {
    lancer("Recherche de votre position…", async (aJour) => {
      const { coords } = await demanderPosition();
      if (!aJour()) return;
      // Position arrondie à 100 m environ avant de quitter le téléphone.
      const arrondi = (x: number) => Math.round(x * 1000) / 1000;
      setSaisie("");
      await charger({ type: "gps", lat: arrondi(coords.latitude), lng: arrondi(coords.longitude), nom: "vous" });
    });
  }

  function choisirVille(c: Commune) {
    const [lng, lat] = c.centre!.coordinates;
    setSaisie(c.nom);
    charger({ type: "ville", lat, lng, nom: c.nom });
  }

  function soumettre(e: FormEvent) {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    const texte = saisie.trim();
    if (/^\d{5}$/.test(texte)) return void charger({ type: "cp", cp: texte });
    if (/^\d/.test(texte) || texte.length < 2) {
      derniere.current++;
      setAttente(null);
      return setErreur("Écrivez une ville, ou un code postal à 5 chiffres.");
    }
    lancer("Recherche de la ville…", async (aJour) => {
      let trouvees: Commune[];
      try {
        trouvees = await chercherVille(texte);
      } catch {
        if (aJour()) setLieu(null);
        throw new Error("La recherche de ville ne répond pas. Essayez avec le code postal.");
      }
      if (!aJour()) return;
      if (trouvees.length === 0) {
        setLieu(null);
        throw new Error(`Aucune ville trouvée pour « ${texte} ». Vérifiez l'orthographe.`);
      }
      if (trouvees.length === 1) return choisirVille(trouvees[0]);
      setVilles(trouvees);
    });
  }

  const reference = resultat?.plusProche ?? null;

  const { liste, meilleureId } = useMemo(() => {
    if (!resultat || !reference) return { liste: [] as StationResultat[], meilleureId: null };
    const base = resultat.stations.some((s) => s.id === reference.id)
      ? resultat.stations
      : [...resultat.stations, reference];
    const net = new Map(base.map((s) => [s.id, economieNette(s, reference, vehicule).net]));
    const gain = (s: StationResultat) => net.get(s.id) ?? 0;
    const top = base
      .filter((s) => !s.autoroute)
      .reduce<StationResultat | null>((m, s) => (!m || gain(s) > gain(m) ? s : m), null);
    const triee = [...base].sort((a, b) =>
      tri === "economie"
        ? gain(b) - gain(a)
        : tri === "distance"
          ? a.distanceKm - b.distanceKm
          : a.prix - b.prix || a.distanceKm - b.distanceKm,
    );
    return { liste: triee, meilleureId: top && base.length > 1 ? top.id : null };
  }, [resultat, reference, vehicule, tri]);

  function basculerFavori(id: string) {
    setFavoris(favoris.includes(id) ? favoris.filter((f) => f !== id) : [...favoris, id].slice(-50));
  }

  const nomLieu = !resultat
    ? ""
    : lieu?.type === "gps"
      ? "autour de vous"
      : `autour ${deVille(joliNom(lieu?.type === "ville" ? lieu.nom : (resultat.centre.nom ?? "")))}`;

  return (
    <>
      <section aria-label="Recherche" className="space-y-4 bg-route px-4 pb-5">
        <ChoixCarburant
          valeur={carburant}
          changer={(c) => {
            setCarburant(c);
            if (lieu) charger(lieu, c);
          }}
        />
        <button
          type="button"
          onClick={autourDeMoi}
          className="flex h-14 w-full items-center justify-center gap-2.5 rounded-lg bg-signal text-lg font-extrabold text-asphalte active:brightness-95"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <circle cx="12" cy="12" r="6.5" />
            <path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22" />
          </svg>
          Trouver autour de moi
        </button>
        <form onSubmit={soumettre} role="search" className="flex">
          <label htmlFor="lieu" className="sr-only">
            Ville ou code postal
          </label>
          <input
            id="lieu"
            value={saisie}
            onChange={(e) => setSaisie(e.currentTarget.value)}
            placeholder="Ville ou code postal"
            autoComplete="off"
            enterKeyHint="search"
            className="h-12 min-w-0 flex-1 rounded-l-lg bg-white px-3 text-lg placeholder:text-gris"
          />
          <button type="submit" className="h-12 rounded-r-lg bg-asphalte px-5 font-semibold text-white">
            Chercher
          </button>
        </form>
        {villes.length > 0 && (
          <div className="rounded-lg bg-white p-2">
            <p className="px-2 pt-1 text-sm text-gris">Quelle ville ?</p>
            <ul>
              {villes.map((v) => (
                <li key={v.code}>
                  <button type="button" onClick={() => choisirVille(v)} className="min-h-11 w-full rounded px-2 text-left active:bg-brume">
                    <span className="font-semibold">{v.nom}</span>
                    {v.departement && <span className="text-gris"> ({v.departement.nom})</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="border-b border-trait bg-white px-4">
        <h2>
          <button
            type="button"
            aria-expanded={calcul}
            aria-controls="calculateur"
            onClick={() => {
              if (calcul && tri === "economie") setTri("prix");
              setCalcul(!calcul);
            }}
            className="flex min-h-13 w-full items-center justify-between gap-3 py-2 text-left font-semibold"
          >
            Calculer mon économie réelle
            <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 transition-transform motion-reduce:transition-none ${calcul ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </h2>
        <div id="calculateur" hidden={!calcul} className="pb-4">
        <p className="mb-3 text-[0.95rem] text-gris">
          Chaque station affiche ce que vous gagnez sur un plein par rapport à la plus proche, une fois le détour payé.
        </p>
        <div className="flex gap-3">
          <ChampNombre id="reservoir" nom="Votre réservoir" unite="litres" valeur={vehicule.reservoir} min={5} max={200} changer={(reservoir) => setVehicule({ ...vehicule, reservoir })} />
          <ChampNombre id="conso" nom="Consommation" unite="L/100 km" valeur={vehicule.conso} min={1} max={40} changer={(conso) => setVehicule({ ...vehicule, conso })} />
        </div>
        </div>
      </section>

      <div className="space-y-3 px-3 py-4" aria-busy={attente !== null}>
        <p role="status" className={attente ? "px-1 py-6 text-center text-lg" : "sr-only"}>
          {attente}
        </p>

        {erreur && (
          <div role="alert" className="rounded-lg border-l-8 border-perte bg-white p-4">
            <p>{erreur}</p>
            {lieu && (
              <button type="button" onClick={() => charger(lieu)} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
                Réessayer
              </button>
            )}
          </div>
        )}

        {!attente && !erreur && !resultat && (
          <div className="px-1 py-2">
            <h2 className="text-xl font-extrabold">Où faire le plein ?</h2>
            <p className="mt-1 max-w-prose">
              Utilisez votre position, ou écrivez une ville ou un code postal. Les stations s'affichent de la moins chère à
              la plus chère.
            </p>
          </div>
        )}

        {!attente && resultat && (
          <>
            <div className="px-1">
              <h2 className="text-xl leading-snug font-extrabold">
                {nomCarburant(resultat.carburant)} {nomLieu}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex items-center gap-2">
                  Rayon
                  <select
                    value={rayon}
                    onChange={(e) => {
                      const r = Number(e.currentTarget.value);
                      setRayon(r);
                      if (lieu) charger(lieu, carburant, r);
                    }}
                    className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold"
                  >
                    {RAYONS.map((r) => (
                      <option key={r} value={r}>
                        {r} km
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  Trier par
                  <select value={tri} onChange={(e) => setTri(e.currentTarget.value as Tri)} className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold">
                    <option value="prix">prix</option>
                    {calcul && <option value="economie">économie</option>}
                    <option value="distance">distance</option>
                  </select>
                </label>
              </div>
              {resultat.perime && (
                <p className="mt-2 text-perte">
                  Le site officiel ne répond pas. Ces prix datent de{" "}
                  {new Date(resultat.recupereLe).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.
                </p>
              )}
              {resultat.total > resultat.stations.length && (
                <p className="mt-2 text-gris">
                  {resultat.total} stations trouvées. Voici les {resultat.stations.length} moins chères.
                </p>
              )}
            </div>

            {liste.length === 0 && (
              <div className="rounded-lg bg-white p-4">
                <p>
                  Aucune station ne vend de {nomCarburant(resultat.carburant)} à moins de {resultat.rayonKm} km.
                </p>
                {resultat.rayonKm < 50 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRayon(50);
                      if (lieu) charger(lieu, carburant, 50);
                    }}
                    className="mt-2 h-11 font-semibold text-route underline underline-offset-4"
                  >
                    Chercher jusqu'à 50 km
                  </button>
                )}
              </div>
            )}

            <ul className="space-y-3">
              {liste.map((s, i) => (
                <Fragment key={s.id}>
                  <li>
                    <CarteStation
                      station={s}
                      reference={calcul ? reference : null}
                      vehicule={vehicule}
                      meilleure={calcul && s.id === meilleureId}
                      favori={favoris.includes(s.id)}
                      basculerFavori={() => basculerFavori(s.id)}
                      noterPlein={() => noterPlein({ prix: s.prix, litres: vehicule.reservoir, lieu: [s.enseigne, joliNom(s.ville)].filter(Boolean).join(", ") })}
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
                Prix officiels déclarés par les stations (prix-carburants.gouv.fr). Enseignes : Chiffrex, d'après
                OpenStreetMap. Distances à vol d'oiseau{calcul && " ; le détour est estimé aller-retour avec 30 % de route en plus"}. Le
                prix affiché à la pompe fait foi.
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
