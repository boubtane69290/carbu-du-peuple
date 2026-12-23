"use client";

import { pourEnvoi } from "@/lib/stockage-fichiers";
import { useState } from "react";
import { VoirFichier } from "@/components/pro/Fichiers";
import ScanFacture, { pasEnDouble } from "@/components/pro/ScanFacture";
import { useProjet } from "@/components/pro/Projets";
import { Bloc, Bouton, carte, Choix, dateHeure, Formulaire, maintenantLocal, nomVehicule, Texte } from "@/components/pro/ui";
import { argent, avecSigne, lireArgent } from "@/lib/monnaie-pro";
import { type Frais, FRAIS, type PropsPro } from "@/lib/pro";
import { t as T } from "@/lib/langue";

/** Péage, parking, lavage, AdBlue, garage : la photo remplit, sinon une touche pour le type et le montant. */
export function NouveauFrais({ t, faire }: PropsPro) {
  const mien = t.vehicules.find((v) => v.trajet?.membre === t.moi.id);
  const [vehicule, setVehicule] = useState(mien?.id ?? "");
  const [type, setType] = useState("");
  const [montant, setMontant] = useState("");
  const [tva, setTva] = useState("");
  const [detail, setDetail] = useState("");
  const [numero, setNumero] = useState("");
  const [quand, setQuand] = useState(maintenantLocal);
  const [photo, setPhoto] = useState<string | null>(null);
  const [projet, champProjet, retenir] = useProjet(t, mien?.trajet?.projet);
  return (
    <Formulaire
      bouton={T("Enregistrer le frais")}
      envoyer={async () => {
        if (!type) return T("Choisissez le type de frais.");
        if (!vehicule) return T("Choisissez le véhicule.");
        const m = lireArgent(montant);
        const x = tva.trim() ? lireArgent(tva) : null;
        if (!(m > 0)) return T("Indiquez le montant payé.");
        if (x !== null && !(x >= 0 && x < m)) return T("La TVA doit être plus petite que le montant.");
        if (!quand) return T("Indiquez la date et l'heure.");
        const args = { p_vehicule: vehicule, p_type: type, p_quand: new Date(quand).toISOString(), p_montant: m, p_tva: x, p_detail: detail, p_projet: projet, p_photo: photo ? await pourEnvoi(photo) : photo, p_numero: numero };
        if (!pasEnDouble(numero, [...t.frais, ...t.tickets].map((f) => f.numero))) return;
        if (await faire("frais", args, T("Frais enregistré."))) {
          retenir();
          setMontant("");
          setTva("");
          setDetail("");
          setNumero("");
          setQuand(maintenantLocal());
          setPhoto(null);
          setType("");
        }
      }}
    >
      <ScanFacture
        photo={photo}
        garder={setPhoto}
        plaques={t.vehicules.map((v) => v.plaque)}
        lu={(r) => {
          const texte = (n: number) => String(n).replace(".", ",");
          if (r.montant !== undefined) setMontant(texte(r.montant));
          if (r.montant !== undefined) setTva(r.tva !== undefined ? texte(r.tva) : "");
          if (r.numero) setNumero(r.numero);
          if (r.quand) setQuand(r.quand > maintenantLocal() ? maintenantLocal() : r.quand);
          if (r.type) setType(r.type);
          const v = r.plaque && t.vehicules.find((x) => x.plaque === r.plaque);
          if (v) setVehicule(v.id);
        }}
      />
      <fieldset>
        <legend>{T("Type de frais")}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {Object.entries(FRAIS).map(([id, nom]) => (
            <button key={id} type="button" aria-pressed={type === id} onClick={() => setType(id)} className={`min-h-12 rounded-lg border px-4 font-semibold ${type === id ? "border-asphalte bg-asphalte text-white" : "border-gris/60 bg-white"}`}>
              {nom}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Texte nom={avecSigne(T("Montant payé (€)"))} inputMode="decimal" valeur={montant} changer={setMontant} />
        <Texte nom={avecSigne(T("Dont TVA (€)"))} placeholder={T("Facultatif")} inputMode="decimal" valeur={tva} changer={setTva} />
      </div>
      <Texte nom={T("Numéro de facture")} placeholder={T("Facultatif")} maxLength={40} valeur={numero} changer={setNumero} />
      <Texte nom={T("Date et heure")} type="datetime-local" max={maintenantLocal()} valeur={quand} changer={setQuand} />
      {champProjet}
      <Choix nom={T("Véhicule")} valeur={vehicule} changer={setVehicule} vide={T("Choisir")} options={t.vehicules.map((v) => [v.id, nomVehicule(v)])} />
      <Texte nom={T("Précision")} placeholder={T("Facultatif")} maxLength={120} valeur={detail} changer={setDetail} />
      <p className="text-[0.95rem] text-gris">{T("Gardez le justificatif papier.")}</p>
    </Formulaire>
  );
}

export function ListeFrais({ frais, compta, faire }: { frais: Frais[]; compta: boolean; faire: PropsPro["faire"] }) {
  if (frais.length === 0) return null;
  return (
    <Bloc titre={compta ? T("Autres frais de l'équipe") : T("Vos autres frais")} range nombre={frais.length}>
      <ul className="space-y-3">
        {frais.map((f) => (
          <li key={f.id} className={carte}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold">{FRAIS[f.type]}</h3>
                <p className="text-gris wrap-anywhere">{[dateHeure(f.quand), f.plaque, compta && f.nom, f.numero && T("n° {a}", { a: f.numero }), f.detail, f.projet].filter(Boolean).join(", ")}</p>
                {f.tva !== null && <p>{T("Dont {a} de TVA", { a: argent(f.tva) })}</p>}
              </div>
              <p className="text-xl font-extrabold whitespace-nowrap">{argent(f.montant)}</p>
            </div>
            {f.photo && <VoirFichier id={f.photo} nom={T("Voir le justificatif")} />}
            {compta && <Bouton style="clair" onClick={() => confirm(T("Annuler ce frais ?")) && faire("annuler_frais", { p_frais: f.id }, T("Frais annulé."))}>{T("Annuler ce frais")}</Bouton>}
          </li>
        ))}
      </ul>
    </Bloc>
  );
}
