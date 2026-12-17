"use client";

import { useState } from "react";
import { Bloc, Bouton, carte, champ, Choix, enKmPro, entier, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { lireNombre } from "@/lib/format";
import { demanderPosition } from "@/lib/lieux";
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
      <legend className="font-semibold">Ce que cette personne peut faire</legend>
      <p className="text-sm text-gris">Sans rien cocher, elle peut prendre un véhicule, signaler un problème et noter ses pleins.</p>
      {(Object.keys(DROITS) as Droit[]).map((d) => (
        <label key={d} className={ligne}>
          <input type="checkbox" className="size-6" checked={droits.includes(d)} onChange={(e) => changer(e.currentTarget.checked ? [...droits, d] : droits.filter((x) => x !== d))} />
          {DROITS[d]}
        </label>
      ))}
      <label className={ligne}>
        <input type="checkbox" className="size-6" checked={domicile} onChange={(e) => changerDomicile(e.currentTarget.checked)} />
        Rentrer au domicile avec le véhicule
      </label>
    </fieldset>
  );
}

function Invitation({ m, structure }: { m: Membre; structure: string }) {
  const [copie, setCopie] = useState(false);
  if (m.inscrit) return null;
  if (!m.code) return <p>Invitation expirée. Retirez cette personne, puis invitez-la à nouveau.</p>;
  const lien = `${location.origin}/pro?invitation=${m.code}`;
  const texte = `Bonjour ${m.nom}, ${structure} vous invite sur FULLX. Ouvrez ce lien pour créer votre compte (valable 7 jours) : ${lien}`;
  return (
    <div className="space-y-2">
      <p>Invitation en attente. Envoyez ce lien seulement à cette personne :</p>
      <input readOnly aria-label="Lien d'invitation" className={champ} value={lien} onFocus={(e) => e.currentTarget.select()} />
      <a className="flex min-h-12 items-center justify-center rounded-lg bg-asphalte px-4 font-semibold text-white" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(texte)}`}>
        Envoyer par WhatsApp
      </a>
      <Bouton style="clair" onClick={() => navigator.clipboard?.writeText(texte).then(() => setCopie(true), () => {})}>
        {copie ? "Message copié" : "Copier le message"}
      </Bouton>
    </div>
  );
}

function LigneMembre({ m, t, faire }: { m: Membre } & PropsPro) {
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
      {modifiable &&
        (ouvert ? (
          <>
            <Formulaire
              bouton="Enregistrer les droits"
              annuler={() => setOuvert(false)}
              envoyer={async () => {
                if (await faire("modifier_membre", { p_membre: m.id, p_permissions: droits, p_domicile: domicile, p_actif: true }, "Droits enregistrés.")) setOuvert(false);
              }}
            >
              <Cases droits={droits} changer={setDroits} domicile={domicile} changerDomicile={setDomicile} />
            </Formulaire>
            <Bouton
              style="danger"
              onClick={() =>
                confirm(`Retirer ${m.nom} de l'équipe ? Cette personne n'aura plus accès à votre espace.`) &&
                faire("modifier_membre", { p_membre: m.id, p_permissions: [], p_domicile: false, p_actif: false }, "Personne retirée.")
              }
            >
              Retirer de l'équipe
            </Bouton>
          </>
        ) : (
          <Bouton style="clair" onClick={() => setOuvert(true)}>Modifier</Bouton>
        ))}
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
        bouton="Créer l'invitation"
        annuler={fermer}
        envoyer={async () => {
          if (await faire("inviter", { p_structure: t.structure.id, p_nom: nom, p_role: role, p_permissions: droits, p_domicile: domicile }, "Invitation créée. Envoyez le lien.")) fermer();
        }}
      >
        <Texte nom="Nom et prénom" valeur={nom} changer={setNom} />
        <Choix
          nom="Rôle"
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

function FicheVehicule({ v, t, faire, fermer }: PropsPro & { v?: Vehicule; fermer: () => void }) {
  const virgule = (n?: number | null) => (n == null ? "" : String(n).replace(".", ","));
  const [plaque, setPlaque] = useState(v?.plaque ?? "");
  const [nom, setNom] = useState(v?.nom ?? "");
  const [type, setType] = useState(v?.type ?? "utilitaire");
  const [carburant, setCarburant] = useState(v?.carburant ?? "Gazole");
  const [reservoir, setReservoir] = useState(virgule(v?.reservoir));
  const [hauteur, setHauteur] = useState(virgule(v?.hauteur));
  const [taux, setTaux] = useState(String(v?.tva ?? 100));
  const [km, setKm] = useState(v ? String(v.km) : "");
  const envoyer = (actif: boolean) =>
    faire(
      "enregistrer_vehicule",
      {
        p_structure: t.structure.id, p_id: v?.id ?? null, p_plaque: plaque, p_nom: nom, p_type: type, p_carburant: carburant,
        p_reservoir: nombre(reservoir), p_hauteur: nombre(hauteur), p_tva: nombre(taux), p_km: entier(km), p_actif: actif,
      },
      actif ? "Véhicule enregistré." : "Véhicule retiré.",
    );
  return (
    <div className={carte}>
      <Formulaire
        bouton="Enregistrer le véhicule"
        annuler={fermer}
        envoyer={async () => {
          const pct = nombre(taux);
          if (pct === null || !Number.isInteger(pct) || pct < 0 || pct > 100) return "La TVA récupérable doit être entre 0 et 100 %.";
          if (await envoyer(true)) fermer();
        }}
      >
        <Texte nom="Plaque" placeholder="AB-123-CD" autoCapitalize="characters" maxLength={20} valeur={plaque} changer={setPlaque} />
        <Texte nom="Nom (facultatif)" placeholder="Kangoo blanc" maxLength={60} valeur={nom} changer={setNom} />
        <Choix
          nom="Type"
          valeur={type}
          options={Object.entries(TYPES)}
          changer={(x) => {
            setType(x);
            setTaux(x === "voiture" || x === "deux_roues" ? "80" : "100");
          }}
        />
        <Choix nom="Carburant" valeur={carburant} changer={setCarburant} options={CARBURANTS_PRO.map((c) => [c, c])} />
        <Texte
          nom={carburant === "Électrique" ? "Batterie (kWh)" : "Capacité totale des réservoirs (litres)"}
          aide={type === "poids_lourd" ? "Additionnez les deux réservoirs, et celui du groupe frigo" : undefined}
          inputMode="decimal"
          valeur={reservoir}
          changer={setReservoir}
        />
        <Texte nom="Kilométrage actuel" inputMode="numeric" valeur={km} changer={setKm} />
        <Texte nom="Hauteur en mètres (facultatif)" inputMode="decimal" valeur={hauteur} changer={setHauteur} />
        <Texte nom="TVA récupérable sur le carburant (%)" aide="En général 100 pour un utilitaire, 80 pour une voiture. À confirmer avec votre comptable." inputMode="numeric" valeur={taux} changer={setTaux} />
      </Formulaire>
      {v && (
        <Bouton style="danger" onClick={async () => confirm(`Retirer ${nomVehicule(v)} ?`) && (await envoyer(false)) && fermer()}>
          Retirer ce véhicule
        </Bouton>
      )}
    </div>
  );
}

async function chercherAdresse(texte: string): Promise<{ nom: string; lat: number; lng: number }[]> {
  const rep = await fetch(`https://data.geopf.fr/geocodage/search?${new URLSearchParams({ q: texte, limit: "5" })}`);
  if (!rep.ok) throw new Error();
  const corps = await rep.json();
  return (corps.features ?? []).map((f: any) => ({ nom: f.properties.label, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }));
}

function FicheDepot({ d, t, faire, fermer }: PropsPro & { d?: Depot; fermer: () => void }) {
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
      actif ? "Dépôt enregistré." : "Dépôt retiré.",
    );
  return (
    <div className={carte}>
      <Formulaire
        bouton="Enregistrer le dépôt"
        annuler={fermer}
        envoyer={async () => {
          if (!point) return "Cherchez l'adresse, puis choisissez-la dans la liste.";
          const r = entier(rayon);
          if (r === null || r < 50 || r > 2000) return "Le rayon doit être entre 50 et 2 000 mètres.";
          if (await envoyer(true)) fermer();
        }}
      >
        <Texte nom="Nom du dépôt" placeholder="Entrepôt principal" valeur={nom} changer={setNom} />
        <Texte
          nom="Adresse"
          placeholder="12 rue de l'Industrie, Lyon"
          valeur={adresse}
          changer={(x) => {
            setAdresse(x);
            setPoint(null);
            setChoix([]);
          }}
        />
        {point ? (
          <p className="font-semibold text-gain">Emplacement trouvé.</p>
        ) : (
          <>
            <Bouton
              style="clair"
              onClick={async () => {
                setInfo(null);
                try {
                  const r = adresse.trim().length < 4 ? [] : await chercherAdresse(adresse);
                  setChoix(r);
                  if (r.length === 0) setInfo("Aucune adresse trouvée. Ajoutez la ville.");
                } catch {
                  setInfo("La recherche d'adresse ne répond pas. Réessayez dans une minute.");
                }
              }}
            >
              Chercher l'adresse
            </Bouton>
            <Bouton
              style="clair"
              onClick={async () => {
                setInfo(null);
                try {
                  const { coords } = await demanderPosition("Vous pouvez aussi chercher l'adresse.", true);
                  setPoint({ lat: coords.latitude, lng: coords.longitude });
                } catch (e) {
                  setInfo((e as Error).message);
                }
              }}
            >
              Je suis au dépôt en ce moment
            </Bouton>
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
        <Texte nom="Rayon accepté autour du dépôt (mètres)" inputMode="numeric" valeur={rayon} changer={setRayon} />
      </Formulaire>
      {d && (
        <Bouton style="danger" onClick={async () => confirm(`Retirer le dépôt ${d.nom} ?`) && (await envoyer(false)) && fermer()}>
          Retirer ce dépôt
        </Bouton>
      )}
    </div>
  );
}

export default function Gestion(p: PropsPro & { quitter: () => void; changerEspace?: () => void; supprimerCompte: () => void }) {
  const { t, droit, faire } = p;
  const [ouvert, setOuvert] = useState("");
  const fermer = () => setOuvert("");
  return (
    <div className="space-y-7">
      {droit("equipe") && (
        <>
          <Bloc titre="Dépôts">
            <p>Un véhicule ne peut être déposé que près d'un dépôt. Vous pourrez toujours clôturer un trajet à distance.</p>
            {t.depots.map((d) =>
              ouvert === d.id ? (
                <FicheDepot key={d.id} d={d} fermer={fermer} {...p} />
              ) : (
                <div key={d.id} className={carte}>
                  <div>
                    <h3 className="text-lg font-semibold">{d.nom}</h3>
                    <p>{d.adresse}</p>
                    <p className="text-gris">Rayon de {d.rayon} m</p>
                  </div>
                  <Bouton style="clair" onClick={() => setOuvert(d.id)}>Modifier</Bouton>
                </div>
              ),
            )}
            {ouvert === "depot" ? <FicheDepot fermer={fermer} {...p} /> : <Bouton onClick={() => setOuvert("depot")}>Ajouter un dépôt</Bouton>}
          </Bloc>

          <Bloc titre="Véhicules">
            {t.vehicules.map((v) =>
              ouvert === v.id ? (
                <FicheVehicule key={v.id} v={v} fermer={fermer} {...p} />
              ) : (
                <div key={v.id} className={carte}>
                  <div>
                    <h3 className="text-lg font-semibold">{nomVehicule(v)}</h3>
                    <p className="text-gris">
                      {TYPES[v.type]}, {v.carburant}, {v.reservoir.toLocaleString("fr-FR")} {v.carburant === "Électrique" ? "kWh" : "L"}, {enKmPro(v.km)}
                    </p>
                  </div>
                  <Bouton style="clair" onClick={() => setOuvert(v.id)}>Modifier</Bouton>
                </div>
              ),
            )}
            {ouvert === "vehicule" ? <FicheVehicule fermer={fermer} {...p} /> : <Bouton onClick={() => setOuvert("vehicule")}>Ajouter un véhicule</Bouton>}
          </Bloc>

          <Bloc titre="Équipe">
            <p>
              Avant d'utiliser cet outil, informez vos salariés (et le CSE si vous en avez un) : ce qui est enregistré,
              pourquoi, et pendant combien de temps.
            </p>
            <ul className="space-y-3">
              {t.membres.map((m) => (
                <LigneMembre key={m.id} m={m} {...p} />
              ))}
            </ul>
            {ouvert === "membre" ? <Inviter fermer={fermer} {...p} /> : <Bouton onClick={() => setOuvert("membre")}>Inviter quelqu'un</Bouton>}
          </Bloc>
        </>
      )}

      <Bloc titre="Votre compte">
        <p className="break-words">{emailConnecte()}</p>
        {p.changerEspace && <Bouton style="clair" onClick={p.changerEspace}>Changer de structure</Bouton>}
        <Bouton style="clair" onClick={p.quitter}>Se déconnecter</Bouton>
        {t.moi.role === "patron" ? (
          <Bouton
            style="danger"
            onClick={() => {
              const nom = prompt(`Tout sera effacé : véhicules, équipe, trajets et tickets. C'est définitif. Pour confirmer, écrivez : ${t.structure.nom}`);
              if (nom) faire("supprimer_structure", { p_structure: t.structure.id, p_nom: nom }, "Structure supprimée.");
            }}
          >
            Supprimer la structure
          </Bouton>
        ) : (
          <Bouton style="danger" onClick={p.supprimerCompte}>Supprimer mon compte</Bouton>
        )}
      </Bloc>
    </div>
  );
}
