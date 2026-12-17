"use client";

import { useState } from "react";
import { Bloc, Bouton, carte, dateHeure, enKmPro, entier, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import { demanderPosition } from "@/lib/lieux";
import type { PropsPro, Vehicule } from "@/lib/pro";

const SANS_POSITION = { p_lat: null, p_lng: null, p_precision: null };

/** Position lue une seule fois, au moment de l'appui. */
async function position() {
  const { coords } = await demanderPosition("Vous pouvez aussi demander la clôture à votre responsable.", true);
  return { p_lat: coords.latitude, p_lng: coords.longitude, p_precision: coords.accuracy };
}

function EnCours({ v, t, faire }: { v: Vehicule } & PropsPro) {
  const trajet = v.trajet!;
  const [action, setAction] = useState<"" | "deposer" | "domicile" | "demander" | "probleme">("");
  const [km, setKm] = useState("");
  const [texte, setTexte] = useState("");
  const fermer = () => {
    setAction("");
    setTexte("");
  };

  return (
    <article className={`${carte} border-s-8 ${trajet.pause ? "border-s-signal" : "border-s-gain"}`}>
      <div>
        <h3 className="text-xl font-semibold">{nomVehicule(v)}</h3>
        <p>
          {trajet.pause ? "En pause. Vous restez responsable du véhicule." : "Vous êtes responsable de ce véhicule."}
        </p>
        <p className="text-gris">Pris {dateHeure(trajet.debut!)}, à {enKmPro(trajet.km!)}</p>
        {trajet.demande && <p className="font-semibold">Demande de clôture envoyée à votre responsable.</p>}
      </div>

      {action === "" && (
        <div className="space-y-2">
          <Bouton onClick={() => setAction("deposer")}>Déposer le véhicule</Bouton>
          {t.moi.domicile && <Bouton style="clair" onClick={() => setAction("domicile")}>Rentrer chez moi avec</Bouton>}
          <Bouton style="clair" onClick={() => faire("pause", { p_attribution: trajet.id, p_en_pause: !trajet.pause })}>
            {trajet.pause ? "Reprendre la tournée" : "Faire une pause"}
          </Bouton>
          <Bouton style="clair" onClick={() => setAction("probleme")}>Signaler un problème</Bouton>
        </div>
      )}

      {(action === "deposer" || action === "domicile") && (
        <Formulaire
          bouton={action === "deposer" ? "Confirmer le dépôt" : "Confirmer le retour au domicile"}
          annuler={fermer}
          envoyer={async () => {
            const n = entier(km);
            if (n === null) return "Indiquez le kilométrage du compteur.";
            const ici = action === "deposer" ? await position() : SANS_POSITION;
            await faire("deposer", { p_attribution: trajet.id, p_km: n, ...ici, p_domicile: action === "domicile" }, "Véhicule déposé.");
          }}
        >
          <Texte nom="Kilométrage du compteur" aide={`Dernier relevé : ${enKmPro(v.km)}`} inputMode="numeric" valeur={km} changer={setKm} />
          <p className="text-[0.95rem] text-gris">
            {action === "deposer"
              ? "Votre position est lue une seule fois, pour vérifier que vous êtes au dépôt. Elle n'est pas enregistrée."
              : "Votre position n'est pas lue."}
          </p>
          {action === "deposer" && !trajet.demande && (
            <Bouton style="clair" onClick={() => setAction("demander")}>Je ne peux pas aller au dépôt</Bouton>
          )}
        </Formulaire>
      )}

      {action === "demander" && (
        <Formulaire
          bouton="Demander la clôture"
          annuler={fermer}
          envoyer={async () => {
            if (!texte.trim()) return "Expliquez où se trouve le véhicule.";
            if (await faire("demander_cloture", { p_attribution: trajet.id, p_motif: texte }, "Demande envoyée.")) fermer();
          }}
        >
          <Texte nom="Où est le véhicule, et pourquoi ?" maxLength={300} valeur={texte} changer={setTexte} />
        </Formulaire>
      )}

      {action === "probleme" && (
        <Formulaire
          bouton="Envoyer"
          annuler={fermer}
          envoyer={async () => {
            if (!texte.trim()) return "Décrivez le problème.";
            if (await faire("message", { p_structure: t.structure.id, p_type: "probleme", p_a: null, p_vehicule: v.id, p_texte: texte }, "Problème signalé.")) fermer();
          }}
        >
          <Texte nom="Que se passe-t-il ?" aide="Par exemple : voyant moteur allumé, pneu crevé, choc à l'arrière" maxLength={1000} valeur={texte} changer={setTexte} />
          <p className="font-semibold">En cas de danger, arrêtez-vous dans un endroit sûr avant d'écrire.</p>
        </Formulaire>
      )}
    </article>
  );
}

function Libre({ v, faire }: { v: Vehicule; faire: PropsPro["faire"] }) {
  const [ouvert, setOuvert] = useState(false);
  const [km, setKm] = useState("");
  return (
    <li className={carte}>
      <div>
        <h3 className="text-lg font-semibold">{nomVehicule(v)}</h3>
        <p className="text-gris">
          {enKmPro(v.km)}, {v.carburant}
          {v.hauteur && `, hauteur ${String(v.hauteur).replace(".", ",")} m`}
        </p>
      </div>
      {ouvert ? (
        <Formulaire
          bouton="Confirmer la prise"
          annuler={() => setOuvert(false)}
          envoyer={async () => {
            const n = entier(km);
            if (n === null) return "Indiquez le kilométrage du compteur.";
            // Prendre un véhicule reste possible sans position.
            const { p_lat, p_lng } = await position().catch(() => SANS_POSITION);
            await faire("prendre", { p_vehicule: v.id, p_km: n, p_lat, p_lng }, "Véhicule pris. Bonne route.");
          }}
        >
          <Texte nom="Kilométrage du compteur" aide={`Dernier relevé : ${enKmPro(v.km)}`} inputMode="numeric" valeur={km} changer={setKm} />
          <p className="text-[0.95rem] text-gris">Votre position est lue une seule fois, pour noter le dépôt de départ. Elle n'est pas enregistrée.</p>
        </Formulaire>
      ) : (
        <Bouton onClick={() => setOuvert(true)}>Prendre ce véhicule</Bouton>
      )}
    </li>
  );
}

export default function MaJournee(p: PropsPro) {
  const { t, faire } = p;
  const miens = t.vehicules.filter((v) => v.trajet?.membre === t.moi.id);
  const libres = t.vehicules.filter((v) => !v.trajet);
  const consignes = t.messages.filter((m) => m.pour_moi && !m.lu);

  return (
    <div className="space-y-7">
      {consignes.length > 0 && (
        <Bloc titre="Messages pour vous">
          {consignes.map((m) => (
            <article key={m.id} className={`${carte} border-s-8 border-s-route`}>
              <p className="whitespace-pre-line">{m.texte}</p>
              <p className="text-sm text-gris">
                {m.de}, {dateHeure(m.quand)}
                {m.plaque && `, ${m.plaque}`}
              </p>
              <Bouton onClick={() => faire("message_lu", { p_message: m.id })}>J'ai lu</Bouton>
            </article>
          ))}
        </Bloc>
      )}
      {miens.length > 0 && (
        <Bloc titre={miens.length === 1 ? "Votre véhicule" : "Vos véhicules"}>
          {miens.map((v) => (
            <EnCours key={v.id} v={v} {...p} />
          ))}
        </Bloc>
      )}
      <Bloc titre="Véhicules disponibles">
        {libres.length === 0 ? (
          <p>
            {t.vehicules.length === 0
              ? "Aucun véhicule n'est enregistré. Le responsable peut en ajouter dans l'onglet Gestion."
              : "Tous les véhicules sont pris."}
          </p>
        ) : (
          <ul className="space-y-3">
            {libres.map((v) => (
              <Libre key={v.id} v={v} faire={faire} />
            ))}
          </ul>
        )}
      </Bloc>
    </div>
  );
}
