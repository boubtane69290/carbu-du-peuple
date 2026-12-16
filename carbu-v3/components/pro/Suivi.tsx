"use client";

import { useState } from "react";
import { Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import type { Entretien, PropsPro, Vehicule } from "@/lib/pro";

/** Urgence d'un entretien : en retard, bientôt (1 000 km ou 30 jours), ou plus tard. */
export function urgence(e: Entretien, v: Vehicule | undefined): 0 | 1 | 2 {
  const km = e.km === null || !v ? Infinity : e.km - v.km;
  const jours = e.le === null ? Infinity : (Date.parse(`${e.le}T23:59:59`) - Date.now()) / 86_400_000;
  return km <= 0 || jours < 0 ? 0 : km <= 1000 || jours <= 30 ? 1 : 2;
}

const SUGGESTIONS = ["Vidange", "Contrôle technique", "Pneus", "Freins", "Courroie ou kit chaîne", "AdBlue", "Assurance", "Pneus hiver"];

export default function Suivi({ t, droit, faire }: PropsPro) {
  const entretien = droit("entretien");
  const [a, setA] = useState("");
  const [texte, setTexte] = useState("");
  const [vehicule, setVehicule] = useState("");
  const [libelle, setLibelle] = useState("");
  const [km, setKm] = useState("");
  const [le, setLe] = useState("");

  const parId = new Map(t.vehicules.map((v) => [v.id, v]));
  const problemes = t.messages.filter((m) => m.type === "probleme" && !m.regle);
  const envoyes = t.messages.filter((m) => m.type === "consigne" && !m.pour_moi).slice(0, 10);
  const entretiens = t.entretiens
    .map((e) => ({ e, v: parId.get(e.vehicule), u: urgence(e, parId.get(e.vehicule)) }))
    .sort((x, y) => x.u - y.u || (x.e.le ?? "9").localeCompare(y.e.le ?? "9"));
  const choixVehicules = t.vehicules.map((v): [string, string] => [v.id, nomVehicule(v)]);

  return (
    <div className="space-y-7">
      <Bloc titre="Problèmes signalés">
        {problemes.length === 0 && <p>Aucun problème en cours.</p>}
        {problemes.map((m) => (
          <article key={m.id} className={`${carte} border-l-8 border-l-perte`}>
            <p className="whitespace-pre-line">{m.texte}</p>
            <p className="text-sm text-gris">
              {[m.plaque, m.de, dateHeure(m.quand)].filter(Boolean).join(", ")}
            </p>
            {entretien && (
              <Bouton style="clair" onClick={() => faire("probleme_regle", { p_message: m.id }, "Problème réglé.")}>
                C'est réglé
              </Bouton>
            )}
          </article>
        ))}
      </Bloc>

      <Bloc titre="Envoyer une consigne">
        <div className={carte}>
          <Formulaire
            bouton="Envoyer"
            envoyer={async () => {
              if (!a) return "Choisissez à qui envoyer le message.";
              if (!texte.trim()) return "Écrivez un message.";
              if (await faire("message", { p_structure: t.structure.id, p_type: "consigne", p_a: a, p_vehicule: null, p_texte: texte }, "Message envoyé.")) setTexte("");
            }}
          >
            <Choix nom="À" valeur={a} changer={setA} vide="Choisir" options={t.membres.filter((m) => m.id !== t.moi.id && m.inscrit).map((m) => [m.id, m.nom])} />
            <Texte nom="Message" maxLength={1000} valeur={texte} changer={setTexte} />
          </Formulaire>
        </div>
        {envoyes.length > 0 && (
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {envoyes.map((m) => (
              <li key={m.id} className="px-4 py-3">
                <p>{m.texte}</p>
                <p className="text-sm text-gris">
                  À {m.a}, {m.lu ? `lu ${dateHeure(m.lu)}` : "pas encore lu"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Bloc>

      {entretien && (
        <Bloc titre="Entretien à prévoir">
          {entretiens.length === 0 && <p>Rien de prévu pour le moment.</p>}
          {entretiens.map(({ e, v, u }) => (
            <article key={e.id} className={`${carte} ${u === 0 ? "border-l-8 border-l-perte" : u === 1 ? "border-l-8 border-l-signal" : ""}`}>
              <div>
                <h3 className="text-lg font-semibold">{e.libelle}</h3>
                <p>{v && nomVehicule(v)}</p>
                <p className="text-gris">
                  {[e.km !== null && `À ${enKmPro(e.km)}`, e.le && `avant le ${new Date(`${e.le}T12:00`).toLocaleDateString("fr-FR")}`].filter(Boolean).join(" ou ")}
                </p>
                {u < 2 && <p className="font-semibold">{u === 0 ? "En retard" : "Bientôt"}</p>}
              </div>
              <Bouton style="clair" onClick={() => faire("entretien_fait", { p_entretien: e.id }, "Entretien noté comme fait.")}>
                C'est fait
              </Bouton>
            </article>
          ))}
          <div className={carte}>
            <h3 className="text-lg font-semibold">Ajouter un rappel</h3>
            <Formulaire
              bouton="Ajouter le rappel"
              envoyer={async () => {
                if (!vehicule) return "Choisissez le véhicule.";
                if (km.trim() && entier(km) === null) return "Le kilométrage doit être un nombre.";
                if (await faire("entretien", { p_vehicule: vehicule, p_libelle: libelle, p_km: entier(km), p_le: le || null }, "Rappel ajouté.")) {
                  setLibelle("");
                  setKm("");
                  setLe("");
                }
              }}
            >
              <Choix nom="Véhicule" valeur={vehicule} changer={setVehicule} vide="Choisir" options={choixVehicules} />
              <Texte nom="Entretien" list="entretiens" placeholder="Vidange" maxLength={120} valeur={libelle} changer={setLibelle} />
              <datalist id="entretiens">
                {SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              <Texte nom="À quel kilométrage ?" inputMode="numeric" placeholder="Facultatif" valeur={km} changer={setKm} />
              <Texte nom="Avant quelle date ?" type="date" valeur={le} changer={setLe} />
            </Formulaire>
          </div>
        </Bloc>
      )}
    </div>
  );
}
