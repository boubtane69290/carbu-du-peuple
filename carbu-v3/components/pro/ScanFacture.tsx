"use client";
// Photographier une facture ou un reçu remplit le formulaire. La lecture se fait sur l'appareil ; la personne vérifie avant d'enregistrer.
import { useRef, useState } from "react";
import { ChoisirFichier } from "@/components/pro/Fichiers";
import { type FactureLue, lireFacture } from "@/lib/lecture";
import { preparerImage } from "@/lib/fichier-releve";
import { compresser } from "@/lib/photo";
import { t as T } from "@/lib/langue";

type Etat = "" | "attente" | "lu" | "rien" | "photo";

export function EtatLecture({ etat }: { etat: Etat }) {
  if (!etat) return <p className="text-sm text-gris">{T("Une photo remplit le formulaire. La lecture se fait sur votre appareil.")}</p>;
  return (
    <p role="status" className={etat === "lu" ? "font-semibold text-gain" : etat === "attente" ? "text-gris" : "text-perte"}>
      {etat === "attente"
        ? `${T("Lecture en cours…")} ${T("Cela peut prendre une minute la première fois.")}`
        : etat === "lu"
          ? T("C'est rempli. Vérifiez chaque ligne avant d'enregistrer.")
          : etat === "photo"
            ? T("Cette photo ne peut pas être lue. Essayez-en une autre.")
            : T("Le texte n'a pas pu être lu. Remplissez à la main.")}
    </p>
  );
}

/** `garder` : reçoit la photo à enregistrer avec le frais. Sans lui, la photo sert seulement à remplir. */
export default function ScanFacture({ photo, garder, lu, plaques }: { photo?: string | null; garder?: (p: string | null) => void; lu: (r: FactureLue) => void; plaques: string[] }) {
  const [etat, setEtat] = useState<Etat>("");
  const tour = useRef(0);
  async function choisi(f: File) {
    const moi = ++tour.current; // une deuxième photo remplace la première, même si elle est lue plus vite
    setEtat("attente");
    let grande: string;
    try {
      garder?.(await compresser(f, 1200, 200_000));
      grande = await preparerImage(f); // noir sur blanc, pour la lecture seulement
    } catch {
      return setEtat("photo");
    }
    try {
      const r = await lireFacture(grande, plaques);
      if (moi !== tour.current) return;
      const utile = r.montant !== undefined || !!r.numero;
      if (utile) lu(r);
      setEtat(utile ? "lu" : "rien");
    } catch {
      if (moi === tour.current) setEtat("rien");
    }
  }
  return (
    <div className="space-y-2">
      <ChoisirFichier choisi={choisi} className="min-h-12 rounded-3xl border-2 border-route bg-white px-4 text-route">
        {photo ? T("Changer la photo") : T("Scanner la facture ou le reçu")}
      </ChoisirFichier>
      <EtatLecture etat={etat} />
      {photo && garder && (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt={T("Justificatif à envoyer")} className="max-h-60 rounded-lg border border-trait" />
          <button type="button" onClick={() => { tour.current++; garder(null); setEtat(""); }} className="h-11 font-semibold underline underline-offset-4">{T("Retirer la photo")}</button>
        </div>
      )}
    </div>
  );
}

/** Le même numéro déjà noté : la facture risque d'être comptée deux fois. Renvoie vrai si on peut enregistrer. */
export function pasEnDouble(numero: string, connus: (string | undefined)[]): boolean {
  const n = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return !n(numero) || !connus.some((x) => x && n(x) === n(numero)) || confirm(T("Le numéro {a} est déjà enregistré. Enregistrer quand même ?", { a: numero.trim() }));
}
