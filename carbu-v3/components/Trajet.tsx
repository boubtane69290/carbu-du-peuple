"use client";

import { BoutonPlus } from "@/components/Tiroir";
import { type FormEvent, Fragment, useEffect, useRef, useState } from "react";
import Annonce, { annonceApres } from "@/components/Annonce";
import type { Brouillon } from "@/components/Carnet";
import Carte, { ListeOuCarte } from "@/components/Carte";
import CarteStation from "@/components/CarteStation";
import ChoixPays, { nomPays } from "@/components/ChoixPays";
import { PartagerMoinsChere } from "@/components/PartagerStation";
import CoutTrajet from "@/components/CoutTrajet";
import ChoixCarburant, { nomCarburant } from "@/components/ChoixCarburant";
import Filtres, { AUCUN_CRITERE, type Criteres, enRequete, nombreCriteres } from "@/components/Filtres";
import ListeBornes, { ChoixPuissance } from "@/components/ListeBornes";
import ListeLieux from "@/components/ListeLieux";
import { SansAutoroute, Sortie } from "@/components/TrajetPlus";
import ChoixMontant from "@/components/ChoixMontant";
import { fermeeMaintenant } from "@/lib/horaires";
import { COEF_ROUTE, coutReel, economieNette, type Vehicule, vehiculeDe, VOITURE } from "@/lib/economie";
import type { Reference } from "@/lib/economies";
import { enDecimal, enDuree, joliNom, prixLitre } from "@/lib/format";
import { t } from "@/lib/langue";
import { deKm, rondKm, tk } from "@/lib/unites";
import { arrondi, chercherEnFrance, chercherVilleAilleurs, type Commune, demanderPosition, lireReponse } from "@/lib/lieux";
import { deviseDe, paysDeId } from "@/lib/pays";
import { usePays } from "@/lib/ou";
import { aEviter, useChargerAvis, useVersionAvis } from "@/lib/signalements";
import { useStocke } from "@/lib/stockage";
import type { Carburant, ReponseBornes, ReponseTrajet, StationTrajet } from "@/lib/types";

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
function ChampVille({ id, nom, aide, texte, ecrire, choisir, pays, setPays }: { pays: string; setPays: (p: string) => void; id: string; nom: string; aide: string; texte: string; ecrire: (t: string) => void; choisir: (c: Commune) => void }) {
  const [propositions, setPropositions] = useState<Commune[]>([]);
  const demande = useRef(0);
  const minuterie = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function fermer() {
    demande.current++;
    clearTimeout(minuterie.current);
    setPropositions([]);
  }

  function changer(saisie: string) {
    ecrire(saisie);
    clearTimeout(minuterie.current);
    const n = ++demande.current;
    // Hors de France, la ville est cherchée à la validation : le service mondial n'accepte pas une requête par lettre.
    if (pays !== "FR" || saisie.trim().length < 2) return setPropositions([]);
    minuterie.current = setTimeout(() => {
      chercherEnFrance(saisie.trim())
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
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id}>{nom}</label>
        <ChoixPays valeur={pays} changer={setPays} style="max-w-[60%] border border-gris/40 bg-white" />
      </div>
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
        <ul aria-label={t("Villes proposées : {champ}", { champ: nom })} className="mt-1 rounded-lg bg-white p-1 text-asphalte">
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
                className="min-h-11 w-full rounded px-2 text-start active:bg-brume"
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

const duree = enDuree;

function ChoixEcart({ valeur, changer }: { valeur: number; changer: (km: number) => void }) {
  return (
    <label className="flex items-center gap-2">
      {t("Écart")}
      <select value={valeur} onChange={(e) => changer(Number(e.currentTarget.value))} className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold">
        {ECARTS.map((k) => (
          <option key={k} value={k}>
            {tk("{n} km", { n: enDecimal(rondKm(k)) })}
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
  const [gratuit, setGratuit] = useState(false);
  const [poidsLourd, setPoidsLourd] = useStocke<boolean>("poids-lourd", false);
  const [favoris, setFavoris] = useStocke<string[]>("favoris", AUCUN);
  const [ecart, setEcart] = useStocke<number>("ecart", 2);
  const [pays] = usePays();
  const [reglage] = useStocke<Vehicule>("vehicule", VOITURE);
  const vehicule = vehiculeDe(reglage, poidsLourd);
  const [montant, setMontant] = useStocke<number>("montant", 0); // 0 : le plein
  const [choixPaysDe, setPaysDe] = useState<string | null>(null);
  const [choixPaysVers, setPaysVers] = useState<string | null>(null);
  const paysDe = choixPaysDe ?? pays;
  const paysVers = choixPaysVers ?? pays;
  const [texteDe, setTexteDe] = useState("");
  const [texteVers, setTexteVers] = useState("");
  const [choixDe, setChoixDe] = useState<Commune | null>(null);
  const [choixVers, setChoixVers] = useState<Commune | null>(null);
  const [trajet, setTrajet] = useState<{ de: Point; vers: Point; france: boolean } | null>(null);
  const [resultat, setResultat] = useState<ReponseTrajet | null>(null);
  const [bornes, setBornes] = useState<ReponseBornes | null>(null);
  const [criteres, setCriteres] = useState<Criteres>(AUCUN_CRITERE);
  const [outils, setOutils] = useState(false); // tri et filtres
  const filtre = new URLSearchParams(enRequete(criteres)).toString();
  useVersionAvis(); // les avis arrivent après la liste
  const [carte, setCarte] = useState(false);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [tri, setTri] = useState<"economie" | "prix" | "route">("economie");
  const [attente, setAttente] = useState<string | null>(null);
  const [discret, setDiscret] = useState(false); // la liste se met à jour sans disparaître
  const [erreur, setErreur] = useState<string | null>(null);
  const derniere = useRef(0);

  async function lancer(message: string, action: (aJour: () => boolean) => Promise<void>, sansMasquer = false) {
    const n = ++derniere.current;
    const aJour = () => n === derniere.current;
    setAttente(message);
    setDiscret(sansMasquer);
    setErreur(null);
    try {
      await action(aJour);
    } catch (e) {
      if (aJour()) {
        setResultat(null);
        setBornes(null);
        setErreur(e instanceof Error && e.message ? e.message : t("La recherche a échoué. Réessayez."));
      }
    } finally {
      if (aJour()) setAttente(null);
    }
  }

  async function chercher(tr: { de: Point; vers: Point; france: boolean }, km: number, aJour: () => boolean, kw = puissance) {
    const q = new URLSearchParams({
      de: `${tr.de.lat},${tr.de.lng}`,
      vers: `${tr.vers.lat},${tr.vers.lng}`,
      ecart: String(km),
      ...(tr.france ? {} : { france: "0" }),
    });
    if (electrique) {
      q.set("puissance", String(Math.max(50, kw)));
      if (gratuit) q.set("gratuit", "1");
      const rep = await lireReponse<ReponseBornes>(`/api/bornes?${q}`);
      if (aJour()) {
        setBornes(rep);
        setResultat(null);
      }
      return;
    }
    q.set("carburant", carburant);
    q.set("plein", String(vehicule.reservoir));
    q.set("conso", String(vehicule.conso));
    if (poidsLourd) q.set("pl", "1");
    for (const [k, v] of Object.entries(enRequete(criteres))) q.set(k, v);
    const rep = await lireReponse<ReponseTrajet>(`/api/trajet?${q}`);
    if (aJour()) {
      setResultat(rep);
      setBornes(null);
    }
  }

  const recharger = (km = ecart, kw = puissance, sansMasquer = false) => {
    if (trajet) lancer(t("Recherche sur votre trajet…"), (aJour) => chercher(trajet, km, aJour, kw), sansMasquer);
  };

  // Le carburant est partagé avec la recherche autour de moi.
  useEffect(() => {
    recharger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carburant, electrique, poidsLourd, gratuit]);

  // Les filtres restent ouverts pendant que la liste change.
  useEffect(() => {
    if (!electrique) recharger(ecart, puissance, resultat !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtre]);

  async function resoudre(texte: string, choix: Commune | null, dans: string): Promise<Point> {
    if (choix) return versPoint(choix);
    let villes: Commune[];
    try {
      villes = await (dans === "FR" ? chercherEnFrance(texte) : chercherVilleAilleurs(dans, texte));
    } catch {
      throw new Error(t("La recherche de ville ne répond pas. Réessayez dans une minute."));
    }
    if (villes.length === 0) throw new Error(t("Aucun lieu trouvé pour « {ville} ». Vérifiez l'orthographe et le pays choisi.", { ville: texte }));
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
      return setErreur(t("Écrivez votre adresse ou votre ville d'arrivée."));
    }
    lancer(t(de ? "Recherche sur votre trajet…" : "Recherche de votre position…"), async (aJour) => {
      setTrajet(null);
      const arrivee = await resoudre(vers, choixVers, paysVers);
      let depart: Point;
      if (de) depart = await resoudre(de, choixDe, paysDe);
      else {
        const { coords } = await demanderPosition(t("Vous pouvez aussi écrire votre ville de départ."));
        depart = { lat: arrondi(coords.latitude), lng: arrondi(coords.longitude), nom: t("votre position") };
      }
      if (!aJour()) return;
      if (depart.lat === arrivee.lat && depart.lng === arrivee.lng) {
        throw new Error(t("Le départ et l'arrivée sont au même endroit."));
      }
      const nouveau = { de: depart, vers: arrivee, france: paysVers === "FR" && (!de || paysDe === "FR") };
      setTrajet(nouveau);
      setAttente(t("Recherche sur votre trajet…"));
      await chercher(nouveau, ecart, aJour);
    });
  }

  // Comparaison : le prix moyen sur la route, sinon la station la moins chère, sans détour.
  const prixRoute = resultat ? resultat.moyenne?.prix ?? Math.min(...resultat.stations.map((s) => s.prix)) : 0;
  const pour = (m: number): Vehicule => (m > 0 && prixRoute > 0 ? { ...vehicule, reservoir: Math.round((m / prixRoute) * 100) / 100 } : vehicule);
  const vCalcul = pour(montant);
  // Vide ou fermée d'après les conducteurs : tout en bas ; fermée en ce moment : juste avant.
  const bas = (s: StationTrajet) => (resultat && aEviter(s.id, resultat.carburant) ? 2 : fermeeMaintenant(s) ? 1 : 0);
  const liste = resultat
    ? tri === "route"
      ? [...resultat.stations].sort((a, b) => a.kmTrajet - b.kmTrajet)
      : [...resultat.stations].sort((a, b) => bas(a) - bas(b) || (tri === "economie" ? coutReel(a, vCalcul) - coutReel(b, vCalcul) : a.prix - b.prix)) // les vides et les fermées en bas
    : [];
  const premiere = (cout: (s: StationTrajet) => number) => (liste.length > 1 ? (liste.filter((s) => !aEviter(s.id, resultat!.carburant)).sort((a, b) => bas(a) - bas(b) || cout(a) - cout(b))[0]?.id ?? null) : null);
  const meilleure = premiere((s) => coutReel(s, vCalcul));
  const moinsChere = premiere((s) => s.prix);
  useChargerAvis(liste.map((s) => s.id));

  // Pour « Vous avez économisé » : le prix moyen des stations proches, dans le même pays.
  const referencePlein = (s: StationTrajet): Reference | undefined =>
    resultat?.moyenne && paysDeId(s.id) === resultat.moyenne.pays
      ? { moyenne: resultat.moyenne.prix, stations: resultat.moyenne.stations, detourKm: Math.round(s.distanceKm * 2 * COEF_ROUTE * 10) / 10, conso: vehicule.conso }
      : undefined;

  const carteStation = (s: StationTrajet) => (
    <CarteStation
      key={s.id}
      carburant={resultat!.carburant}
      station={s}
      meilleure={s.id === meilleure}
      moinsChere={s.id === moinsChere}
      vehicule={vCalcul}
      trajet={{ km: s.kmTrajet, vers: trajet!.vers, moyenne: resultat!.moyenne && resultat!.moyenne.pays === paysDeId(s.id) ? resultat!.moyenne.prix : null }}
      favori={favoris.includes(s.id)}
      basculerFavori={() =>
        setFavoris(favoris.includes(s.id) ? favoris.filter((f) => f !== s.id) : [...favoris, s.id].slice(-50))
      }
      noterPlein={() => noterPlein({ prix: s.prix, devise: deviseDe(paysDeId(s.id)), ...(montant > 0 && s.prix > 0 ? { litres: Math.round((montant / s.prix) * 100) / 100 } : {}), lieu: [s.enseigne, joliNom(s.ville)].filter(Boolean).join(", "), ref: referencePlein(s) })}
    />
  );

  return (
    <>
      <section aria-label={t("Votre trajet")} className="space-y-4 bg-brume px-4 pb-5">
        <ChoixCarburant pays={pays} groupe="carburant-trajet" poidsLourd={[poidsLourd, setPoidsLourd]} valeur={electrique ? "Electrique" : carburant} changer={(e) => {
            setElectrique(e === "Electrique");
            if (e !== "Electrique") setCarburant(e);
          }}
        />
        <form onSubmit={soumettre} className="space-y-3">
          <ChampVille
            id="depart"
            pays={paysDe}
            setPays={(p) => {
              setPaysDe(p);
              setChoixDe(null);
            }}
            nom={t("Départ")}
            aide={t("Ma position actuelle")}
            texte={texteDe}
            ecrire={(x) => {
              setTexteDe(x);
              setChoixDe(null);
            }}
            choisir={(c) => {
              setTexteDe(c.nom);
              setChoixDe(c);
            }}
          />
          <ChampVille
            id="arrivee"
            pays={paysVers}
            setPays={(p) => {
              setPaysVers(p);
              setChoixVers(null);
            }}
            nom={t("Arrivée")}
            aide={t("Adresse ou ville")}
            texte={texteVers}
            ecrire={(x) => {
              setTexteVers(x);
              setChoixVers(null);
            }}
            choisir={(c) => {
              setTexteVers(c.nom);
              setChoixVers(c);
            }}
          />
          <button type="submit" className="h-14 w-full rounded-lg bg-signal text-lg font-extrabold text-asphalte active:brightness-95">
            {t("Trouver sur mon trajet")}
          </button>
        </form>
      </section>

      <div className="space-y-3 px-3 py-4" aria-busy={attente !== null}>
        <p role="status" className={attente && !discret ? "px-1 py-6 text-center text-lg" : "sr-only"}>
          {attente}
        </p>

        {erreur && (
          <div role="alert" className="rounded-lg border-s-8 border-perte bg-white p-4">
            <p>{erreur}</p>
            {trajet && (
              <button type="button" onClick={() => recharger()} className="mt-2 h-11 font-semibold text-route underline underline-offset-4">
                {t("Réessayer")}
              </button>
            )}
            {trajet && (
              <a
                className="mt-2 flex min-h-12 items-center justify-center rounded-lg bg-route px-4 text-center font-semibold text-white"
                target="_blank"
                rel="noopener noreferrer"
                href={`https://www.google.com/maps/dir/?api=1&origin=${trajet.de.lat},${trajet.de.lng}&destination=${trajet.vers.lat},${trajet.vers.lng}&travelmode=driving`}
              >
                {t("Ouvrir ce trajet dans Google Maps")}
              </a>
            )}
          </div>
        )}

        {!attente && !erreur && !resultat && !bornes && (
          <div className="px-1 py-2">
            <h2 className="text-xl font-extrabold">{t("Où allez-vous ?")}</h2>
            <p className="mt-1 max-w-prose">
              {t("Écrivez votre arrivée. Vous pouvez changer de pays au départ et à l'arrivée.")}{" "}
              {electrique
                ? t("Vous verrez les bornes rapides (50 kW et plus) le long de la route, avec l'endroit où vous les croiserez.")
                : t("Vous verrez les stations les moins chères le long de la route, avec l'endroit où vous les croiserez.")}
            </p>
          </div>
        )}

        {!attente && bornes?.trajet && trajet && (
          <>
            <div className="px-1">
              <h2 className="text-xl leading-snug font-extrabold">
                {t("Bornes rapides entre {de} et {vers}", { de: trajet.de.nom, vers: trajet.vers.nom })}
              </h2>
              <p>
                {tk("{n} km, environ {duree} sans les bouchons ni la recharge", { n: Math.round(deKm(bornes.trajet.distanceKm)), duree: duree(bornes.trajet.dureeMin) })}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <ChoixEcart valeur={ecart} changer={(km) => { setEcart(km); recharger(km); }} />
                <ChoixPuissance minimum={50} valeur={puissance} changer={(kw) => { setPuissance(kw); recharger(ecart, kw); }} />
                {trajet.france && <button type="button" aria-pressed={gratuit} onClick={() => setGratuit(!gratuit)} className={`min-h-11 rounded-lg border-2 px-3 font-semibold ${gratuit ? "border-route bg-route text-white" : "border-gris/50 bg-white"}`}>{t("Gratuites")}</button>}
              </div>
            </div>
            <CoutTrajet km={bornes.trajet.distanceKm} devise={deviseDe(paysDe)} de={trajet.de.nom} vers={trajet.vers.nom} />
            {bornes.lieux?.length ? (
              <ListeLieux lieux={bornes.lieux} source="TomTom" vers={trajet.vers} />
            ) : bornes.bornes.length === 0 ? (
              <p className="rounded-lg bg-white p-4">{tk("Aucune borne rapide à moins de {n} km de cette route. Choisissez un écart plus grand.", { n: enDecimal(rondKm(bornes.rayonKm)) })}</p>
            ) : (
              <ListeBornes r={bornes} vers={trajet.vers} />
            )}
          </>
        )}

        {(!attente || discret) && resultat && trajet && (
          <>
            <div className="px-1">
              <h2 className="text-xl leading-snug font-extrabold">
                {t("{carburant} entre {de} et {vers}", { carburant: nomCarburant(resultat.carburant, pays), de: trajet.de.nom, vers: trajet.vers.nom })}
              </h2>
              <p>
                {tk("{n} km, environ {duree} sans les bouchons", { n: Math.round(deKm(resultat.distanceKm)), duree: duree(resultat.dureeMin) })}
              </p>
              <p>{t("Avec un arrêt pour le plein : environ {duree}.", { duree: duree(resultat.dureeMin + 10) })}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <ChoixEcart valeur={ecart} changer={(km) => { setEcart(km); recharger(km); }} />
                {liste.length > 0 && <ListeOuCarte carte={carte} changer={setCarte} />}
                <BoutonPlus nom={<>{t("Trier et filtrer")}{nombreCriteres(criteres) > 0 && ` (${nombreCriteres(criteres)})`}</>} ouvert={outils} basculer={() => setOutils(!outils)} style="text-route" />
              </div>
              <div hidden={!outils} className="mt-2 space-y-2">
                <label className="flex items-center gap-2">
                  {t("Trier par")}
                  <select value={tri} onChange={(e) => setTri(e.currentTarget.value as "economie" | "prix" | "route")} className="h-11 rounded-lg border border-gris/60 bg-white px-2 font-semibold">
                    <option value="economie">{t("prix et trajet")}</option>
                    <option value="prix">{t("prix")}</option>
                    <option value="route">{t("ordre du trajet")}</option>
                  </select>
                </label>
                {(filtre || liste.some((s) => paysDeId(s.id) === "FR")) && <Filtres c={criteres} changer={setCriteres} pays="FR" ouvert={false} poidsLourd={poidsLourd} />}
              </div>
              <p className="text-gris">{resultat.camion ? t("Trajet calculé pour un poids lourd.") : poidsLourd && t("Trajet calculé pour une voiture : vérifiez les hauteurs et les interdictions aux poids lourds.")}</p>
              {resultat.manquants.map((p) => (
                <p key={p} className="mt-2 text-perte">{t("Les prix de ce pays ne sont pas disponibles en ce moment : {pays}.", { pays: nomPays(p) })}</p>
              ))}
              {resultat.perime && <p className="mt-2 text-perte">{t("Le site officiel ne répond pas : ces prix ne sont pas à jour.")}</p>}
              {resultat.total > resultat.stations.length && (
                <p className="mt-2 text-gris">
                  {t("{total} stations trouvées. Voici les {n} moins chères.", { total: resultat.total, n: resultat.stations.length })}
                </p>
              )}
            </div>

            {liste.length > 1 && prixRoute > 0 && (
              <ChoixMontant montant={montant} changer={setMontant} devise={deviseDe(paysDeId(liste[0].id))} face={t("au prix moyen de la route")} ligne={(m) => {
                const v = pour(m);
                const s = liste.filter((x) => !aEviter(x.id, resultat.carburant)).sort((a, b) => bas(a) - bas(b) || coutReel(a, v) - coutReel(b, v))[0];
                if (!s) return null;
                const surLaRoute = { ...s, prix: prixRoute, distanceKm: 0 };
                return { nom: [s.enseigne, joliNom(s.ville)].filter(Boolean).join(", "), litres: m > 0 ? m / s.prix : v.reservoir, net: economieNette(s, surLaRoute, v).net, reference: false };
              }} />
            )}

            {liste.length === 0 && filtre && <p className="rounded-lg bg-white p-4">{t("Aucune station ne remplit tous vos critères sur cette route. Choisissez un écart plus grand ou retirez un critère.")}</p>}
            {liste.length === 0 && !filtre && resultat.sansPrix.length === 0 && (
              <p className="rounded-lg bg-white p-4">
                {tk("Aucune station ne vend de {carburant} à moins de {n} km de cette route.", { carburant: nomCarburant(resultat.carburant), n: enDecimal(rondKm(resultat.ecartKm)) })}{" "}
                {resultat.ecartKm < 10 && t("Choisissez un écart plus grand.")} {poidsLourd && t("Décochez « Poids lourd » pour voir les autres stations.")}
              </p>
            )}

            {resultat.stations.length > 0 && (
              <CoutTrajet poidsLourd={poidsLourd} km={resultat.distanceKm} prix={resultat.stations[0].prix} devise={deviseDe(paysDeId(resultat.stations[0].id))} de={trajet.de.nom} vers={trajet.vers.nom} />
            )}

            <SansAutoroute key={`${trajet.de.lat},${trajet.vers.lat},${poidsLourd}`} de={trajet.de} vers={trajet.vers} km={resultat.distanceKm} min={resultat.dureeMin} poidsLourd={poidsLourd} conso={vehicule.conso} carburant={resultat.carburant} prix={resultat.stations[0]?.prix} devise={resultat.stations[0] ? deviseDe(paysDeId(resultat.stations[0].id)) : ""} />
            <Sortie stations={resultat.stations} vehicule={vehicule} />

            {carte && liste.length > 0 && (
              <>
                <Carte
                  points={resultat.stations.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, texte: prixLitre(s.prix) }))}
                  repere={[trajet.de, trajet.vers]}
                  france={trajet.france && liste.every((s) => paysDeId(s.id) === "FR")}
                  choisi={choisi}
                  choisir={setChoisi}
                />
                {liste.filter((s) => s.id === choisi).map(carteStation)}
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
            <PartagerMoinsChere stations={liste} carburant={resultat.carburant} />
            {liste.length > 0 && (
              <p className="px-1 text-sm text-gris">
                {resultat.source === "IGN" ? t("Itinéraire : IGN, Géoplateforme.") : "© TomTom."}{" "}
                {t("L'écart est mesuré à vol d'oiseau depuis la route : le vrai détour peut être plus long, surtout depuis une autoroute. Les sources des prix sont dans l'onglet Infos.")}{" "}
                {t("Le prix affiché à la pompe fait foi.")}
              </p>
            )}
            {resultat.sansPrix.length > 0 && (
              <div className="space-y-3">
                <h3 className="px-1 pt-2 text-lg font-extrabold">{t("Autres stations sur la route, sans prix connu")}</h3>
                <ListeLieux lieux={resultat.sansPrix} source="TomTom" vers={trajet.vers} poidsLourd={poidsLourd} />
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
