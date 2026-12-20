"use client";

import Partager from "@/components/Partager";
import { useEffect, useState } from "react";
import { Bloc, Bouton, carte, Choix, dateHeure, Formulaire, nomVehicule, SousOnglets, Texte } from "@/components/pro/ui";
import { texteDate } from "@/lib/echeances";
import { argent, avecSigne, lireArgent } from "@/lib/monnaie-pro";
import { base, FOURNISSEURS, type PropsPro } from "@/lib/pro";
import { locale, serveur as S, t as T } from "@/lib/langue";

const lien = "flex min-h-11 items-center font-semibold underline underline-offset-4";

/** Demande de devis déjà écrite, à relire dans la messagerie. */
function Devis({ t }: PropsPro) {
  const [vehicule, setVehicule] = useState("");
  const [travaux, setTravaux] = useState("");
  const [a, setA] = useState("");
  const v = t.vehicules.find((x) => x.id === vehicule);
  const garages = t.fournisseurs.filter((f) => f.type === "garage" && f.email);
  const corps = v && T("Bonjour,\n\nPouvez-vous m'envoyer un devis pour ce véhicule ?\n\nVéhicule : {a}\nKilométrage : {b} km\nCarburant : {c}\nTravaux : {d}\n\nMerci de préciser le délai et la durée d'immobilisation.\n\nCordialement,\n{e}\n{f}", { a: nomVehicule(v), b: v.km.toLocaleString(locale()), c: [v.carburant, v.carburant2].filter(Boolean).map((x) => S(x)).join(" + "), d: travaux, e: t.moi.nom, f: t.structure.nom });
  return (
    <Bloc titre={T("Demander un devis")} range>
      <div className={carte}>
        {garages.length > 0 && <Choix nom={T("Garage")} valeur={a} changer={setA} vide={T("Je choisirai dans l'email")} options={garages.map((f) => [f.email, f.nom])} />}
        <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={t.vehicules.map((x) => [x.id, nomVehicule(x)])} />
        <Texte nom={T("Travaux")} placeholder={T("Plaquettes de frein avant")} maxLength={300} valeur={travaux} changer={setTravaux} />
        {v && travaux.trim() ? (
          <>
            <a className="flex min-h-12 items-center justify-center rounded-lg bg-asphalte px-4 font-semibold text-white" href={`mailto:${encodeURIComponent(a)}?subject=${encodeURIComponent(`Demande de devis, ${v.plaque}`)}&body=${encodeURIComponent(corps!)}`}>{T("Préparer l'email")}</a>
            <Partager large texte={() => [corps]} />
          </>
        ) : (
          <p className="text-sm text-gris">{T("Choisissez le véhicule et décrivez les travaux : l'email s'écrit tout seul.")}</p>
        )}
      </div>
    </Bloc>
  );
}

function Fournisseurs({ t, faire }: PropsPro) {
  const [ouvert, setOuvert] = useState(false);
  const [type, setType] = useState("garage");
  const [nom, setNom] = useState("");
  const [tel, setTel] = useState("");
  const [email, setEmail] = useState("");
  return (
    <Bloc titre={T("Garages et fournisseurs")} range nombre={t.fournisseurs.length}>
      {t.fournisseurs.map((f) => (
        <div key={f.id} className={carte}>
          <div>
            <h3 className="text-lg font-semibold">{f.nom}</h3>
            <p className="text-gris">{FOURNISSEURS[f.type]}</p>
            <div className="flex flex-wrap gap-x-4">
              {f.telephone && <a className={lien} href={`tel:${f.telephone.replace(/[^\d+]/g, "")}`}>{f.telephone}</a>}
              {f.email && <a className={`${lien} wrap-anywhere`} href={`mailto:${f.email}`}>{f.email}</a>}
              <Partager texte={() => [f.nom, FOURNISSEURS[f.type], f.telephone, f.email]} />
              <button type="button" className={`${lien} text-perte`} onClick={() => confirm(T("Supprimer {a} ?", { a: f.nom })) && faire("fournisseur", { p_structure: t.structure.id, p_id: f.id, p_type: f.type, p_nom: null, p_telephone: "", p_email: "" }, T("Supprimé."))}>{T("Supprimer")}</button>
            </div>
          </div>
        </div>
      ))}
      {ouvert ? (
        <div className={carte}>
          <Formulaire
            bouton={T("Enregistrer")}
            annuler={() => setOuvert(false)}
            envoyer={async () => {
              if (nom.trim().length < 2) return T("Indiquez le nom.");
              if (await faire("fournisseur", { p_structure: t.structure.id, p_id: null, p_type: type, p_nom: nom, p_telephone: tel, p_email: email }, T("Enregistré."))) {
                setOuvert(false);
                setNom("");
                setTel("");
                setEmail("");
              }
            }}
          >
            <Choix nom={T("Type de fournisseur")} valeur={type} changer={setType} options={Object.entries(FOURNISSEURS)} />
            <Texte nom={T("Nom du fournisseur")} maxLength={120} valeur={nom} changer={setNom} />
            <Texte nom={T("Téléphone")} type="tel" placeholder={T("Facultatif")} valeur={tel} changer={setTel} />
            <Texte nom={T("Email")} type="email" placeholder={T("Facultatif")} valeur={email} changer={setEmail} />
          </Formulaire>
        </div>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Ajouter un fournisseur")}</Bouton>
      )}
    </Bloc>
  );
}

function Sinistres({ t, faire }: PropsPro) {
  const [ouvert, setOuvert] = useState(false);
  const [vehicule, setVehicule] = useState("");
  const [le, setLe] = useState("");
  const [detail, setDetail] = useState("");
  const [cout, setCout] = useState("");
  const [franchise, setFranchise] = useState("");
  const noms = new Map(t.vehicules.map((v) => [v.id, nomVehicule(v)]));
  const n = (s: string) => (s.trim() ? lireArgent(s) : 0);
  return (
    <Bloc titre={T("Sinistres")} range nombre={t.sinistres.length}>
      {t.sinistres.length > 0 && (
        <p>{T("Réparations : {a}. Franchises payées : {b}.", { a: argent(t.sinistres.reduce((s, x) => s + x.cout, 0)), b: argent(t.sinistres.reduce((s, x) => s + x.franchise, 0)) })}</p>
      )}
      {t.sinistres.map((x) => (
        <div key={x.id} className={`${carte} ${x.clos ? "" : "border-s-8 border-s-signal"}`}>
          <div>
            <h3 className="font-semibold">{x.detail}</h3>
            <p className="text-gris">{[noms.get(x.vehicule) ?? T("Véhicule retiré"), texteDate(x.le), T("réparation {a}", { a: argent(x.cout) }), T("franchise {a}", { a: argent(x.franchise) }), x.clos && T("terminé")].filter(Boolean).join(", ")}</p>
          </div>
          <Partager texte={() => [T("Sinistres"), noms.get(x.vehicule), texteDate(x.le), x.detail, T("réparation {a}", { a: argent(x.cout) }), T("franchise {a}", { a: argent(x.franchise) })]} />
          {!x.clos && (
            <Bouton
              style="clair"
              onClick={() => {
                const s = prompt(avecSigne(T("Coût final de la réparation (€) :")), String(x.cout).replace(".", ","));
                if (s !== null && lireArgent(s) >= 0) faire("sinistre_clos", { p_sinistre: x.id, p_cout: lireArgent(s) }, T("Sinistre terminé."));
              }}
            >{T("C'est terminé")}</Bouton>
          )}
        </div>
      ))}
      {ouvert ? (
        <div className={carte}>
          <Formulaire
            bouton={T("Enregistrer le sinistre")}
            annuler={() => setOuvert(false)}
            envoyer={async () => {
              if (!vehicule) return T("Choisissez le véhicule.");
              if (!le) return T("Indiquez la date du sinistre.");
              if (!(n(cout) >= 0) || !(n(franchise) >= 0)) return T("Vérifiez les montants.");
              if (await faire("sinistre", { p_vehicule: vehicule, p_le: le, p_detail: detail, p_cout: n(cout), p_franchise: n(franchise) }, T("Sinistre enregistré."))) {
                setOuvert(false);
                setDetail("");
                setCout("");
                setFranchise("");
              }
            }}
          >
            <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={[...noms]} />
            <Texte nom={T("Date du sinistre")} type="date" valeur={le} changer={setLe} />
            <Texte nom={T("Que s'est-il passé ?")} maxLength={300} valeur={detail} changer={setDetail} />
            <div className="grid grid-cols-2 gap-3">
              <Texte nom={avecSigne(T("Réparation (€)"))} inputMode="decimal" placeholder={T("Estimation")} valeur={cout} changer={setCout} />
              <Texte nom={avecSigne(T("Franchise (€)"))} inputMode="decimal" valeur={franchise} changer={setFranchise} />
            </div>
          </Formulaire>
        </div>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Ajouter un sinistre")}</Bouton>
      )}
    </Bloc>
  );
}

interface Passe {
  faits: { quand: string; vehicule: string; libelle: string; cout: number | null; garage: string | null }[];
  pannes: { quand: string; vehicule: string | null; categorie: string; texte: string; regle: string | null }[];
}

/** Interventions faites avec leur prix, et pannes par catégorie. */
export function Passees({ t }: PropsPro) {
  const [p, setP] = useState<Passe | null>(null);
  const [erreur, setErreur] = useState("");
  const [vue, setVue] = useState<"faits" | "pannes">("faits");
  const [vehicule, setVehicule] = useState("");
  useEffect(() => {
    base<Passe>("interventions", { p_structure: t.structure.id }).then(setP, (e) => setErreur((e as Error).message));
  }, [t.structure.id]);
  if (erreur) return <p role="alert" className="text-perte">{erreur}</p>;
  if (!p) return <p role="status">{T("Un instant…")}</p>;
  const noms = new Map(t.vehicules.map((v) => [v.id, nomVehicule(v)]));
  const faits = p.faits.filter((x) => !vehicule || x.vehicule === vehicule);
  const pannes = p.pannes.filter((x) => !vehicule || x.vehicule === vehicule);
  const parCategorie = [...pannes.reduce((m, x) => m.set(x.categorie || T("Sans catégorie"), (m.get(x.categorie || T("Sans catégorie")) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  // Même intervention, prix différents : le moins cher d'abord.
  const prix = [...faits.filter((x) => x.cout).reduce((m, x) => m.set(x.libelle, [...(m.get(x.libelle) ?? []), x]), new Map<string, typeof faits>())].filter(([, l]) => l.length > 1);
  return (
    <Bloc titre={T("Ce qui a été fait")}>
      <SousOnglets nom={T("Historique d'entretien")} valeur={vue} changer={setVue} choix={[["faits", T("Entretiens")], ["pannes", T("Pannes")]]} />
      <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Tous")} options={[...noms]} />
      {vue === "faits" && prix.map(([libelle, l]) => (
        <div key={libelle} className={carte}>
          <h3 className="font-semibold">{T("{a} : prix payés", { a: S(libelle) })}</h3>
          <ul>
            {[...l].sort((a, b) => a.cout! - b.cout!).slice(0, 5).map((x, i) => (
              <li key={i}><strong className="font-semibold">{argent(x.cout!)}</strong>, {x.garage ?? T("garage non noté")}, {new Date(x.quand).toLocaleDateString(locale())}</li>
            ))}
          </ul>
        </div>
      ))}
      {vue === "pannes" && parCategorie.length > 0 && <p className="font-semibold">{parCategorie.map(([c, n]) => `${S(c)} : ${n}`).join(", ")}</p>}
      <ul className="divide-y divide-trait rounded-lg border border-trait bg-white empty:hidden">
        {vue === "faits"
          ? faits.map((x, i) => (
              <li key={i} className="px-4 py-3">
                <p className="font-semibold">{S(x.libelle)}</p>
                <p className="text-gris">{[new Date(x.quand).toLocaleDateString(locale()), noms.get(x.vehicule), x.garage, x.cout !== null && argent(x.cout)].filter(Boolean).join(", ")}</p>
              </li>
            ))
          : pannes.map((x, i) => (
              <li key={i} className="px-4 py-3">
                <p className="wrap-anywhere">{x.texte}</p>
                <p className="text-gris">{[S(x.categorie), x.vehicule && noms.get(x.vehicule), dateHeure(x.quand), x.regle ? T("réglé") : T("en cours")].filter(Boolean).join(", ")}</p>
              </li>
            ))}
      </ul>
      {(vue === "faits" ? faits : pannes).length > 0 && (
        <Partager
          large
          nom={T("Partager cet historique")}
          texte={() => [
            vehicule ? noms.get(vehicule) : t.structure.nom,
            ...(vue === "faits"
              ? faits.map((x) => [new Date(x.quand).toLocaleDateString(locale()), !vehicule && noms.get(x.vehicule), S(x.libelle), x.garage, x.cout !== null && argent(x.cout)].filter(Boolean).join(", "))
              : pannes.map((x) => [dateHeure(x.quand), !vehicule && x.vehicule && noms.get(x.vehicule), x.texte, x.regle ? T("réglé") : T("en cours")].filter(Boolean).join(", "))),
          ]}
        />
      )}
      {(vue === "faits" ? faits : pannes).length === 0 && <p>{T("Rien pour le moment.")}</p>}
    </Bloc>
  );
}

export default function Garages(p: PropsPro) {
  return (
    <div className="space-y-2.5">
      <Devis {...p} />
      <Fournisseurs {...p} />
      <Sinistres {...p} />
    </div>
  );
}
