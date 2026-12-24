"use client";

import { FraisParCategorie } from "@/components/pro/Equipe16";
import CarburantMoinsCher, { noterPrixMin, PleinMoinsCher } from "@/components/pro/Carburant14";
import { BilanDepenses } from "@/components/pro/BilanDepenses";
import { lireFichier, pourEnvoi } from "@/lib/stockage-fichiers";
import Partager from "@/components/Partager";
import { fichierTexte, partagerFichiers } from "@/lib/partage";
import { useState } from "react";
import Corriger from "@/components/pro/Corriger";
import { pasEnDouble } from "@/components/pro/ScanFacture";
import FraisPerso from "@/components/pro/FraisPerso";
import BilanAnnee from "@/components/pro/BilanAnnee";
import { Avances, Comparaison, TvaParCarburant } from "@/components/pro/Finances";
import { ListeFrais, NouveauFrais } from "@/components/pro/Frais";
import { useProjet } from "@/components/pro/Projets";
import RapportMois from "@/components/pro/RapportMois";
import Releve from "@/components/pro/Releve";
import { Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, maintenantLocal, nomVehicule, Plus, SousOnglets, Texte } from "@/components/pro/ui";
import { lireNombre } from "@/lib/format";
import { telecharger, versTableur } from "@/lib/export-pro";
import { lireTicket } from "@/lib/lecture";
import { compresser } from "@/lib/photo";
import { argent, avecSigne, monnaie, lireArgent } from "@/lib/monnaie-pro";
import { accepte } from "@/lib/energies";
import { base, CARBURANTS_PRO, FRAIS, type Frais, type PropsPro, type Ticket } from "@/lib/pro";
import { locale, serveur as S, t as T } from "@/lib/langue";

/** Au centime, un demi-centime vers le haut : le même calcul que la base. Le premier arrondi efface le bruit des décimales de l'ordinateur. */
const arrondi = (n: number) => Math.round(Number((n * 100).toFixed(6))) / 100;
/** TVA contenue dans un montant TTC, au taux du jour où le ticket a été noté, et part récupérable selon le véhicule. */
export function tva(t: Pick<Ticket, "montant" | "tva_pct" | "taux">) {
  const totale = arrondi(t.montant - t.montant / (1 + (t.taux ?? 20) / 100));
  return { totale, recuperable: arrondi((totale * t.tva_pct) / 100) };
}

/** Pleins puis autres frais, dans les mêmes colonnes : une seule feuille à donner au comptable. */
export function versCsv(tickets: Ticket[], frais: Frais[] = []): string {
  const entete = [T("Date"), T("Type"), T("Numéro de facture"), T("Véhicule"), T("Conducteur"), T("Station ou précision"), T("Carburant"), T("Litres ou kWh"), T("Montant TTC"), T("TVA"), T("% récupérable"), T("TVA récupérable"), T("Kilométrage"), T("Chantier ou client"), T("À vérifier"), ...(monnaie() === "EUR" ? [] : [T("Monnaie")])];
  const fin = monnaie() === "EUR" ? [] : [monnaie()];
  const lignes = [
    ...tickets.map((t) => {
      const x = tva(t);
      return { quand: t.quand, l: [T("Carburant"), t.numero ?? "", t.plaque, t.nom, t.station, S(t.carburant), t.litres, t.montant, x.totale, t.tva_pct, x.recuperable, t.km, t.projet, t.a_verifier.map(S).join(" ; ")] };
    }),
    ...frais.map((f) => ({ quand: f.quand, l: [FRAIS[f.type], f.numero ?? "", f.plaque ?? "", f.nom, [f.detail, f.convives && T("Pour : {a}", { a: f.convives })].filter(Boolean).join(" · "), null, null, f.montant, f.tva, null, null, null, f.projet, null] })),
  ].sort((a, b) => b.quand.localeCompare(a.quand));
  return versTableur(entete, lignes.map((x) => [new Date(x.quand).toLocaleString(locale()), ...x.l, ...fin]));
}

/** Ce que coûte chaque chantier, client ou tournée sur la période. */
export function parProjet(tickets: Ticket[], frais: Frais[]) {
  const m = new Map<string, { nom: string; carburant: number; litres: number; frais: number }>();
  const de = (nom: string | null) => {
    const cle = nom ?? "";
    if (!m.has(cle)) m.set(cle, { nom: nom ?? T("Sans chantier ni client"), carburant: 0, litres: 0, frais: 0 });
    return m.get(cle)!;
  };
  for (const t of tickets) {
    de(t.projet).carburant += t.montant;
    if (t.carburant !== "Électrique") de(t.projet).litres += t.litres;
  }
  for (const f of frais) de(f.projet).frais += f.montant;
  return [...m.entries()].sort(([a, x], [b, y]) => Number(a === "") - Number(b === "") || y.carburant + y.frais - x.carburant - x.frais).map(([, x]) => x);
}

/** Photo du ticket, chargée seulement quand on la demande. */
function Photo({ ticket }: { ticket: string }) {
  const [image, setImage] = useState<string | null>(null);
  const [etat, setEtat] = useState<"" | "attente" | "panne">("");
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <div>
        <img src={image} alt={T("Photo du ticket")} className="w-full rounded-lg border border-trait" />
        <Partager nom={T("Partager la photo")} faire={async () => partagerFichiers([new File([await (await fetch(image)).blob()], "ticket.jpg", { type: "image/jpeg" })])} />
      </div>
    );
  }
  return (
    <div>
      <Bouton
        style="clair"
        disabled={etat === "attente"}
        onClick={async () => {
          setEtat("attente");
          try {
            setImage((await lireFichier("ticket", ticket)) ?? "");
          } catch {
            setEtat("panne");
          }
        }}
      >
        {etat === "attente" ? T("Un instant…") : T("Voir la photo")}
      </Bouton>
      {etat === "panne" && <p role="alert" className="mt-1 text-perte">{T("La photo n'a pas pu être chargée. Réessayez.")}</p>}
    </div>
  );
}


const moisDe = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

function NouveauPlein({ t, faire }: PropsPro) {
  const mien = t.vehicules.find((v) => v.trajet?.membre === t.moi.id);
  const [vehicule, setVehicule] = useState(mien?.id ?? "");
  const [quand, setQuand] = useState(maintenantLocal);
  const [station, setStation] = useState("");
  const [carburant, setCarburant] = useState(mien && !mien.carburant2 ? mien.carburant : "");
  const [litres, setLitres] = useState("");
  const [montant, setMontant] = useState("");
  const [km, setKm] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [projet, champProjet, retenir] = useProjet(t, mien?.trajet?.projet);
  const [pays, setPays] = useState(t.structure.pays[0] ?? "");
  const [erreurPhoto, setErreurPhoto] = useState(false);
  const [numero, setNumero] = useState("");
  const [lecture, setLecture] = useState<"" | "attente" | "lu" | "echec">("");

  const pris = t.vehicules.find((v) => v.id === vehicule);
  const prevus = [pris?.carburant, pris?.carburant2].filter((c): c is string => !!c);

  async function lire(image = photo!) {
    setLecture("attente");
    try {
      const r = await lireTicket(image, monnaie());
      if (r.litres === undefined && r.montant === undefined) return setLecture("echec");
      const texte = (n: number) => String(n).replace(".", ",");
      if (r.litres !== undefined) setLitres(texte(r.litres));
      if (r.montant !== undefined) setMontant(texte(r.montant));
      if (r.quand) setQuand(r.quand > maintenantLocal() ? maintenantLocal() : r.quand);
      if (r.numero) setNumero(r.numero);
      if (r.carburant && !carburant) setCarburant(r.carburant);
      setLecture("lu");
    } catch {
      setLecture("echec");
    }
  }
  if (!t.vehicules.length) return <p className="rounded-lg bg-brume p-3">{T("Ajoutez d'abord votre véhicule dans Gestion, « Véhicules ». Pour un péage ou un repas, choisissez « Autre frais ».")}</p>;
  return (
        <Formulaire
          bouton={T("Enregistrer le ticket")}
          envoyer={async () => {
            if (!vehicule) return T("Choisissez le véhicule.");
            if (!carburant) return T("Choisissez le carburant.");
            const l = lireNombre(litres);
            const m = lireArgent(montant);
            if (!(l > 0)) return carburant === "Électrique" ? T("Indiquez le nombre de kWh.") : T("Indiquez le nombre de litres.");
            if (!(m > 0)) return T("Indiquez le montant payé.");
            if (!quand) return T("Indiquez la date et l'heure du ticket.");
            if (km.trim() && entier(km) === null) return T("Le kilométrage doit être un nombre.");
            if (!pasEnDouble(numero, [...t.tickets, ...t.frais].map((x) => x.numero))) return;
            const ok = await faire(
              "ticket",
              { p_vehicule: vehicule, p_quand: new Date(quand).toISOString(), p_station: station, p_carburant: carburant, p_litres: l, p_montant: m, p_km: entier(km), p_photo: photo ? await pourEnvoi(photo) : photo, p_projet: projet, p_pays: pays, p_numero: numero },
              T("Ticket enregistré."),
            );
            if (ok) {
              void noterPrixMin(t, carburant);
              retenir();
              setLitres("");
              setMontant("");
              setKm("");
              setStation("");
              setNumero("");
              setPhoto(null);
              setLecture("");
            }
          }}
        >
          <Choix
            nom={T("Véhicule")}
            valeur={vehicule}
            vide={T("Choisir")}
            options={t.vehicules.map((v) => [v.id, nomVehicule(v)])}
            changer={(id) => {
              setVehicule(id);
              const v = t.vehicules.find((x) => x.id === id);
              setCarburant(v && !v.carburant2 ? v.carburant : ""); // deux énergies : à choisir
            }}
          />
          <Choix nom={T("Carburant")} valeur={carburant} changer={setCarburant} vide={T("Choisir")} options={[...CARBURANTS_PRO].sort((a, b) => Number(prevus.includes(b)) - Number(prevus.includes(a))).map((c) => [c, S(c)])} />
          {carburant && !accepte(prevus, carburant) && (
            <p role="alert" className="rounded-lg border-s-8 border-perte bg-white p-3 font-semibold text-perte">{T("Attention, vous vous trompez peut-être. Ce véhicule prend : {a}.", { a: prevus.map((c) => S(c)).join(" + ") })}</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={carburant === "Électrique" ? T("kWh") : T("Litres")} inputMode="decimal" valeur={litres} changer={setLitres} />
            <Texte nom={avecSigne(T("Montant payé (€)"))} inputMode="decimal" valeur={montant} changer={setMontant} />
          </div>
          <Texte nom={T("Kilométrage")} inputMode="numeric" placeholder={T("Facultatif")} valeur={km} changer={setKm} />
          <Texte nom={T("Station")} placeholder={T("Facultatif")} maxLength={120} valeur={station} changer={setStation} />
          <Texte nom={T("Numéro du ticket ou de la facture")} placeholder={T("Facultatif")} maxLength={40} valeur={numero} changer={setNumero} />
          {champProjet}
          {t.structure.pays.length > 0 && <Choix nom={T("Pays du plein")} valeur={pays} changer={setPays} options={[...new Set([...t.structure.pays, T("FR"), T("BE"), T("LU"), T("DE"), T("CH"), T("IT"), T("ES"), T("PT"), T("NL"), T("GB"), T("AT"), T("PL")])].map((c) => [c, new Intl.DisplayNames(locale(), { type: "region" }).of(c) ?? c])} />}
          <Texte nom={T("Date et heure du ticket")} type="datetime-local" max={maintenantLocal()} valeur={quand} changer={setQuand} />
          <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-gris/60 bg-white px-4 font-semibold focus-within:outline-3 focus-within:outline-route">
            {photo ? T("Changer la photo du ticket") : T("Scanner le ticket ou la facture")}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const champ = e.currentTarget;
                const fichier = champ.files?.[0];
                if (!fichier) return;
                try {
                  const image = await compresser(fichier);
                  setPhoto(image);
                  setErreurPhoto(false);
                  lire(image); // le formulaire se remplit tout seul
                } catch {
                  setErreurPhoto(true);
                }
                champ.value = "";
              }}
            />
          </label>
          {erreurPhoto && <p role="alert" className="text-perte">{T("Cette photo ne peut pas être lue. Essayez-en une autre.")}</p>}
          {photo && (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt={T("Photo du ticket à envoyer")} className="max-h-60 rounded-lg border border-trait" />
              <button type="button" onClick={() => setPhoto(null)} className="h-11 font-semibold underline underline-offset-4">{T("Retirer la photo")}</button>
              <Bouton style="clair" type="button" disabled={lecture === "attente"} onClick={() => lire()}>
                {lecture === "attente" ? T("Lecture du ticket…") : T("Relire la photo")}
              </Bouton>
              <p role="status" className={`mt-1 ${lecture === "lu" ? "font-semibold text-gain" : lecture === "echec" ? "text-perte" : "text-sm text-gris"}`}>
                {lecture === "lu"
                  ? T("Ticket lu. Vérifiez chaque chiffre avant d'enregistrer.")
                  : lecture === "echec"
                    ? T("Le ticket n'a pas pu être lu. Remplissez à la main.")
                    : lecture === "attente"
                      ? T("Cela peut prendre une minute la première fois.")
                      : T("La lecture se fait sur votre téléphone.")}
              </p>
            </div>
          )}
          <p className="text-[0.95rem] text-gris">{T("Gardez le ticket papier : il sert de justificatif.")}</p>
        </Formulaire>
  );
}

/** Carburant d'abord ; les autres frais sont à une touche. */
function Nouveau(p: PropsPro) {
  const [genre, setGenre] = useState<"plein" | "frais">("plein");
  return (
    <Bloc titre={genre === "plein" ? T("Noter un plein") : T("Noter un frais")} range ouvert>
      <SousOnglets nom={T("Type de ticket")} valeur={genre} changer={setGenre} choix={[["plein", T("Carburant")], ["frais", T("Autre frais")]]} />
      <div className={carte}>{genre === "plein" ? <NouveauPlein {...p} /> : <NouveauFrais {...p} />}</div>
    </Bloc>
  );
}

export default function Tickets(p: PropsPro) {
  return <TicketsEtFrais {...p} />;
}

function TicketsEtFrais(p: PropsPro) {
  const { t, droit, faire } = p;
  const compta = droit("comptabilite");
  const mois = [...new Set([...t.tickets, ...t.frais].map((x) => moisDe(x.quand)))].sort().reverse();
  const [choisi, setChoisi] = useState("");
  const [quoi, setQuoi] = useState("tout");
  const actuel = mois.includes(choisi) ? choisi : (mois[0] ?? "");
  const liste = compta ? t.tickets.filter((x) => moisDe(x.quand) === actuel) : t.tickets;
  const frais = compta ? t.frais.filter((x) => moisDe(x.quand) === actuel) : t.frais;
  const totalFrais = frais.reduce((s, x) => s + x.montant, 0);
  const projets = parProjet(liste, frais);
  const total = liste.reduce((s, x) => s + x.montant, 0);
  const recuperable = liste.reduce((s, x) => s + tva(x).recuperable, 0);

  const tableau = () => {
    const f = frais.filter((x) => quoi === "tout" || (quoi === "peage" ? x.type === "peage" : quoi === "divers" && x.type !== "peage"));
    return versCsv(quoi === "tout" || quoi === "carburant" ? liste : [], f);
  };
  async function exporter() {
    if (quoi !== "entretien") return telecharger(`${quoi === "tout" ? "tickets" : quoi}-${actuel}.csv`, tableau());
    // Les entretiens ne sont chargés que si on les demande ; il faut avoir le droit de les voir.
    try {
      const { faits } = await base<{ faits: { quand: string; vehicule: string; libelle: string; cout: number | null; garage: string | null; numero?: string; tva?: number | null }[] }>("interventions", { p_structure: t.structure.id });
      const plaques = new Map(t.vehicules.map((v) => [v.id, v.plaque]));
      telecharger(`entretien-${actuel}.csv`, versTableur([T("Date"), T("Véhicule"), T("Entretien"), T("Garage"), T("Numéro de facture"), T("Prix payé"), T("TVA")], faits.filter((x) => moisDe(x.quand) === actuel).map((x) => [new Date(x.quand).toLocaleDateString(locale()), plaques.get(x.vehicule) ?? "", S(x.libelle), x.garage, x.numero ?? "", x.cout, x.tva ?? null])));
    } catch (e) {
      alert(S((e as Error).message));
    }
  }

  return (
    <div className="space-y-2.5">
      <Nouveau {...p} />
      <PleinMoinsCher {...p} />
      {compta && <CarburantMoinsCher {...p} />}
      <Bloc titre={compta ? T("Tickets de l'équipe") : T("Vos derniers tickets")} range nombre={liste.length}>
        {liste.length === 0 && <p>{T("Aucun ticket pour le moment.")}</p>}
        {compta && liste.length + frais.length > 0 && (
          <div className={carte}>
            <Choix nom={T("Mois")} valeur={actuel} changer={setChoisi} options={mois.map((m) => [m, new Date(`${m}-15T12:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" })])} />
            <p className="text-lg">{recuperable > 0 || t.structure.tva !== 0 ? T("{a} de carburant, dont {b} de TVA récupérable", { a: argent(total), b: argent(recuperable) }) : T("Carburant {a}", { a: argent(total) })}</p>
            {totalFrais > 0 && (
              <p>{T("Et {a} d'autres frais (péage, parking…), soit {b} en tout.", { a: argent(totalFrais), b: argent(total + totalFrais) })}</p>
            )}
            <FraisParCategorie frais={frais} carburant={total} />
            <p className="text-sm text-gris">{t.structure.tva === 0 ? T("TVA non calculée : indiquez votre taux dans Gestion, « Réglages de l'entreprise ».") : T("Calcul indicatif, avec une TVA à {n} % sur le carburant. La TVA des autres frais est dans le fichier Excel. À faire valider par votre comptable.", { n: (t.structure.tva ?? 20).toLocaleString(locale()) })}</p>
            {liste.some((x) => tva(x).totale > 0) && <TvaParCarburant tickets={liste} tva={tva} />}
            <Choix nom={T("À exporter")} valeur={quoi} changer={setQuoi} options={[["tout", T("Tout")], ["carburant", T("Carburant seulement")], ["peage", T("Péages seulement")], ["divers", T("Parking, lavage, AdBlue et divers")], ["entretien", T("Entretiens payés")]]} />
            <Bouton onClick={exporter}>{T("Télécharger pour Excel (CSV)")}</Bouton>
            {quoi !== "entretien" && <Partager large nom={T("Envoyer au comptable")} faire={() => partagerFichiers([fichierTexte(`${quoi === "tout" ? "tickets" : quoi}-${actuel}.csv`, tableau())])} />}
            <RapportMois structure={t.structure.nom} mois={actuel} tickets={liste} frais={frais} t={t} />
          </div>
        )}
        <ul className="space-y-3">
          {liste.map((x) => (
            <li key={x.id} className={`${carte} ${x.a_verifier.length ? "border-s-8 border-s-signal" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{x.plaque}</h3>
                  <p className="text-gris">
                    {[dateHeure(x.quand), compta && x.nom, x.station, x.numero && T("n° {a}", { a: x.numero }), x.projet].filter(Boolean).join(", ")}
                  </p>
                  <p>
                    {x.carburant === "Électrique" ? `${x.litres.toLocaleString(locale())} kWh` : T("{a} L de {b}", { a: x.litres.toLocaleString(locale()), b: S(x.carburant) })}
                    {x.km !== null && `, ${enKmPro(x.km)}`}
                  </p>
                </div>
                <p className="text-xl font-extrabold whitespace-nowrap">{argent(x.montant)}</p>
              </div>
              {x.a_verifier.length > 0 && (
                <div>
                  <p className="font-semibold">{T("À vérifier")}</p>
                  <ul className="list-disc ps-5">
                    {x.a_verifier.map((r) => (
                      <li key={r}>{S(r)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {x.photo && <Photo ticket={x.id} />}
              <Partager texte={() => [x.plaque, dateHeure(x.quand), x.station, x.carburant === "Électrique" ? `${x.litres.toLocaleString(locale())} kWh` : T("{a} L de {b}", { a: x.litres.toLocaleString(locale()), b: S(x.carburant) }), argent(x.montant)]} />
              {compta && (
                <Plus>
                  <Corriger key={x.corrections.length} x={x} faire={faire} />
                  <Bouton style="clair" onClick={() => confirm(T("Annuler ce ticket ?")) && faire("annuler_ticket", { p_ticket: x.id }, T("Ticket annulé."))}>{T("Annuler ce ticket")}</Bouton>
                </Plus>
              )}
            </li>
          ))}
        </ul>
      </Bloc>
      <ListeFrais frais={frais} compta={compta} faire={faire} />
      <Avances {...p} />
      <FraisPerso {...p} />
      {compta && <h2 className="px-1 pt-3 text-base font-extrabold text-gris">{T("Bilans et contrôles")}</h2>}
      {compta && actuel && <Comparaison {...p} mois={actuel} />}
      {compta && <BilanDepenses {...p} />}
      {compta && <BilanAnnee {...p} />}
      {compta && projets.some((x) => x.nom !== T("Sans chantier ni client")) && (
        <Bloc titre={T("Coût par chantier ou client")} range nombre={projets.length}>
          <ul className="divide-y divide-trait rounded-lg border border-trait bg-white">
            {projets.map((x) => (
              <li key={x.nom} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <h3 className="font-semibold wrap-anywhere">{x.nom}</h3>
                  <p className="text-gris">
                    {[x.carburant > 0 && T("Carburant {a}", { a: argent(x.carburant) }), x.litres > 0 && `${x.litres.toLocaleString(locale(), { maximumFractionDigits: 0 })} L`, x.frais > 0 && T("autres frais {a}", { a: argent(x.frais) })].filter(Boolean).join(", ")}
                  </p>
                </div>
                <p className="text-lg font-extrabold whitespace-nowrap">{argent(x.carburant + x.frais)}</p>
              </li>
            ))}
          </ul>
          <p className="text-sm text-gris">{T("Mois affiché : {a}.", { a: new Date(`${actuel}-15T12:00`).toLocaleDateString(locale(), { month: "long", year: "numeric" }) })}</p>
        </Bloc>
      )}
      {compta && <Releve t={t} peutChercher={droit("trajets")} tickets={t.tickets} plaques={t.vehicules.map((v) => v.plaque)} />}
    </div>
  );
}
