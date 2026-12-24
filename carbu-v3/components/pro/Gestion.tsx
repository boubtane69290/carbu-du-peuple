"use client";

import { PapiersEquipe } from "@/components/pro/Papiers55";
import { CarteVisite } from "@/components/pro/Carte35";
import { GestionTournees } from "@/components/pro/Tournees22";
import { AlertesTelephone } from "@/components/pro/Alertes19";
import { AnciensSalaries, cache, CeQuIlVoit } from "@/components/pro/Roles18";
import { GARAGE } from "@/lib/pro";
import { Clients } from "@/components/pro/Clients";
import { CodeQR } from "@/components/pro/CodeQR";
import { affiche } from "@/lib/pro";
import { CeQueJeVois } from "@/components/pro/Modules";
import { FeuilleHeures } from "@/components/pro/Heures";
import { ContenuBord } from "@/components/pro/Chantiers";
import Outils from "@/components/pro/Outils15";
import Logistique from "@/components/pro/Logistique";
import { CRITAIR, PNEUS } from "@/components/pro/InfosVehicule";
import { promesse } from "@/components/pro/Questions";
import Partager from "@/components/Partager";
import { carteMaps } from "@/lib/partage";
import { useState } from "react";
import Equipier, { ListeMateriel, ListeValidites } from "@/components/pro/Equipier";
import { Papiers } from "@/components/pro/Fichiers";
import { FicheParc, Location, ReglagesEntreprise } from "@/components/pro/Parc";
import Projets from "@/components/pro/Projets";
import { Notifications } from "@/components/pro/Messages";
import { Bloc, Bouton, carte, champ, Choix, enKmPro, entier, Formulaire, nomVehicule, PartagerVehicule, Plus, Texte } from "@/components/pro/ui";
import { lireNombre } from "@/lib/format";
import { chercherVilleAilleurs, demanderPosition } from "@/lib/lieux";
import { usePays } from "@/lib/ou";
import { locale, serveur as S, t as T } from "@/lib/langue";
import {
  CARBURANTS_PRO, type Depot, type Droit, DROITS, DROITS_PAR_ROLE, emailConnecte, type Membre, type PropsPro, type Role, ROLES, TYPES, type Vehicule,
} from "@/lib/pro";

const nombre = (s: string) => {
  const n = lireNombre(s);
  return Number.isNaN(n) ? null : n;
};

function Cases({ droits, changer, domicile, changerDomicile }: { droits: Droit[]; changer: (d: Droit[]) => void; domicile: boolean; changerDomicile: (b: boolean) => void }) {
  const ligne = "flex min-h-11 items-center gap-3";
  return (
    <fieldset>
      <legend className="font-semibold">{T("Ce que cette personne peut faire")}</legend>
      <p className="text-sm text-gris">{T("Sans rien cocher, elle peut prendre un véhicule, signaler un problème et noter ses pleins.")}</p>
      {(Object.keys(DROITS) as Droit[]).map((d) => (
        <label key={d} className={ligne}>
          <input type="checkbox" className="size-6" checked={droits.includes(d)} onChange={(e) => changer(e.currentTarget.checked ? [...droits, d] : droits.filter((x) => x !== d))} />
          {DROITS[d]}
        </label>
      ))}
      <label className={ligne}>
        <input type="checkbox" className="size-6" checked={domicile} onChange={(e) => changerDomicile(e.currentTarget.checked)} />{T("Rentrer au domicile avec le véhicule")}</label>
    </fieldset>
  );
}

function Invitation({ m, structure }: { m: Membre; structure: string }) {
  const [copie, setCopie] = useState(false);
  if (m.inscrit) return null;
  if (!m.code) return <p>{T("Invitation expirée. Retirez cette personne, puis invitez-la à nouveau.")}</p>;
  const lien = `${location.origin}/pro?invitation=${m.code}`;
  const texte = T("Bonjour {a}, {b} vous invite sur FULLX. Ouvrez ce lien pour créer votre compte (valable 7 jours) : {c}", { a: m.nom, b: structure, c: lien });
  return (
    <div className="space-y-2">
      <p>{T("Invitation en attente. Envoyez ce lien seulement à cette personne :")}</p>
      <CodeQR texte={lien} legende="Ou faites scanner ce code avec l'appareil photo de son téléphone." />
      <input readOnly aria-label={T("Lien d'invitation")} className={champ} value={lien} onFocus={(e) => e.currentTarget.select()} />
      <a className="flex min-h-12 items-center justify-center rounded-lg bg-asphalte px-4 font-semibold text-white" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(texte)}`}>{T("Envoyer par WhatsApp")}</a>
      <Partager large texte={() => [texte]} />
      <Bouton style="clair" onClick={() => navigator.clipboard?.writeText(texte).then(() => setCopie(true), () => {})}>
        {copie ? T("Message copié") : T("Copier le message")}
      </Bouton>
    </div>
  );
}

function LigneMembre(p: { m: Membre } & PropsPro) {
  const { m, t, faire } = p;
  const [fiche, setFiche] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [droits, setDroits] = useState(m.permissions);
  const [domicile, setDomicile] = useState(m.domicile);
  const modifiable = m.role !== "patron" && m.id !== t.moi.id;
  return (
    <li className={carte}>
      <div>
        <h3 className="text-lg font-semibold">{m.nom}</h3>
        <p className="text-gris">{ROLES[m.role]}</p>
      </div>
      <Invitation m={m} structure={t.structure.nom} />
      <Plus>
        {fiche && <Equipier {...p} />}
        <Bouton style="clair" onClick={() => setFiche(!fiche)}>{fiche ? T("Fermer la fiche") : T("Permis et matériel")}</Bouton>
        {modifiable &&
          (ouvert ? (
            <>
              <Formulaire
                bouton={T("Enregistrer les droits")}
                annuler={() => setOuvert(false)}
                envoyer={async () => {
                  if (await faire("modifier_membre", { p_membre: m.id, p_permissions: droits, p_domicile: domicile, p_actif: true }, T("Droits enregistrés."))) setOuvert(false);
                }}
              >
                <Cases droits={droits} changer={setDroits} domicile={domicile} changerDomicile={setDomicile} />
              </Formulaire>
              <CeQuIlVoit t={t} faire={faire} m={m} />
              <Bouton
                style="danger"
                onClick={() =>
                  confirm(T("Retirer {a} de l'équipe ? Elle n'aura plus accès à votre espace. Ses cartes et badges seront marqués « à désactiver ».", { a: m.nom })) &&
                  faire("modifier_membre", { p_membre: m.id, p_permissions: [], p_domicile: false, p_actif: false }, T("Personne retirée."))
                }
              >{T("Retirer de l'équipe")}</Bouton>
            </>
          ) : (
            <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Modifier les droits")}</Bouton>
          ))}
      </Plus>
    </li>
  );
}

function Inviter({ t, faire, fermer }: PropsPro & { fermer: () => void }) {
  const [nom, setNom] = useState("");
  const [role, setRole] = useState<Role>("conducteur");
  const [droits, setDroits] = useState<Droit[]>([]);
  const [domicile, setDomicile] = useState(false);
  return (
    <div className={carte}>
      <Formulaire
        bouton={T("Créer l'invitation")}
        annuler={fermer}
        envoyer={async () => {
          if (await faire("inviter", { p_structure: t.structure.id, p_nom: nom, p_role: role, p_permissions: droits, p_domicile: domicile }, T("Invitation créée. Envoyez le lien."))) fermer();
        }}
      >
        <Texte nom={T("Nom et prénom")} valeur={nom} changer={setNom} />
        <Choix
          nom={T("Rôle")}
          valeur={role}
          options={(Object.keys(ROLES) as Role[]).filter((r) => r !== "patron").map((r) => [r, ROLES[r]])}
          changer={(r) => {
            setRole(r as Role);
            setDroits(DROITS_PAR_ROLE[r as Role]);
          }}
        />
        <Cases droits={droits} changer={setDroits} domicile={domicile} changerDomicile={setDomicile} />
      </Formulaire>
    </div>
  );
}

/** `modele` : véhicule copié pour en créer un identique ; seule la plaque et le compteur changent. */
function FicheVehicule({ v: existant, modele, t, faire, fermer }: PropsPro & { v?: Vehicule; modele?: Vehicule; fermer: () => void }) {
  const v = existant ?? modele;
  const virgule = (n?: number | null) => (n == null ? "" : String(n).replace(".", ","));
  const [plaque, setPlaque] = useState(existant?.plaque ?? "");
  const [nom, setNom] = useState(v?.nom ?? "");
  const [type, setType] = useState(v?.type ?? "utilitaire");
  const [carburant, setCarburant] = useState(v?.carburant ?? T("Gazole"));
  const [carburant2, setCarburant2] = useState(v?.carburant2 ?? "");
  const [reservoir, setReservoir] = useState(virgule(v?.reservoir));
  const [hauteur, setHauteur] = useState(virgule(v?.hauteur));
  const [taux, setTaux] = useState(String(v?.tva ?? 100));
  const [km, setKm] = useState(existant ? String(existant.km) : "");
  const [etat, setEtat] = useState<string>(v?.etat ?? "non");
  const [critair, setCritair] = useState(v?.critair ?? "");
  const [pneus, setPneus] = useState<string>(v?.pneus ?? "");
  const envoyer = (actif: boolean) =>
    faire(
      "enregistrer_vehicule",
      {
        p_structure: t.structure.id, p_id: existant?.id ?? null, p_plaque: plaque, p_nom: nom, p_type: type, p_carburant: carburant,
        p_reservoir: nombre(reservoir), p_hauteur: nombre(hauteur), p_tva: nombre(taux), p_km: entier(km), p_actif: actif, p_etat: etat,
        p_critair: critair || null, p_pneus: pneus || null,
        p_carburant2: carburant === "Électrique" || carburant2 === carburant ? null : carburant2 || null,
      },
      actif ? T("Véhicule enregistré.") : T("Véhicule retiré."),
    );
  return (
    <div className={carte}>
      <Formulaire
        bouton={T("Enregistrer le véhicule")}
        annuler={fermer}
        envoyer={async () => {
          const pct = nombre(taux);
          if (pct === null || !Number.isInteger(pct) || pct < 0 || pct > 100) return T("La TVA récupérable doit être entre 0 et 100 %.");
          if (await envoyer(true)) fermer();
        }}
      >
        <Texte nom={T("Plaque")} placeholder={T("AB-123-CD")} autoCapitalize="characters" maxLength={20} valeur={plaque} changer={setPlaque} />
        <Texte nom={T("Nom (facultatif)")} placeholder={T("Kangoo blanc")} maxLength={60} valeur={nom} changer={setNom} />
        <Choix
          nom={T("Type")}
          valeur={type}
          options={Object.entries(TYPES)}
          changer={(x) => {
            setType(x);
            setTaux(x === "voiture" || x === "deux_roues" ? "80" : "100");
          }}
        />
        <Choix nom={T("Carburant")} valeur={carburant} changer={setCarburant} options={CARBURANTS_PRO.map((c) => [c, S(c)])} />
        {carburant === "Électrique" ? (
          <p className="text-sm text-gris">{T("Hybride rechargeable : choisissez d'abord l'essence ou le gazole, puis Électrique en deuxième.")}</p>
        ) : (
          <Choix nom={T("Deuxième énergie (hybride, GPL…)")} valeur={carburant2 === carburant ? "" : carburant2} changer={setCarburant2} vide={T("Aucune")} options={CARBURANTS_PRO.filter((c) => c !== carburant).map((c) => [c, S(c)])} />
        )}
        <Texte
          nom={carburant === "Électrique" ? T("Batterie (kWh)") : T("Capacité totale des réservoirs (litres)")}
          aide={type === "poids_lourd" ? T("Additionnez les deux réservoirs, et celui du groupe frigo") : undefined}
          placeholder={T("Facultatif")}
          inputMode="decimal"
          valeur={reservoir}
          changer={setReservoir}
        />
        <Texte nom={T("Kilométrage actuel")} placeholder={T("Facultatif")} inputMode="numeric" valeur={km} changer={setKm} />
        <Texte nom={T("Hauteur en mètres (facultatif)")} inputMode="decimal" valeur={hauteur} changer={setHauteur} />
        <Texte nom={T("TVA récupérable sur le carburant (%)")} aide={T("En général 100 pour un utilitaire, 80 pour une voiture. À confirmer avec votre comptable.")} inputMode="numeric" valeur={taux} changer={setTaux} />
        <Choix nom={T("Vignette Crit'Air")} aide={T("Pour les zones à faibles émissions (ZFE). Elle est écrite sur la vignette collée sur le pare-brise.")} valeur={critair} changer={setCritair} vide={T("Non précisé")} options={CRITAIR.map(([k, n]) => [k, T(n)])} />
        <Choix nom={T("Pneus montés")} valeur={pneus} changer={setPneus} vide={T("Non précisé")} options={PNEUS.map(([k, n]) => [k, T(n)])} />
        <Choix nom={T("Photos à la prise et au retour")} valeur={etat} changer={setEtat} options={[["non", T("Non")], ["proposees", T("Proposées au conducteur")], ["obligatoires", T("Obligatoires (12 photos)")]]} />
        {etat !== "non" && <p className="text-sm text-gris">{T("4 photos autour du véhicule et 1 à l'intérieur. Elles sont effacées après 30 jours, sauf pendant un litige.")}</p>}
      </Formulaire>
      {existant && (
        <Bouton style="danger" onClick={async () => confirm(T("Retirer {a} ? Son historique reste enregistré.", { a: nomVehicule(existant) })) && (await envoyer(false)) && fermer()}>{T("Retirer ce véhicule")}</Bouton>
      )}
    </div>
  );
}

/** Adresse d'un dépôt, au mètre près : en France par l'IGN, ailleurs par la carte mondiale. */
async function chercherAdresse(texte: string, pays: string): Promise<{ nom: string; lat: number; lng: number }[]> {
  if (pays !== "FR") return (await chercherVilleAilleurs(pays, texte)).map((c) => ({ nom: [c.nom, c.departement?.nom].filter(Boolean).join(", "), lat: c.centre!.coordinates[1], lng: c.centre!.coordinates[0] }));
  const rep = await fetch(`https://data.geopf.fr/geocodage/search?${new URLSearchParams({ q: texte, limit: "5" })}`);
  if (!rep.ok) throw new Error();
  const corps = await rep.json();
  return (corps.features ?? []).map((f: any) => ({ nom: f.properties.label, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }));
}

function FicheDepot({ d, t, faire, fermer }: PropsPro & { d?: Depot; fermer: () => void }) {
  const [pays] = usePays();
  const [nom, setNom] = useState(d?.nom ?? "");
  const [adresse, setAdresse] = useState(d?.adresse ?? "");
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(d ?? null);
  const [rayon, setRayon] = useState(String(d?.rayon ?? 150));
  const [choix, setChoix] = useState<{ nom: string; lat: number; lng: number }[]>([]);
  const [info, setInfo] = useState<string | null>(null);
  const envoyer = (actif: boolean) =>
    faire(
      "enregistrer_depot",
      { p_structure: t.structure.id, p_id: d?.id ?? null, p_nom: nom, p_adresse: adresse, p_lat: point?.lat ?? null, p_lng: point?.lng ?? null, p_rayon: entier(rayon), p_actif: actif },
      actif ? T("Dépôt enregistré.") : T("Dépôt retiré."),
    );
  return (
    <div className={carte}>
      <Formulaire
        bouton={T("Enregistrer le dépôt")}
        annuler={fermer}
        envoyer={async () => {
          if (!point) return T("Cherchez l'adresse, puis choisissez-la dans la liste.");
          const r = entier(rayon);
          if (r === null || r < 50 || r > 2000) return T("Le rayon doit être entre 50 et 2 000 mètres.");
          if (await envoyer(true)) fermer();
        }}
      >
        <Texte nom={T("Nom du dépôt")} placeholder={T("Entrepôt principal")} valeur={nom} changer={setNom} />
        <Texte
          nom={T("Adresse")}
          placeholder={T("12 rue de l'Industrie, Lyon")}
          valeur={adresse}
          changer={(x) => {
            setAdresse(x);
            setPoint(null);
            setChoix([]);
          }}
        />
        {point ? (
          <p className="font-semibold text-gain">{T("Emplacement trouvé.")}</p>
        ) : (
          <>
            <Bouton
              style="clair"
              onClick={async () => {
                setInfo(null);
                try {
                  const r = adresse.trim().length < 4 ? [] : await chercherAdresse(adresse, pays);
                  setChoix(r);
                  if (r.length === 0) setInfo(T("Aucune adresse trouvée. Ajoutez la ville."));
                } catch {
                  setInfo(T("La recherche d'adresse ne répond pas. Réessayez dans une minute."));
                }
              }}
            >{T("Chercher l'adresse")}</Bouton>
            <Bouton
              style="clair"
              onClick={async () => {
                setInfo(null);
                try {
                  const { coords } = await demanderPosition(T("Vous pouvez aussi chercher l'adresse."), true);
                  setPoint({ lat: coords.latitude, lng: coords.longitude });
                } catch (e) {
                  setInfo((e as Error).message);
                }
              }}
            >{T("Je suis au dépôt en ce moment")}</Bouton>
          </>
        )}
        <p role="status">{info}</p>
        {choix.length > 0 && !point && (
          <ul className="divide-y divide-trait rounded-lg border border-trait">
            {choix.map((c) => (
              <li key={c.nom}>
                <button
                  type="button"
                  className="min-h-12 w-full px-3 py-2 text-start"
                  onClick={() => {
                    setAdresse(c.nom);
                    setPoint(c);
                    setChoix([]);
                  }}
                >
                  {c.nom}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Texte nom={T("Rayon accepté autour du dépôt (mètres)")} inputMode="numeric" valeur={rayon} changer={setRayon} />
      </Formulaire>
      {d && (
        <Bouton style="danger" onClick={async () => confirm(T("Retirer le dépôt {a} ?", { a: d.nom })) && (await envoyer(false)) && fermer()}>{T("Retirer ce dépôt")}</Bouton>
      )}
    </div>
  );
}

export default function Gestion(p: PropsPro & { quitter: () => void; changerEspace?: () => void; supprimerCompte: () => void }) {
  const { t, droit, faire } = p;
  const [ouvert, setOuvert] = useState("");
  const [papiers, setPapiers] = useState("");
  const aRecuperer = t.materiel.filter((m) => m.parti || (m.a_desactiver && !m.desactive));
  const miens = { validites: t.habilitations.filter((h) => h.membre === t.moi.id), materiel: t.materiel.filter((m) => m.membre === t.moi.id) };
  const fermer = () => setOuvert("");
  return (
    <div className="space-y-2.5">
      {droit("equipe") && (
        <>
          {aRecuperer.length > 0 && (
            <Bloc titre={T("À récupérer ou à désactiver")}>
              <p>{T("FULLX ne bloque pas les cartes : appelez le fournisseur, puis touchez « C'est désactivé ».")}</p>
              {[...new Map(aRecuperer.map((m) => [m.membre, m.nom])).entries()].map(([id, nom]) => (
                <div key={id} className={`${carte} border-s-8 border-s-perte`}>
                  <h3 className="text-lg font-semibold">{nom}</h3>
                  <ListeMateriel liste={aRecuperer.filter((m) => m.membre === id)} faire={faire} />
                </div>
              ))}
            </Bloc>
          )}
          <Bloc titre={T("Dépôts")} range nombre={t.depots.length} ouvert={t.depots.length === 0}>
            <p>{T("Un véhicule ne peut être déposé que près d'un dépôt. Vous pourrez toujours clôturer un trajet à distance.")}</p>
            {t.depots.map((d) =>
              ouvert === d.id ? (
                <FicheDepot key={d.id} d={d} fermer={fermer} {...p} />
              ) : (
                <div key={d.id} className={carte}>
                  <div>
                    <h3 className="text-lg font-semibold">{d.nom}</h3>
                    <p>{d.adresse}</p>
                    <p className="text-gris">{T("Rayon de {a} m", { a: d.rayon })}</p>
                  </div>
                  <Bouton style="clair" onClick={() => setOuvert(d.id)}>{T("Modifier")}</Bouton>
                  <Partager texte={() => [d.nom, d.adresse, carteMaps(d.lat, d.lng)]} />
                </div>
              ),
            )}
            {ouvert === "depot" ? <FicheDepot fermer={fermer} {...p} /> : <Bouton onClick={() => setOuvert("depot")}>{T("Ajouter un dépôt")}</Bouton>}
          </Bloc>

          <Bloc titre={T("Véhicules")} range nombre={t.vehicules.length} ouvert={t.vehicules.length === 0}>
            {t.vehicules.map((v) =>
              ouvert === v.id ? (
                <FicheVehicule key={v.id} v={v} fermer={fermer} {...p} />
              ) : (
                <div key={v.id} className={carte}>
                  <div>
                    <h3 className="text-lg font-semibold">{nomVehicule(v)}</h3>
                    <p className="text-gris">
                      {TYPES[v.type]}, {[v.carburant, v.carburant2].filter(Boolean).map((x) => S(x)).join(" + ")}, {v.reservoir && `${v.reservoir.toLocaleString(locale())} ${v.carburant === "Électrique" ? T("kWh") : "L"}, `}{enKmPro(v.km)}
                    </p>
                  </div>
                  <Location v={v} />
                  <Plus>
                    <PartagerVehicule v={v} />
                    {papiers === v.id && <Papiers v={v} faire={faire} />}
                    <div className="grid grid-cols-2 gap-2">
                      <Bouton style="clair" onClick={() => setPapiers(papiers === v.id ? "" : v.id)}>{papiers === v.id ? T("Fermer") : T("Papiers ({a})", { a: v.documents.length })}</Bouton>
                      <Bouton style="clair" onClick={() => setOuvert(v.id)}>{T("Modifier")}</Bouton>
                      <Bouton style="clair" onClick={() => setOuvert(`parc:${v.id}`)}>{T("Dépôt, note, location")}</Bouton>
                      <Bouton style="clair" onClick={() => setOuvert(`copie:${v.id}`)}>{T("Copier")}</Bouton>
                    </div>
                    {ouvert === `parc:${v.id}` && <><FicheParc v={v} fermer={fermer} {...p} /><ContenuBord {...p} vehicule={v.id} /></>}
                    {ouvert === `copie:${v.id}` && <FicheVehicule modele={v} fermer={fermer} {...p} />}
                  </Plus>
                </div>
              ),
            )}
            {ouvert === "vehicule" ? <FicheVehicule fermer={fermer} {...p} /> : <Bouton onClick={() => setOuvert("vehicule")}>{T("Ajouter un véhicule")}</Bouton>}
          </Bloc>

          <Bloc titre={T("Équipe")} range nombre={t.membres.length}>
            <p>{T("Avant d'utiliser cet outil, informez vos salariés (et le CSE si vous en avez un) : ce qui est enregistré, pourquoi, et pendant combien de temps.")}</p>
            <ul className="space-y-3">
              {t.membres.map((m) => (
                <LigneMembre key={m.id} m={m} {...p} />
              ))}
            </ul>
            <AnciensSalaries t={t} faire={faire} />
            {ouvert === "membre" ? <Inviter fermer={fermer} {...p} /> : <Bouton onClick={() => setOuvert("membre")}>{T("Inviter quelqu'un")}</Bouton>}
          </Bloc>
        </>
      )}
      {(droit("equipe") || droit("trajets") || droit("comptabilite")) && !affiche(t, "chantiers") && <Projets {...p} />}
      {(droit("equipe") || droit("trajets") || droit("entretien") || droit("comptabilite")) && affiche(t, "stock") && <Logistique {...p} />}
      {(droit("equipe") || droit("trajets") || droit("entretien")) && affiche(t, "stock") && <Outils {...p} />}
      {droit("equipe") && affiche(t, "heures") && !cache(t, "heures") && <FeuilleHeures {...p} />}
      {(droit("trajets") || droit("equipe")) && affiche(t, "tournees") && <GestionTournees t={t} faire={faire} />}
      {(droit("trajets") || droit("entretien")) && t.structure.secteur !== GARAGE && t.structure.secteur !== "Agence de location" && (affiche(t, "chantiers") || affiche(t, "devis")) && <Clients {...p} />}
      {droit("equipe") && <CeQueJeVois {...p} />}
      {droit("equipe") && <ReglagesEntreprise {...p} />}
      {miens.validites.length + miens.materiel.length > 0 && (
        <Bloc titre={T("Vos documents et votre matériel")} range nombre={miens.validites.length + miens.materiel.length}>
          <div className={carte}>
            <ListeValidites liste={miens.validites} />
            <ListeMateriel liste={miens.materiel} />
          </div>
        </Bloc>
      )}

      <CarteVisite t={t} />
      {t.moi.role === "patron" && t.membres.length > 1 && <PapiersEquipe t={t} />}
      <Bloc titre={T("Votre compte")} range ouvert={!droit("equipe")}>
        <p className="break-words">{emailConnecte()}</p>
        <p className="text-gris">{promesse()}</p>
        <Notifications discret />
        <AlertesTelephone t={t} faire={faire} droit={droit} />
        {p.changerEspace && <Bouton style="clair" onClick={p.changerEspace}>{T("Changer de structure")}</Bouton>}
        <Bouton style="clair" onClick={p.quitter}>{T("Se déconnecter")}</Bouton>
        {t.moi.role === "patron" ? (
          <Bouton
            style="danger"
            onClick={() => {
              const nom = prompt(T("Tout sera effacé : véhicules, équipe, trajets et tickets. C'est définitif. Pour confirmer, écrivez : {a}", { a: t.structure.nom }));
              if (nom) faire("supprimer_structure", { p_structure: t.structure.id, p_nom: nom }, T("Structure supprimée."));
            }}
          >{T("Supprimer la structure")}</Bouton>
        ) : (
          <Bouton style="danger" onClick={p.supprimerCompte}>{T("Supprimer mon compte")}</Bouton>
        )}
      </Bloc>
    </div>
  );
}
