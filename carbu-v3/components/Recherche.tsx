"use client";

import { type FormEvent, Fragment, useEffect, useMemo, useRef, useState } from "react";
import Annonce, { annonceApres } from "@/components/Annonce";
import type { Brouillon } from "@/components/Carnet";
import Carte, { ListeOuCarte } from "@/components/Carte";
import CarteStation from "@/components/CarteStation";
import ChoixPays, { nomPays, phrasePrix, statutReel } from "@/components/ChoixPays";
import ChoixCarburant, { type Energie, nomCarburant } from "@/components/ChoixCarburant";
import ListeBornes, { ChoixPuissance } from "@/components/ListeBornes";
import Filtres, { AUCUN_CRITERE, AVEC_HORAIRES, type Criteres, enRequete, nombreCriteres } from "@/components/Filtres";
import Frontiere from "@/components/Frontiere";
import Installer from "@/components/Installer";
import ListeLieux, { LienGoogle } from "@/components/ListeLieux";
import Penurie from "@/components/Penurie";
import Ruptures from "@/components/Ruptures";
import PrixDuJour, { useTendance } from "@/components/PrixDuJour";
import { COEF_ROUTE, economieNette, type Vehicule } from "@/lib/economie";
import type { Reference } from "@/lib/economies";
import { deVille, enDecimal, joliNom, lireNombre, prixLitre } from "@/lib/format";
import { langueCourante, locale, t } from "@/lib/langue";
import { arrondi, chercherVille, chercherVilleAilleurs, type Commune, demanderPosition, lireReponse } from "@/lib/lieux";
import { deviseDe, paysDeId } from "@/lib/pays";
import { usePays } from "@/lib/ou";
import { aEviter, useChargerAvis, useVersionAvis } from "@/lib/signalements";
import { useStocke } from "@/lib/stockage";
import type { Carburant, Centre, Lieu as LieuProche, ReponseBornes, ReponseLieux, ReponseStations, StationResultat } from "@/lib/types";

const VEHICULE: Vehicule = { reservoir: 50, conso: 6 };
const AUCUN: string[] = [];
const RAYONS = [5, 10, 20, 50];
const SOURCES: Record<string, string> = {
  FR: "prix-carburants.gouv.fr ; enseignes : Chiffrex, d'après OpenStreetMap",
  ES: "Geoportal de Gasolineras, MITECO",
  IT: "MIMIT, Osservaprezzi",
  AT: "E-Control",
  DE: "MTS-K, Tankerkönig",
  CA: "Régie de l'énergie du Québec",
  MX: "CNE, México",
};

type Lieu = { type: "gps" | "ville"; lat: number; lng: number; nom: string } | { type: "cp"; cp: string };
type Tri = "prix" | "economie" | "distance";

function adresse(lieu: Lieu, params: Record<string, string>): URLSearchParams {
  const q = new URLSearchParams(params);
  if (lieu.type === "cp") q.set("cp", lieu.cp);
  else {
    q.set("lat", String(lieu.lat));
    q.set("lng", String(lieu.lng));
  }
  return q;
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
          {t("Entre {min} et {max}", { min, max })}
        </p>
      )}
    </div>
  );
}

export default function Recherche({ noterPlein }: { noterPlein: (b: Brouillon) => void }) {
  const [carburant, setCarburant] = useStocke<Carburant>("carburant", "Gazole");
  const [electrique, setElectrique] = useStocke<boolean>("electrique", false);
  const [puissance, setPuissance] = useStocke<number>("puissance", 0);
  const [vehicule, setVehicule] = useStocke<Vehicule>("vehicule", VEHICULE);
  const [poidsLourd, setPoidsLourd] = useStocke<boolean>("poids-lourd", false);
  const [pays, setPays] = usePays();
  const [favoris, setFavoris] = useStocke<string[]>("favoris", AUCUN);
  const [rayon, setRayon] = useStocke<number>("rayon", 10);
  const [calcul, setCalcul] = useState(false); // calculateur replié par défaut
  const [criteres, setCriteres] = useState<Criteres>(AUCUN_CRITERE);
  // Les services et les cartes ne sont connus qu'en France, les horaires dans quelques pays.
  const actifs: Criteres = { ouvert: criteres.ouvert && AVEC_HORAIRES.includes(pays), services: pays === "FR" ? criteres.services : AUCUN_CRITERE.services, carte: pays === "FR" ? criteres.carte : "" };
  const filtre = new URLSearchParams(enRequete(actifs)).toString();
  const versionAvis = useVersionAvis();
  const [carte, setCarte] = useState(false);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [tri, setTri] = useState<Tri>("prix");
  const [saisie, setSaisie] = useState("");
  const [villes, setVilles] = useState<Commune[]>([]);
  const [lieu, setLieu] = useState<Lieu | null>(null);
  const [resultat, setResultat] = useState<ReponseStations | null>(null);
  const [bornes, setBornes] = useState<ReponseBornes | null>(null);
  const [autour, setAutour] = useState<{ type: LieuProche["type"]; centre: Centre; rep: ReponseLieux | null } | null>(null);
  const td = useTendance(pays);
  const [attente, setAttente] = useState<string | null>(null);
  const [discret, setDiscret] = useState(false); // la liste se met à jour sans disparaître
  const [erreur, setErreur] = useState<string | null>(null);
  const derniere = useRef(0);

  /** Lance une action ; seule la plus récente a le droit de modifier l'écran. */
  async function lancer(message: string, action: (aJour: () => boolean) => Promise<void>, sansMasquer = false) {
    const n = ++derniere.current;
    const aJour = () => n === derniere.current;
    setAttente(message);
    setDiscret(sansMasquer);
    setErreur(null);
    setVilles([]);
    try {
      await action(aJour);
    } catch (e) {
      if (aJour()) {
        setResultat(null);
        setBornes(null);
        setAutour(null);
        setErreur(e instanceof Error && e.message ? e.message : t("La recherche a échoué. Réessayez."));
      }
    } finally {
      if (aJour()) setAttente(null);
    }
  }

  /** Stations ou bornes connues par la carte mondiale, quand les prix n'existent pas. Une panne n'est pas une erreur. */
  async function completer(type: LieuProche["type"], centre: Centre, r: number, aJour: () => boolean) {
    const rep = await lireReponse<ReponseLieux>(`/api/lieux?${new URLSearchParams({ type, lat: String(centre.lat), lng: String(centre.lng), rayon: String(r) })}`).catch(() => null);
    if (aJour()) setAutour({ type, centre, rep });
  }

  function charger(l: Lieu, r: number = rayon, kw: number = puissance, sansMasquer = false) {
    setLieu(l);
    return lancer(t(electrique ? "Recherche des bornes…" : "Recherche des prix…"), async (aJour) => {
      if (electrique) {
        const rep = await lireReponse<ReponseBornes>(`/api/bornes?${adresse(l, { rayon: String(r), puissance: String(kw) })}`);
        if (aJour()) {
          setBornes(rep);
          setResultat(null);
          setAutour(null);
          if (rep.bornes.length === 0 && rep.centre) await completer("borne", rep.centre, r, aJour);
        }
      } else {
        const rep = await lireReponse<ReponseStations>(`/api/stations?${adresse(l, { carburant, rayon: String(r), limite: "100", ...(poidsLourd ? { pl: "1" } : {}), ...enRequete(actifs) })}`);
        if (aJour()) {
          setResultat(rep);
          setBornes(null);
          setAutour(null);
          // Le pays suit la position : on lit celui de la station la plus proche.
          if (l.type === "gps" && rep.plusProche) setPays(paysDeId(rep.plusProche.id));
          if ((rep.total === 0 && !filtre) || rep.manquants.some((p) => p === pays)) await completer("carburant", rep.centre, r, aJour);
        }
      }
    }, sansMasquer);
  }

  // Le carburant est partagé avec la recherche sur un trajet.
  useEffect(() => {
    if (lieu) charger(lieu);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carburant, electrique, poidsLourd]);

  // Les filtres restent ouverts pendant que la liste change.
  useEffect(() => {
    if (lieu && !electrique) charger(lieu, rayon, puissance, resultat !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtre]);

  function autourDeMoi() {
    lancer(t("Recherche de votre position…"), async (aJour) => {
      const { coords } = await demanderPosition(t("Vous pouvez aussi chercher votre ville."));
      if (!aJour()) return;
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
    if (pays === "FR" && /^\d{5}$/.test(texte)) return void charger({ type: "cp", cp: texte });
    if (texte.length < 2 || (pays === "FR" && /^\d/.test(texte))) {
      derniere.current++;
      setAttente(null);
      return setErreur(t(pays === "FR" ? "Écrivez une ville, ou un code postal à 5 chiffres." : "Écrivez le nom d'une ville."));
    }
    lancer(t("Recherche de la ville…"), async (aJour) => {
      let trouvees: Commune[];
      try {
        trouvees = await (pays === "FR" ? chercherVille(texte) : chercherVilleAilleurs(pays, texte));
      } catch (e) {
        if (aJour()) setLieu(null);
        throw pays === "FR" ? new Error(t("La recherche de ville ne répond pas. Essayez avec le code postal.")) : e;
      }
      if (!aJour()) return;
      if (trouvees.length === 0) {
        setLieu(null);
        throw new Error(t("Aucune ville trouvée pour « {ville} ». Vérifiez l'orthographe et le pays choisi.", { ville: texte }));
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
      .filter((s) => !s.autoroute && !aEviter(s.id, resultat.carburant))
      .reduce<StationResultat | null>((m, s) => (!m || gain(s) > gain(m) ? s : m), null);
    // Une station vide ou fermée d'après plusieurs conducteurs passe en bas de la liste.
    const bas = (s: StationResultat) => Number(aEviter(s.id, resultat.carburant));
    const triee = [...base].sort((a, b) =>
      bas(a) - bas(b) || (tri === "economie"
        ? gain(b) - gain(a)
        : tri === "distance"
          ? a.distanceKm - b.distanceKm
          : a.prix - b.prix || a.distanceKm - b.distanceKm),
    );
    return { liste: triee, meilleureId: top && base.length > 1 ? top.id : null };
    // versionAvis : les avis arrivent après la liste
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultat, reference, vehicule, tri, versionAvis]);

  function basculerFavori(id: string) {
    setFavoris(favoris.includes(id) ? favoris.filter((f) => f !== id) : [...favoris, id].slice(-50));
  }

  const centre = resultat?.centre ?? bornes?.centre ?? null;
  const nomVille = joliNom(lieu?.type === "ville" ? lieu.nom : (centre?.nom ?? ""));
  const nomLieu = !centre
    ? ""
    : lieu?.type === "gps"
      ? t("autour de vous")
      : langueCourante() === "fr"
        ? `autour ${deVille(nomVille)}`
        : t("autour de {ville}", { ville: nomVille });
  useChargerAvis([...liste.map((s) => s.id), ...(autour?.type === "carburant" ? (autour.rep?.lieux ?? []).map((l) => l.id) : [])]);
  const paysAffiches = [...new Set(liste.map((s) => paysDeId(s.id)))];
  const choixRayon = (
    <label className="flex items-center gap-2">
      {t("Rayon")}
      <select
        value={rayon}
        onChange={(e) => {
          const r = Number(e.currentTarget.value);
          setRayon(r);
          if (lieu) charger(lieu, r);
        }}
        className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold"
      >
        {RAYONS.map((r) => (
          <option key={r} value={r}>
            {t("{n} km", { n: r })}
          </option>
        ))}
      </select>
    </label>
  );

  // Pour « Vous avez économisé » : le prix moyen des stations proches, dans le même pays.
  const referencePlein = (s: StationResultat): Reference | undefined =>
    resultat?.moyenne && paysDeId(s.id) === resultat.moyenne.pays
      ? { moyenne: resultat.moyenne.prix, stations: resultat.moyenne.stations, detourKm: Math.round(Math.max(0, s.distanceKm - (resultat.plusProche?.distanceKm ?? s.distanceKm)) * 2 * COEF_ROUTE * 10) / 10, conso: vehicule.conso }
      : undefined;

  const carteStation = (s: StationResultat) => (
    <CarteStation
      key={s.id}
      carburant={resultat!.carburant}
      station={s}
      reference={calcul ? reference : null}
      vehicule={vehicule}
      poidsLourd={poidsLourd}
      meilleure={calcul && s.id === meilleureId}
      favori={favoris.includes(s.id)}
      basculerFavori={() => basculerFavori(s.id)}
      noterPlein={() => noterPlein({ prix: s.prix, devise: deviseDe(paysDeId(s.id)), litres: vehicule.reservoir, lieu: [s.enseigne, joliNom(s.ville)].filter(Boolean).join(", "), ref: referencePlein(s) })}
    />
  );

  // Stations ou bornes sans prix, avec l'explication, et Google Maps en dernier recours.
  // Une station déjà affichée avec son prix n'est pas répétée (moins de 150 m environ).
  const lieux = (autour?.rep?.lieux ?? []).filter((l) => !liste.some((s) => Math.abs(s.lat - l.lat) < 0.0014 && Math.abs(s.lng - l.lng) < 0.002));
  const blocAutour = autour && (
    <div className="space-y-3">
      <div className="rounded-lg border-s-8 border-s-signal bg-white p-4">
        {autour.type === "carburant" && (
          <p>
            {liste.length > 0
              ? t("Voici aussi les stations proches sans prix connu.")
              : poidsLourd && statutReel(pays, td) === "stations" && pays === "FR"
                ? t("Aucune station avec piste poids lourds et prix connu ici. Voici les stations proches.")
                : statutReel(pays, td) === "stations"
                  ? t("Aucun prix de {carburant} n'est publié ici. Voici les stations proches.", { carburant: nomCarburant(carburant, pays) })
                  : t("Les prix ne sont pas disponibles dans ce pays. Voici les stations les plus proches.")}
          </p>
        )}
        {autour.type === "borne" && <p>{lieux.length > 0 ? t("Voici les bornes les plus proches. Les places libres ne sont pas connues dans ce pays.") : t("Aucune borne trouvée ici.")}</p>}
        {autour.rep === null && <p className="mt-2">{t("Notre carte mondiale ne répond pas en ce moment. Google Maps peut prendre le relais.")}</p>}
        {autour.rep !== null && lieux.length === 0 && autour.type === "carburant" && <p className="mt-2">{t("Aucune station connue dans ce rayon.")}</p>}
        {lieux.length === 0 && <LienGoogle type={autour.type} lat={autour.centre.lat} lng={autour.centre.lng} />}
      </div>
      {lieux.length > 0 && <ListeLieux lieux={lieux} source={autour.rep!.source} carburant={carburant} pays={pays} poidsLourd={poidsLourd && autour.type === "carburant"} />}
    </div>
  );

  return (
    <>
      <section aria-label={t("Recherche")} className="space-y-4 bg-route px-4 pb-5">
        <ChoixCarburant
          groupe="carburant"
          pays={pays}
          poidsLourd={[poidsLourd, setPoidsLourd]}
          valeur={electrique ? "Electrique" : carburant}
          changer={(e: Energie) => {
            setElectrique(e === "Electrique");
            if (e !== "Electrique") setCarburant(e);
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
          {t("Trouver autour de moi")}
        </button>
        <div className="flex items-center gap-3 text-white">
          <label htmlFor="pays">{t("Pays")}</label>
          <ChoixPays
            id="pays"
            valeur={pays}
            changer={(p) => {
              setPays(p);
              setSaisie("");
              setVilles([]);
            }}
            style="flex-1 bg-white text-asphalte"
          />
        </div>
        {statutReel(pays, td) !== "stations" && <p className="rounded-lg bg-white p-3 text-asphalte">{phrasePrix(pays, td)}</p>}
        <form onSubmit={soumettre} role="search">
          <div className="flex">
          <label htmlFor="lieu" className="sr-only">
            {t("Ville ou code postal")}
          </label>
          <input
            id="lieu"
            value={saisie}
            onChange={(e) => setSaisie(e.currentTarget.value)}
            placeholder={t(pays === "FR" ? "Ville ou code postal" : "Ville")}
            autoComplete="off"
            enterKeyHint="search"
            className="h-12 min-w-0 flex-1 rounded-s-lg bg-white px-3 text-lg placeholder:text-gris"
          />
          <button type="submit" className="h-12 rounded-e-lg bg-asphalte px-5 font-semibold text-white">
            {t("Chercher")}
          </button>
          </div>
        </form>
        {villes.length > 0 && (
          <div className="rounded-lg bg-white p-2">
            <p className="px-2 pt-1 text-sm text-gris">{t("Quelle ville ?")}</p>
            <ul>
              {villes.map((v) => (
                <li key={v.code}>
                  <button type="button" onClick={() => choisirVille(v)} className="min-h-11 w-full rounded px-2 text-start active:bg-brume">
                    <span className="font-semibold">{joliNom(v.nom)}</span>
                    {v.departement && <span className="text-gris"> ({v.departement.nom})</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section hidden={electrique || statutReel(pays, td) !== "stations"} className="border-b border-trait bg-white px-4">
        <h2>
          <button
            type="button"
            aria-expanded={calcul}
            aria-controls="calculateur"
            onClick={() => {
              if (calcul && tri === "economie") setTri("prix");
              setCalcul(!calcul);
            }}
            className="flex min-h-13 w-full items-center justify-between gap-3 py-2 text-start font-semibold"
          >
            {t("Calculer mon économie réelle")}
            <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 transition-transform motion-reduce:transition-none ${calcul ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </h2>
        <div id="calculateur" hidden={!calcul} className="pb-4">
        <p className="mb-3 text-[0.95rem] text-gris">
          {t("Chaque station affiche ce que vous gagnez sur un plein par rapport à la plus proche, une fois le détour payé.")}
        </p>
        <div className="flex gap-3">
          <ChampNombre id="reservoir" nom={t("Votre réservoir")} unite={t("litres")} valeur={vehicule.reservoir} min={5} max={1500} changer={(reservoir) => setVehicule({ ...vehicule, reservoir })} />
          <ChampNombre id="conso" nom={t("Consommation")} unite={t("L/100 km")} valeur={vehicule.conso} min={1} max={60} changer={(conso) => setVehicule({ ...vehicule, conso })} />
        </div>
        </div>
      </section>

      <div className="space-y-3 px-3 py-4" aria-busy={attente !== null}>
        <p role="status" className={attente && !discret ? "px-1 py-6 text-center text-lg" : "sr-only"}>
          {attente}
        </p>

        {erreur && (
          <div role="alert" className="rounded-lg border-s-8 border-perte bg-white p-4">
            <p>{erreur}</p>
            {lieu && (
              <button type="button" onClick={() => charger(lieu)} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
                {t("Réessayer")}
              </button>
            )}
          </div>
        )}

        {!attente && !erreur && !resultat && !bornes && (
          <div className="px-1 py-2">
            <h2 className="text-xl font-extrabold">{t(electrique ? "Où recharger ?" : "Où faire le plein ?")}</h2>
            <p className="mt-1 max-w-prose">
              {t("Utilisez votre position, ou écrivez une ville ou un code postal.")}{" "}
              {electrique
                ? t("Les bornes s'affichent de la plus proche à la plus éloignée.")
                : statutReel(pays, td) === "stations"
                  ? t("Les stations s'affichent de la moins chère à la plus chère. Près d'une frontière, vous voyez les deux pays.")
                  : t("Les stations s'affichent de la plus proche à la plus éloignée.")}
            </p>
            <div className="-mx-1 mt-4">
              <PrixDuJour pays={pays} td={td} />
              {pays === "FR" && !electrique && <Penurie carburant={carburant} />}
              <Installer bandeau />
            </div>
          </div>
        )}

        {!attente && bornes && (
          <>
            <div className="px-1">
              <h2 className="text-xl leading-snug font-extrabold">{t("Bornes")} {nomLieu}</h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                {choixRayon}
                <ChoixPuissance
                  valeur={puissance}
                  changer={(kw) => {
                    setPuissance(kw);
                    if (lieu) charger(lieu, rayon, kw);
                  }}
                />
              </div>
              {bornes.rayonKm < rayon && bornes.bornes.length > 0 && (
                <p className="mt-2 text-gris">
                  {t("Il y a beaucoup de bornes ici : la recherche est limitée à {n} km.", { n: enDecimal(bornes.rayonKm) })}
                </p>
              )}
            </div>
            {bornes.bornes.length === 0 ? (
              autour ? (
                blocAutour
              ) : (
                <p role="status" className="rounded-lg bg-white p-4">{t("Recherche des bornes…")}</p>
              )
            ) : (
              <ListeBornes r={bornes} />
            )}
          </>
        )}

        {(!attente || discret) && resultat && (
          <>
            <div className="px-1">
              <h2 className="text-xl leading-snug font-extrabold">
                {liste.length > 0 ? nomCarburant(resultat.carburant, paysDeId(liste[0].id)) : t("Stations")} {nomLieu}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                {choixRayon}
                {liste.length > 0 && <ListeOuCarte carte={carte} changer={setCarte} />}
                {liste.length > 0 && !carte && (
                <label className="flex items-center gap-2">
                  {t("Trier par")}
                  <select value={tri} onChange={(e) => setTri(e.currentTarget.value as Tri)} className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold">
                    <option value="prix">{t("prix")}</option>
                    {calcul && <option value="economie">{t("économie")}</option>}
                    <option value="distance">{t("distance")}</option>
                  </select>
                </label>
                )}
                <Filtres c={criteres} changer={setCriteres} pays={pays} poidsLourd={poidsLourd} />
              </div>
              {poidsLourd && (
                <a
                  className="mt-2 flex min-h-11 items-center font-semibold text-route underline underline-offset-4"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={`https://www.google.com/maps/search/${encodeURIComponent("truck parking")}/@${resultat.centre.lat},${resultat.centre.lng},11z`}
                >
                  {t("Voir les parkings poids lourds dans Google Maps")}
                </a>
              )}
              {resultat.perime && (
                <p className="mt-2 text-perte">
                  {t("Le site officiel ne répond pas. Ces prix datent de {heure}.", {
                    heure: new Date(resultat.recupereLe).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }),
                  })}
                </p>
              )}
              {resultat.manquants.map((p) => (
                <p key={p} className="mt-2 text-perte">
                  {t("Les prix de ce pays ne sont pas disponibles en ce moment : {pays}.", { pays: nomPays(p) })}
                </p>
              ))}
              {resultat.total > resultat.stations.length && (
                <p className="mt-2 text-gris">
                  {t("{total} stations trouvées. Voici les {n} moins chères.", { total: resultat.total, n: resultat.stations.length })}
                </p>
              )}
            </div>

            {liste.length === 0 && filtre && (
              <p className="rounded-lg bg-white p-4">
                {nombreCriteres(actifs) === 1 && actifs.ouvert ? t("Aucune station ouverte trouvée ici. Agrandissez le rayon.") : t("Aucune station ne remplit tous vos critères ici. Agrandissez le rayon ou retirez un critère.")}
              </p>
            )}
            {actifs.ouvert && liste.length > 0 && <p className="px-1 text-sm text-gris">{t("Les stations qui ne donnent pas leurs horaires sont cachées.")}</p>}
            <Ruptures stations={resultat.ruptures} penurie={resultat.penurie} carburant={resultat.carburant} />
            {reference && paysDeId(reference.id) !== "CA" && paysDeId(reference.id) !== "MX" && (
              <Frontiere
                centre={resultat.centre}
                pays={paysDeId(reference.id)}
                carburant={resultat.carburant}
                ici={resultat.stations.find((s) => paysDeId(s.id) === paysDeId(reference.id) && !s.autoroute) ?? reference}
                vehicule={vehicule}
                voir={(v) => {
                  setPays(v.pays);
                  setSaisie(v.nom);
                  charger({ type: "ville", lat: v.lat, lng: v.lng, nom: v.nom });
                  window.scrollTo(0, 0);
                }}
              />
            )}
            {liste.length === 0 && !filtre && !autour && <p role="status" className="rounded-lg bg-white p-4">{t("Recherche des stations proches…")}</p>}
            {autour && blocAutour}

            {carte && liste.length > 0 && (
              <>
                <Carte
                  points={[...liste].sort((a, b) => a.prix - b.prix).map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, texte: prixLitre(s.prix) }))}
                  repere={[resultat.centre]}
                  france={liste.every((s) => paysDeId(s.id) === "FR")}
                  choisi={choisi}
                  choisir={setChoisi}
                />
                {liste.filter((s) => s.id === choisi).map((s) => carteStation(s))}
              </>
            )}

            <ul hidden={carte} className={`space-y-3 ${attente ? "opacity-50" : ""}`}>
              {liste.map((s, i) => (
                <Fragment key={s.id}>
                  <li>
                    {carteStation(s)}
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
                {t("Prix officiels déclarés par les stations :")} <span dir="ltr">{paysAffiches.map((p) => SOURCES[p]).join(" ; ")}</span>.{" "}
                {t("Distances à vol d'oiseau.")} {calcul && `${t("Le détour est estimé aller-retour avec 30 % de route en plus.")} `}
                {t("Le prix affiché à la pompe fait foi.")}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
