"use client";

import { useState } from "react";
import RapportMois from "@/components/pro/RapportMois";
import { Bloc, Bouton, carte, Choix, dateHeure, enKmPro, entier, Formulaire, maintenantLocal, nomVehicule, Texte } from "@/components/pro/ui";
import { enEuros, lireNombre } from "@/lib/format";
import { lireTicket } from "@/lib/lecture";
import { compresser } from "@/lib/photo";
import { base, CARBURANTS_PRO, type PropsPro, type Ticket } from "@/lib/pro";

const arrondi = (n: number) => Math.round(n * 100) / 100;
/** TVA à 20 % contenue dans un montant TTC, et part récupérable selon le véhicule. */
export function tva(t: Pick<Ticket, "montant" | "tva_pct">) {
  const totale = arrondi(t.montant - t.montant / 1.2);
  return { totale, recuperable: arrondi((totale * t.tva_pct) / 100) };
}

/** Neutralise les cellules qu'un tableur prendrait pour une formule. */
const cellule = (v: string | number | null) => {
  if (typeof v === "number") return String(v).replace(".", ",");
  const s = v ?? "";
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export function versCsv(tickets: Ticket[]): string {
  const entete = ["Date", "Véhicule", "Conducteur", "Station", "Carburant", "Litres ou kWh", "Montant TTC", "TVA 20 %", "% récupérable", "TVA récupérable", "Kilométrage", "À vérifier"];
  const lignes = tickets.map((t) => {
    const x = tva(t);
    return [new Date(t.quand).toLocaleString("fr-FR"), t.plaque, t.nom, t.station, t.carburant, t.litres, t.montant, x.totale, t.tva_pct, x.recuperable, t.km, t.a_verifier.join(" ; ")];
  });
  return "﻿" + [entete, ...lignes].map((l) => l.map(cellule).join(";")).join("\r\n");
}

/** Photo du ticket, chargée seulement quand on la demande. */
function Photo({ ticket }: { ticket: string }) {
  const [image, setImage] = useState<string | null>(null);
  const [etat, setEtat] = useState<"" | "attente" | "panne">("");
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="Photo du ticket" className="w-full rounded-lg border border-trait" />;
  }
  return (
    <div>
      <Bouton
        style="clair"
        disabled={etat === "attente"}
        onClick={async () => {
          setEtat("attente");
          try {
            setImage(await base<string>("photo", { p_ticket: ticket }));
          } catch {
            setEtat("panne");
          }
        }}
      >
        {etat === "attente" ? "Un instant…" : "Voir la photo"}
      </Bouton>
      {etat === "panne" && <p role="alert" className="mt-1 text-perte">La photo n'a pas pu être chargée. Réessayez.</p>}
    </div>
  );
}

const moisDe = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

function Nouveau({ t, faire }: PropsPro) {
  const mien = t.vehicules.find((v) => v.trajet?.membre === t.moi.id);
  const [vehicule, setVehicule] = useState(mien?.id ?? "");
  const [quand, setQuand] = useState(maintenantLocal);
  const [station, setStation] = useState("");
  const [carburant, setCarburant] = useState(mien?.carburant ?? "");
  const [litres, setLitres] = useState("");
  const [montant, setMontant] = useState("");
  const [km, setKm] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [erreurPhoto, setErreurPhoto] = useState(false);
  const [lecture, setLecture] = useState<"" | "attente" | "lu" | "echec">("");

  async function lire() {
    setLecture("attente");
    try {
      const r = await lireTicket(photo!);
      if (r.litres === undefined && r.montant === undefined) return setLecture("echec");
      const texte = (n: number) => String(n).replace(".", ",");
      if (r.litres !== undefined) setLitres(texte(r.litres));
      if (r.montant !== undefined) setMontant(texte(r.montant));
      if (r.quand && r.quand <= maintenantLocal()) setQuand(r.quand);
      if (r.carburant && !carburant) setCarburant(r.carburant);
      setLecture("lu");
    } catch {
      setLecture("echec");
    }
  }
  return (
    <Bloc titre="Noter un plein">
      <div className={carte}>
        <Formulaire
          bouton="Enregistrer le ticket"
          envoyer={async () => {
            if (!vehicule) return "Choisissez le véhicule.";
            if (!carburant) return "Choisissez le carburant.";
            const l = lireNombre(litres);
            const m = lireNombre(montant);
            if (!(l > 0)) return carburant === "Électrique" ? "Indiquez le nombre de kWh." : "Indiquez le nombre de litres.";
            if (!(m > 0)) return "Indiquez le montant payé.";
            if (!quand) return "Indiquez la date et l'heure du ticket.";
            if (km.trim() && entier(km) === null) return "Le kilométrage doit être un nombre.";
            const ok = await faire(
              "ticket",
              { p_vehicule: vehicule, p_quand: new Date(quand).toISOString(), p_station: station, p_carburant: carburant, p_litres: l, p_montant: m, p_km: entier(km), p_photo: photo },
              "Ticket enregistré.",
            );
            if (ok) {
              setLitres("");
              setMontant("");
              setKm("");
              setStation("");
              setPhoto(null);
              setLecture("");
            }
          }}
        >
          <Choix
            nom="Véhicule"
            valeur={vehicule}
            vide="Choisir"
            options={t.vehicules.map((v) => [v.id, nomVehicule(v)])}
            changer={(id) => {
              setVehicule(id);
              setCarburant(t.vehicules.find((v) => v.id === id)?.carburant ?? "");
            }}
          />
          <Choix nom="Carburant" valeur={carburant} changer={setCarburant} vide="Choisir" options={CARBURANTS_PRO.map((c) => [c, c])} />
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={carburant === "Électrique" ? "kWh" : "Litres"} inputMode="decimal" valeur={litres} changer={setLitres} />
            <Texte nom="Montant payé (€)" inputMode="decimal" valeur={montant} changer={setMontant} />
          </div>
          <Texte nom="Kilométrage" inputMode="numeric" placeholder="Facultatif" valeur={km} changer={setKm} />
          <Texte nom="Station" placeholder="Facultatif" maxLength={120} valeur={station} changer={setStation} />
          <Texte nom="Date et heure du ticket" type="datetime-local" max={maintenantLocal()} valeur={quand} changer={setQuand} />
          <label className="flex min-h-12 cursor-pointer items-center justify-center rounded-lg border border-gris/60 bg-white px-4 font-semibold focus-within:outline-3 focus-within:outline-signal">
            {photo ? "Changer la photo du ticket" : "Photographier le ticket (facultatif)"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const champ = e.currentTarget;
                const fichier = champ.files?.[0];
                if (!fichier) return;
                try {
                  setPhoto(await compresser(fichier));
                  setLecture("");
                  setErreurPhoto(false);
                } catch {
                  setErreurPhoto(true);
                }
                champ.value = "";
              }}
            />
          </label>
          {erreurPhoto && <p role="alert" className="text-perte">Cette photo ne peut pas être lue. Essayez-en une autre.</p>}
          {photo && (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt="Photo du ticket à envoyer" className="max-h-60 rounded-lg border border-trait" />
              <button type="button" onClick={() => setPhoto(null)} className="h-11 font-semibold underline underline-offset-4">Retirer la photo</button>
              <Bouton style="clair" type="button" disabled={lecture === "attente"} onClick={lire}>
                {lecture === "attente" ? "Lecture du ticket…" : "Remplir le formulaire avec la photo"}
              </Bouton>
              <p role="status" className={`mt-1 ${lecture === "lu" ? "font-semibold text-gain" : lecture === "echec" ? "text-perte" : "text-sm text-gris"}`}>
                {lecture === "lu"
                  ? "Ticket lu. Vérifiez chaque chiffre avant d'enregistrer."
                  : lecture === "echec"
                    ? "Le ticket n'a pas pu être lu. Remplissez à la main."
                    : lecture === "attente"
                      ? "Cela peut prendre une minute la première fois."
                      : "La lecture se fait sur votre téléphone."}
              </p>
            </div>
          )}
          <p className="text-[0.95rem] text-gris">Gardez le ticket papier : il sert de justificatif.</p>
        </Formulaire>
      </div>
    </Bloc>
  );
}

export default function Tickets(p: PropsPro) {
  const { t, droit, faire } = p;
  const compta = droit("comptabilite");
  const mois = [...new Set(t.tickets.map((x) => moisDe(x.quand)))];
  const [choisi, setChoisi] = useState("");
  const actuel = mois.includes(choisi) ? choisi : (mois[0] ?? "");
  const liste = compta ? t.tickets.filter((x) => moisDe(x.quand) === actuel) : t.tickets;
  const total = liste.reduce((s, x) => s + x.montant, 0);
  const recuperable = liste.reduce((s, x) => s + tva(x).recuperable, 0);

  function exporter() {
    const url = URL.createObjectURL(new Blob([versCsv(liste)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `tickets-${actuel}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <div className="space-y-7">
      <Nouveau {...p} />
      <Bloc titre={compta ? "Tickets de l'équipe" : "Vos derniers tickets"}>
        {liste.length === 0 && <p>Aucun ticket pour le moment.</p>}
        {compta && liste.length > 0 && (
          <div className={carte}>
            <Choix nom="Mois" valeur={actuel} changer={setChoisi} options={mois.map((m) => [m, new Date(`${m}-15T12:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })])} />
            <p className="text-lg">
              <strong className="font-extrabold">{enEuros(total)}</strong> dépensés, dont <strong className="font-extrabold">{enEuros(recuperable)}</strong> de TVA récupérable
            </p>
            <p className="text-sm text-gris">Calcul indicatif, avec une TVA à 20 %. À faire valider par votre comptable.</p>
            <Bouton onClick={exporter}>Télécharger pour Excel (CSV)</Bouton>
            <RapportMois structure={t.structure.nom} mois={actuel} tickets={liste} />
          </div>
        )}
        <ul className="space-y-3">
          {liste.map((x) => (
            <li key={x.id} className={`${carte} ${x.a_verifier.length ? "border-s-8 border-s-signal" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold">{x.plaque}</h3>
                  <p className="text-gris">
                    {[dateHeure(x.quand), compta && x.nom, x.station].filter(Boolean).join(", ")}
                  </p>
                  <p>
                    {x.carburant === "Électrique" ? `${x.litres.toLocaleString("fr-FR")} kWh` : `${x.litres.toLocaleString("fr-FR")} L de ${x.carburant}`}
                    {x.km !== null && `, à ${enKmPro(x.km)}`}
                  </p>
                </div>
                <p className="text-xl font-extrabold whitespace-nowrap">{enEuros(x.montant)}</p>
              </div>
              {x.a_verifier.length > 0 && (
                <div>
                  <p className="font-semibold">À vérifier</p>
                  <ul className="list-disc ps-5">
                    {x.a_verifier.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
              {x.photo && <Photo ticket={x.id} />}
              {compta && (
                <Bouton style="clair" onClick={() => confirm("Annuler ce ticket ?") && faire("annuler_ticket", { p_ticket: x.id }, "Ticket annulé.")}>
                  Annuler ce ticket
                </Bouton>
              )}
            </li>
          ))}
        </ul>
      </Bloc>
    </div>
  );
}
