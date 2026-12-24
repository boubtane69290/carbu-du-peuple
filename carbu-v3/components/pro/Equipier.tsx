"use client";

import { FicheEquipe } from "@/components/pro/Equipe16";
import { useState } from "react";
import { Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { delai, niveauDate, texteDate } from "@/lib/echeances";
import { type Habilitation, MATERIEL, type Materiel, type Membre, type PropsPro, VALIDITES } from "@/lib/pro";
import { t as T } from "@/lib/langue";

const lien = "h-11 font-semibold underline underline-offset-4";

export function ListeValidites({ liste }: { liste: Habilitation[] }) {
  return (
    <ul className="space-y-1">
      {liste.map((h) => {
        const n = niveauDate(h.le);
        return (
          <li key={h.type} className={`border-s-4 ps-3 ${n < 2 ? "border-s-perte" : n === 2 ? "border-s-signal" : "border-s-gain"}`}>
            <p className="font-semibold">{VALIDITES[h.type]}</p>
            <p className={n < 2 ? "font-semibold text-perte" : "text-gris"}>{texteDate(h.le)}{n < 3 && `. ${delai(h.le)}`}</p>
          </li>
        );
      })}
    </ul>
  );
}

const nomMateriel = (m: Materiel) => [m.libelle || MATERIEL[m.type], m.fin && T("fin {a}", { a: m.fin })].filter(Boolean).join(", ");

export function ListeMateriel({ liste, faire }: { liste: Materiel[]; faire?: PropsPro["faire"] }) {
  const statut = (m: Materiel, s: string, texte: string) => faire!("materiel_statut", { p_materiel: m.id, p_statut: s }, texte);
  return (
    <ul className="divide-y divide-trait">
      {liste.map((m) => {
        const desactivable = m.type === "carte_carburant" || m.type === "badge";
        return (
          <li key={m.id} className="py-2">
            <p className="font-semibold">{nomMateriel(m)}</p>
            <p className="text-gris">{T("{a}Confié le {b}", { a: (m.libelle && `${MATERIEL[m.type]}. `) || "", b: texteDate(m.remis) })}</p>
            {m.desactive ? <p className="font-semibold text-gain">{T("Désactivé")}</p> : m.a_desactiver && <p className="font-semibold text-perte">{T("À désactiver chez le fournisseur")}</p>}
            {faire && (
              <div className="flex flex-wrap gap-x-4">
                <button type="button" className={lien} onClick={() => statut(m, "rendu", T("Noté comme rendu."))}>{T("Rendu")}</button>
                {desactivable && !m.a_desactiver && <button type="button" className={`${lien} text-perte`} onClick={() => statut(m, "a_desactiver", T("À désactiver. Appelez maintenant le fournisseur de la carte."))}>{T("À désactiver")}</button>}
                {m.a_desactiver && !m.desactive && <button type="button" className={lien} onClick={() => statut(m, "desactive", T("Désactivé."))}>{T("C'est désactivé")}</button>}
                {m.a_desactiver && <button type="button" className={lien} onClick={() => statut(m, "remis", T("De nouveau en service."))}>{T("Remettre en service")}</button>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Dates de validité et matériel d'une personne, sur sa fiche. */
export default function Equipier(p: { m: Membre } & PropsPro) {
  const { m, t, faire } = p;
  const [ajout, setAjout] = useState<"" | "validite" | "materiel">("");
  const [type, setType] = useState("");
  const [le, setLe] = useState("");
  const [nom, setNom] = useState("");
  const [fin, setFin] = useState("");
  const validites = t.habilitations.filter((h) => h.membre === m.id);
  const materiel = t.materiel.filter((x) => x.membre === m.id);
  const ouvrir = (a: typeof ajout, premier: string) => {
    setAjout(a);
    setType(premier);
    setLe("");
    setNom("");
    setFin("");
  };
  return (
    <div className="space-y-5">
      <FicheEquipe {...p} membre={m.id} />
      <section className="space-y-2">
        <h4 className="font-extrabold">{T("Permis et habilitations")}</h4>
        {validites.length === 0 && <p>{T("Aucune date enregistrée.")}</p>}
        <ListeValidites liste={validites} />
        {ajout === "validite" ? (
          <Formulaire
            bouton={T("Enregistrer la date")}
            annuler={() => setAjout("")}
            envoyer={async () => {
              if (!le) return T("Indiquez la date de fin de validité.");
              if (await faire("habilitation", { p_membre: m.id, p_type: type, p_expire: le }, T("Date enregistrée."))) setAjout("");
            }}
          >
            <Choix nom={T("Document")} valeur={type} changer={setType} options={Object.entries(VALIDITES)} />
            <Texte nom={T("Valable jusqu'au")} type="date" valeur={le} changer={setLe} />
            <p className="text-sm text-gris">{T("La date suffit. En France, un employeur ne peut pas garder la copie du permis d'un salarié.")}</p>
            {validites.some((h) => h.type === type) && (
              <Bouton style="danger" onClick={async () => (await faire("habilitation", { p_membre: m.id, p_type: type, p_expire: null }, T("Date supprimée."))) && setAjout("")}>{T("Supprimer cette date")}</Bouton>
            )}
          </Formulaire>
        ) : (
          <Bouton style="clair" onClick={() => ouvrir("validite", "permis")}>{T("Ajouter ou changer une date")}</Bouton>
        )}
      </section>

      <section className="space-y-2">
        <h4 className="font-extrabold">{T("Matériel confié")}</h4>
        {materiel.length === 0 && <p>{T("Rien pour le moment.")}</p>}
        <ListeMateriel liste={materiel} faire={faire} />
        {materiel.some((x) => !x.a_desactiver && (x.type === "carte_carburant" || x.type === "badge")) && (
          <Bouton
            style="danger"
            onClick={() => confirm(T("Marquer toutes les cartes et tous les badges de {a} « à désactiver » ?", { a: m.nom })) && faire("depart", { p_membre: m.id }, T("À désactiver. Appelez maintenant les fournisseurs pour bloquer les cartes."))}
          >{T("Tout désactiver (départ ou vol)")}</Bouton>
        )}
        {ajout === "materiel" ? (
          <Formulaire
            bouton={T("Enregistrer le matériel")}
            annuler={() => setAjout("")}
            envoyer={async () => {
              if (await faire("materiel", { p_membre: m.id, p_type: type, p_nom: nom, p_fin: fin }, T("Matériel enregistré."))) setAjout("");
            }}
          >
            <Choix nom={T("Matériel")} valeur={type} changer={setType} options={Object.entries(MATERIEL)} />
            <Texte nom={T("Précision (facultatif)")} placeholder={T("Carte TotalEnergies")} maxLength={80} valeur={nom} changer={setNom} />
            <Texte nom={T("4 derniers chiffres (facultatif)")} aide={T("Jamais le numéro entier, jamais le code")} maxLength={4} autoCapitalize="characters" valeur={fin} changer={setFin} />
          </Formulaire>
        ) : (
          <Bouton style="clair" onClick={() => ouvrir("materiel", "cle")}>{T("Ajouter du matériel")}</Bouton>
        )}
      </section>
    </div>
  );
}
