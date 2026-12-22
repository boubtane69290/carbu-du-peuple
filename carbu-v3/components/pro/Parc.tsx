"use client";
// Réglages d'un véhicule qui ne servent pas tous les jours, et ceux de l'entreprise.
import { useState } from "react";
import { Coche } from "@/components/pro/Accueil";
import { Bloc, Bouton, carte, champ, Champ, Choix, enKmPro, entier, Formulaire, Texte } from "@/components/pro/ui";
import { texteDate } from "@/lib/echeances";
import { telecharger, versTableur } from "@/lib/export-pro";
import { lireNombre } from "@/lib/format";
import { projection } from "@/lib/parc";
import { argent, avecSigne, listeMonnaies, lireArgent } from "@/lib/monnaie-pro";
import { EQUIPEMENTS, MATERIEL, type PropsPro, ROLES, VALIDITES, type Vehicule } from "@/lib/pro";
import { t as T } from "@/lib/langue";

export function Location({ v }: { v: Vehicule }) {
  if (!v.contrat) return null;
  const p = projection(v.contrat, v.km);
  return (
    <p className={p.depasse ? "font-semibold text-perte" : "text-gris"}>{T("Location jusqu'au {a}{b}. {c} faits sur {d}.{e}", { a: texteDate(v.contrat.fin), b: v.contrat.loyer ? T(". Loyer : {a} par mois", { a: argent(v.contrat.loyer) }) : "", c: enKmPro(p.faits), d: enKmPro(v.contrat.km), e: (p.depasse > 0 && " " + T("À ce rythme : {a} de trop à la fin.", { a: enKmPro(p.depasse) })) || "" })}</p>
  );
}

export function FicheParc({ v, t, faire, fermer }: PropsPro & { v: Vehicule; fermer: () => void }) {
  const [depot, setDepot] = useState(v.depot ?? "");
  const [note, setNote] = useState(v.note);
  const [equip, setEquip] = useState(v.equipements);
  const [conso, setConso] = useState(v.conso ? String(v.conso).replace(".", ",") : "");
  const [location, setLocation] = useState(v.contrat !== null);
  const [debut, setDebut] = useState(v.contrat?.debut ?? "");
  const [fin, setFin] = useState(v.contrat?.fin ?? "");
  const [loyer, setLoyer] = useState(v.contrat?.loyer ? String(v.contrat.loyer).replace(".", ",") : "");
  const [kmDebut, setKmDebut] = useState(String(v.contrat?.km_debut ?? ""));
  const [kmInclus, setKmInclus] = useState(String(v.contrat?.km ?? ""));
  return (
    <Formulaire
      bouton={T("Enregistrer ces réglages")}
      annuler={fermer}
      envoyer={async () => {
        let contrat = null;
        if (location) {
          const [a, b] = [entier(kmDebut), entier(kmInclus)];
          if (!debut || !fin || a === null || !b) return T("Complétez le contrat : dates, compteur au départ et kilomètres compris.");
          if (fin <= debut) return T("La fin du contrat doit être après le début.");
          contrat = { debut, fin, loyer: loyer.trim() ? lireArgent(loyer) : null, km_debut: a, km: b };
        }
        const c = conso.trim() ? lireNombre(conso) : null;
        if (c !== null && !(c >= 1 && c <= 150)) return T("La consommation doit être entre 1 et 150.");
        if (await faire("parc", { p_vehicule: v.id, p_depot: depot || null, p_statut: v.statut, p_note: note, p_equipements: equip, p_contrat: contrat, p_conso: c }, T("Réglages enregistrés."))) fermer();
      }}
    >
      {t.depots.length > 0 && <Choix nom={T("Dépôt habituel")} valeur={depot} changer={setDepot} vide={T("Aucun")} options={t.depots.map((d) => [d.id, d.nom])} />}
      <Texte nom={`${T("Consommation notée")} (${v.carburant === "Électrique" ? T("kWh/100 km") : T("L/100 km")})`} placeholder={T("Facultatif")} aide={T("Celle que vous connaissez. Elle sert à repérer un plein anormal tant qu'il y a peu de tickets.")} inputMode="decimal" valeur={conso} changer={setConso} />
      <Champ nom={T("Note pour les conducteurs")} aide={T("Code barrière, bouchon fragile… Visible par qui a le véhicule.")}>
        <textarea className={`${champ} h-24 py-2`} maxLength={500} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
      </Champ>
      <fieldset>
        <legend className="font-semibold">{T("Équipements à bord")}</legend>
        {EQUIPEMENTS.map((x) => (
          <Coche key={x} coche={equip.includes(x)} changer={(b) => setEquip(b ? [...equip, x] : equip.filter((y) => y !== x))}>{T(x)}</Coche>
        ))}
      </fieldset>
      <Coche coche={location} changer={setLocation}>{T("Véhicule en location (LLD, LOA)")}</Coche>
      {location && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={T("Début du contrat")} type="date" valeur={debut} changer={setDebut} />
            <Texte nom={T("Fin du contrat")} type="date" valeur={fin} changer={setFin} />
            <Texte nom={T("Compteur au départ")} inputMode="numeric" valeur={kmDebut} changer={setKmDebut} />
            <Texte nom={T("Km compris en tout")} inputMode="numeric" valeur={kmInclus} changer={setKmInclus} />
          </div>
          <Texte nom={avecSigne(T("Loyer par mois (€)"))} placeholder={T("Facultatif")} inputMode="decimal" valeur={loyer} changer={setLoyer} />
        </>
      )}
    </Formulaire>
  );
}

export function ReglagesEntreprise({ t, faire }: PropsPro) {
  const [ouvert, setOuvert] = useState(false);
  const [regles, setRegles] = useState(t.structure.regles);
  const [annuel, setAnnuel] = useState(t.structure.budget ? String(t.structure.budget).replace(".", ",") : "");
  const [pays, setPays] = useState(t.structure.pays.join(", "));
  const [devise, setDevise] = useState(t.structure.devise ?? "EUR");
  const [taux, setTaux] = useState(String(t.structure.tva ?? 20).replace(".", ","));
  const [controle, setControle] = useState((t.structure.controle ?? []).join("\n"));
  return (
    <Bloc titre={T("Réglages de l'entreprise")} range>
      {ouvert ? (
        <div className={carte}>
          <Formulaire
            bouton={T("Enregistrer les réglages")}
            annuler={() => setOuvert(false)}
            envoyer={async () => {
              const b = annuel.trim() ? lireArgent(annuel) : null;
              if (b !== null && !(b > 0)) return T("Le budget doit être un montant.");
              const codes = pays.toUpperCase().split(/[^A-Z]+/).filter(Boolean);
              if (codes.some((c) => c.length !== 2)) return T("Écrivez les pays avec 2 lettres, par exemple FR, BE, LU.");
              const tva = taux.trim() ? lireNombre(taux) : 0;
              if (!(tva >= 0 && tva <= 40)) return T("Le taux de TVA doit être entre 0 et 40.");
              if (await faire("reglages", { p_structure: t.structure.id, p_regles: regles, p_budget: b, p_pays: codes, p_devise: devise, p_tva: tva, p_controle: controle.split("\n").map((x) => x.trim()).filter(Boolean) }, T("Réglages enregistrés."))) setOuvert(false);
            }}
          >
            <Champ nom={T("Règles affichées à la prise d'un véhicule")} aide={T("Ceinture, téléphone, retour avec le plein…")}>
              <textarea className={`${champ} h-32 py-2`} maxLength={1500} value={regles} onChange={(e) => setRegles(e.currentTarget.value)} />
            </Champ>
            <Champ nom={T("Contrôle avant le départ (un point par ligne)")} aide={T("Le conducteur coche chaque point en prenant le véhicule. Un point qui ne va pas est signalé à l'entretien. Laissez vide pour ne pas demander de contrôle.")}>
              <textarea className={`${champ} h-28 py-2`} maxLength={900} placeholder={[T("Pneus"), T("Feux et clignotants"), T("Niveaux"), T("Propreté"), T("Papiers à bord")].join("\n")} value={controle} onChange={(e) => setControle(e.currentTarget.value)} />
            </Champ>
            {t.structure.devise_fixe ? (
              <p>{T("Monnaie : {a}. Elle ne peut plus changer, car des montants sont déjà enregistrés.", { a: devise })}</p>
            ) : (
              <Choix nom={T("Monnaie de l'entreprise")} valeur={devise} changer={setDevise} options={listeMonnaies()} />
            )}
            <Texte nom={T("TVA sur le carburant (%)")} aide={T("20 en France. Mettez 0 pour ne pas calculer la TVA. Les tickets déjà notés gardent leur taux.")} inputMode="decimal" valeur={taux} changer={setTaux} />
            <Texte nom={avecSigne(T("Budget de l'année, carburant et frais (€)"))} placeholder={T("Facultatif")} inputMode="decimal" valeur={annuel} changer={setAnnuel} />
            <Texte nom={T("Pays où faire le plein est autorisé")} placeholder={T("FR, BE, LU")} aide={T("Laissez vide pour ne rien contrôler.")} valeur={pays} changer={setPays} />
          </Formulaire>
        </div>
      ) : (
        <Bouton style="clair" onClick={() => setOuvert(true)}>{T("Règles, monnaie, budget et pays")}</Bouton>
      )}
      <Bouton
        style="clair"
        onClick={() =>
          telecharger(
            "equipe-et-materiel.csv",
            versTableur(
              [T("Nom"), T("Rôle"), T("Type"), T("Élément"), T("Date"), T("État")],
              t.membres.flatMap((m) => {
                const l = [
                  ...t.habilitations.filter((h) => h.membre === m.id).map((h) => [T("Validité"), VALIDITES[h.type], texteDate(h.le), ""]),
                  ...t.materiel.filter((x) => x.membre === m.id).map((x) => [T("Matériel"), [x.libelle || MATERIEL[x.type], x.fin].filter(Boolean).join(" "), texteDate(x.remis), x.desactive ? T("Désactivé") : x.a_desactiver ? T("À désactiver") : T("Confié")]),
                ];
                return (l.length ? l : [["", "", "", ""]]).map((x) => [m.nom, ROLES[m.role], ...x]);
              }),
            ),
          )
        }
      >{T("Équipe et matériel pour Excel (CSV)")}</Bouton>
    </Bloc>
  );
}
