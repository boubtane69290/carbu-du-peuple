"use client";
// Coin « Poser une question » : des réponses tirées des données de l'espace, sans IA et sans rien envoyer ailleurs.
import { useState } from "react";
import { type LigneAn, somme } from "@/components/pro/BilanAnnee";
import { tva } from "@/components/pro/Tickets";
import { Bloc, Bouton, carte, enKmPro, nomVehicule, Texte } from "@/components/pro/ui";
import { alertes, texteDate } from "@/lib/echeances";
import { langueCourante, locale, serveur as S, t as T } from "@/lib/langue";
import { argent } from "@/lib/monnaie-pro";
import { etatVehicule, moisDe, nomMois } from "@/lib/parc";
import { base, type PropsPro, type Vehicule } from "@/lib/pro";
import { comprendre } from "@/lib/questions";

interface Reponse {
  question: string;
  titre: string;
  lignes: string[];
}
const LIMITE = 12;

export const promesse = () => T("Vos données restent à vous. Elles ne sont ni vendues, ni publiées, et nous ne les envoyons à aucune administration de nous-mêmes. Seule la loi, par exemple la demande d'un juge, peut nous y obliger.");

export default function Questions({ t, droit }: PropsPro) {
  const [texte, setTexte] = useState("");
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const [attente, setAttente] = useState(false);
  const compta = droit("comptabilite");
  const gestion = droit("equipe");
  // L'exemple proposé doit désigner un seul véhicule : son nom s'il est unique, sinon sa plaque.
  const unique = (v: Vehicule) => comprendre(v.nom, langueCourante(), locale(), t.vehicules, []).vehicules.length === 1;
  const nomme = t.vehicules.find((v) => v.nom && unique(v));
  const exemple = nomme?.nom ?? t.vehicules[0]?.plaque;

  const propositions = [
    compta && T("Combien avons-nous dépensé ce mois-ci ?"),
    compta && exemple && T("Combien a coûté {a} cette année ?", { a: exemple }),
    compta && t.structure.tva !== 0 && T("Quelle est la TVA récupérable cette année ?"),
    T("Quels véhicules sont disponibles ?"),
    T("Quels véhicules sont en panne ?"),
    T("Que faut-il renouveler bientôt ?"),
    gestion && T("Comment ajouter un véhicule ?"),
    gestion && T("Comment inviter un conducteur ?"),
    T("Comment noter un plein ?"),
    T("Mes données sont-elles privées ?"),
  ].filter((x): x is string => !!x);

  async function repondre(question: string): Promise<Reponse> {
    const noms = [...new Set([...t.membres.map((m) => m.nom), ...t.tickets.map((x) => x.nom), ...t.vehicules.map((v) => v.trajet?.nom ?? ""), t.moi.nom])].filter(Boolean);
    const q = comprendre(question, langueCourante(), locale(), t.vehicules, noms);
    const choisis = t.vehicules.filter((v) => q.vehicules.includes(v.id));
    const dit = (titre: string, lignes: (string | false | null | undefined)[]) => ({ question, titre, lignes: lignes.filter((x): x is string => !!x) });
    const chemin = (onglet: string, bouton: string) => [T("Ouvrez l'onglet « {a} », puis « {b} ».", { a: onglet, b: bouton })];
    const gestionSeule = T("Seul le responsable peut le faire.");
    const etat = (v: Vehicule) => [nomVehicule(v) + " : " + T(etatVehicule(v, t).nom), v.trajet?.nom].filter(Boolean).join(", ");

    switch (q.sujet) {
      case "aide_vehicule":
        return dit(T("Ajouter un véhicule"), gestion ? chemin(T("Gestion"), T("Ajouter un véhicule")) : [gestionSeule]);
      case "aide_equipe":
        return dit(T("Inviter quelqu'un"), gestion ? chemin(T("Gestion"), T("Inviter quelqu'un")) : [gestionSeule]);
      case "aide_plein":
        return dit(T("Noter un plein"), chemin(T("Tickets"), T("Noter un plein")));
      case "aide_panne":
        return dit(T("Signaler hors service"), chemin(T("Ma journée"), T("Signaler hors service")));
      case "aide_comptable":
        return dit(T("Bilan de l'année"), compta ? chemin(T("Tickets"), T("Bilan de l'année")) : [T("Seules les personnes qui ont le droit « Tickets et TVA » voient les dépenses.")]);
      case "donnees":
        return dit(T("Vos données"), [promesse()]);
      case "libres": {
        const l = (choisis.length ? choisis : t.vehicules).filter((v) => etatVehicule(v, t).nom === "Disponible");
        return dit(T("Véhicules disponibles") + ` (${l.length})`, l.length ? l.map(nomVehicule) : choisis.length ? choisis.map(etat) : [T("Aucun véhicule n'est libre.")]);
      }
      case "panne": {
        const l = (choisis.length ? choisis : t.vehicules).filter((v) => v.statut === "panne" || v.statut === "hors_service");
        return dit(T("En panne") + ` (${l.length})`, l.length ? l.map((v) => [etat(v), v.hs?.texte].filter(Boolean).join(", ")) : choisis.length ? choisis.map(etat) : [T("Aucun véhicule n'est en panne.")]);
      }
      case "echeances": {
        if (choisis.length) {
          const l = t.entretiens.filter((e) => q.vehicules.includes(e.vehicule));
          return dit(choisis.map(nomVehicule).join(", "), l.length ? l.map((e) => `${S(e.libelle)} : ${[e.le && texteDate(e.le), e.km !== null && enKmPro(e.km)].filter(Boolean).join(", ")}`) : [T("Rien de prévu.")]);
        }
        const l = alertes(t, gestion);
        const quand = [T("Expiré ou dépassé"), T("Dans les 7 jours"), T("Bientôt"), ""];
        return dit(T("À renouveler et à entretenir"), l.length ? l.map((a) => `${[S(a.titre), a.qui].filter(Boolean).join(", ")} : ${quand[a.niveau]}`) : [T("Rien à renouveler dans les 30 jours.")]);
      }
      case "conso": {
        const l = t.consos.filter((c) => !choisis.length || q.vehicules.includes(c.vehicule));
        return dit(T("Consommation réelle"), l.length
          ? l.map((c) => {
              const v = t.vehicules.find((x) => x.id === c.vehicule)!;
              return `${nomVehicule(v)} : ${(c.recente ?? c.moyenne).toLocaleString(locale(), { maximumFractionDigits: 1 })} ${v.carburant === "Électrique" ? T("kWh/100 km") : T("L/100 km")}`;
            })
          : [T("Elle s'affiche dès qu'un véhicule a deux pleins notés avec le kilométrage.")]);
      }
      case "qui": {
        const siens = q.personne ? t.vehicules.filter((v) => v.trajet?.nom === q.personne) : [];
        if (q.personne && !choisis.length) return dit(q.personne, siens.length ? siens.map(etat) : [T("Aucun véhicule en ce moment.")]);
        const l = choisis.length ? choisis : t.vehicules.filter((v) => v.trajet);
        return dit(choisis.length ? T("En ce moment") : T("Véhicules utilisés") + ` (${l.length})`, l.length ? l.map((v) => [etat(v), enKmPro(v.km), !v.trajet && v.lieu && S(v.lieu)].filter(Boolean).join(", ")) : [T("Aucun véhicule en ce moment.")]);
      }
      case "cout":
      case "litres":
      case "tva": {
        if (!compta) return dit(T("Dépenses et budget"), [T("Seules les personnes qui ont le droit « Tickets et TVA » voient les dépenses.")]);
        const mois = q.mois && `${q.annee}-${String(q.mois).padStart(2, "0")}`;
        const periode = mois ? nomMois(mois) : String(q.annee);
        const plaques = new Set(choisis.map((v) => v.plaque));
        const dedans = (m: string) => (mois ? m === mois : m.startsWith(`${q.annee}-`));
        let lignes: LigneAn[];
        if (q.personne) {
          // Par personne : les tickets et frais déjà sur l'appareil, 13 mois au plus.
          const vide = { nom: "", nombre: 1, tva: 0, recuperable: 0, litres: 0, kwh: 0 };
          lignes = [
            ...t.tickets.filter((x) => x.nom === q.personne).map((x) => ({ ...vide, mois: moisDe(x.quand), plaque: x.plaque, genre: "carburant", montant: x.montant, recuperable: tva(x).recuperable, [x.carburant === "Électrique" ? "kwh" : "litres"]: x.litres })),
            ...t.frais.filter((x) => x.nom === q.personne).map((x) => ({ ...vide, mois: moisDe(x.quand), plaque: x.plaque, genre: x.type, montant: x.montant, tva: x.tva ?? 0 })),
          ];
        } else lignes = (await base<{ lignes: LigneAn[] }>("annee", { p_structure: t.structure.id, p_annee: q.annee, p_fuseau: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" })).lignes;
        const s = somme(lignes.filter((l) => dedans(l.mois) && (!plaques.size || plaques.has(l.plaque))));
        const titre = [choisis.map(nomVehicule).join(" + "), q.personne, periode].filter(Boolean).join(", ");
        const n = (x: number) => x.toLocaleString(locale(), { maximumFractionDigits: 1 });
        const vieux = !!q.personne && q.annee < new Date().getFullYear() && T("Par personne, seuls les 13 derniers mois sont comptés.");
        if (s.nombre === 0) return dit(titre, [T("Rien de noté pour cette période."), vieux]);
        if (q.sujet === "tva") return dit(titre, [T("TVA récupérable sur le carburant : {a}", { a: argent(s.recuperable) }), s.tvaFactures > 0 && T("TVA notée sur les factures (frais et entretien) : {a}", { a: argent(s.tvaFactures) }), T("À faire valider par votre comptable."), vieux]);
        if (q.sujet === "litres") return dit(titre, [[s.litres > 0 && `${n(s.litres)} L`, s.kwh > 0 && `${n(s.kwh)} kWh`].filter(Boolean).join(", ") || "0 L", T("Carburant {a}", { a: argent(s.carburant) }), vieux]);
        return dit(titre, [`${T("Total")} : ${argent(s.total)}`, T("Carburant {a}, frais {b}, entretien {c}", { a: argent(s.carburant), b: argent(s.frais), c: argent(s.entretien) }), vieux]);
      }
      default:
        return dit(T("Je n'ai pas compris."), [T("Essayez avec le nom d'un véhicule, un mois, ou touchez une question ci-dessous.")]);
    }
  }

  async function demander(question: string) {
    if (!question.trim() || attente) return;
    setTexte(question);
    setAttente(true);
    try {
      setReponse(await repondre(question));
    } catch (e) {
      setReponse({ question, titre: S((e as Error).message), lignes: [] });
    }
    setAttente(false);
  }

  return (
    <Bloc titre={T("Poser une question")} range>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); demander(texte); }}>
        <Texte nom={T("Votre question")} placeholder={T("Un véhicule, un coût, une date…")} enterKeyHint="send" maxLength={200} valeur={texte} changer={setTexte} />
        <Bouton type="submit" disabled={attente}>{attente ? T("Un instant…") : T("Demander")}</Bouton>
      </form>
      <div role="status">
        {reponse && !attente && (
          <div className={carte}>
            <h3 className="text-lg font-extrabold wrap-anywhere first-letter:uppercase">{reponse.titre}</h3>
            {reponse.lignes.slice(0, LIMITE).map((l, i) => <p key={i} className="wrap-anywhere">{l}</p>)}
            {reponse.lignes.length > LIMITE && <p className="text-gris">+ {reponse.lignes.length - LIMITE}</p>}
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {propositions.map((x) => (
          <button key={x} type="button" onClick={() => demander(x)} className="min-h-11 rounded-3xl border border-gris/60 bg-white px-4 py-2 text-start font-semibold">{x}</button>
        ))}
      </div>
      <p className="text-sm text-gris">{T("Les réponses viennent de vos données. Votre question n'est envoyée à personne.")}</p>
    </Bloc>
  );
}
