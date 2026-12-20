"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Bloc, Bouton, carte, Choix, Formulaire, nomVehicule, Texte } from "@/components/pro/ui";
import config from "@/data/config.json";
import { base, type PropsPro } from "@/lib/pro";
import { EVENEMENTS, telecharger, versTableur } from "@/lib/export-pro";
import { locale, t as T } from "@/lib/langue";

interface Ligne {
  id: number;
  type: string;
  quand: string;
  plaque: string;
  nom: string;
  auteur: string;
  detail: string;
  projet: string | null;
}

const MAX = 5000;
const seconde = (iso: string) => new Date(iso).toLocaleString(locale(), { dateStyle: "short", timeStyle: "medium" });
const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString("sv-SE");
const action = (l: Ligne) => EVENEMENTS[l.type]?.[1] ?? l.type;

/** Export du journal pour un client ou un litige. L'heure vient du serveur et les lignes ne changent jamais. */
export default function Journal({ t }: PropsPro) {
  const [vehicule, setVehicule] = useState("");
  const [membre, setMembre] = useState("");
  const [projet, setProjet] = useState("");
  const [du, setDu] = useState(() => jour(-30));
  const [au, setAu] = useState(() => jour(0));
  const [r, setR] = useState<{ lignes: Ligne[]; titre: string } | null>(null);
  const change = (f: (v: string) => void) => (v: string) => {
    f(v);
    setR(null);
  };
  const choix = (liste: [string, string][], id: string) => liste.find(([x]) => x === id)?.[1];
  const vehicules = t.vehicules.map((v): [string, string] => [v.id, nomVehicule(v)]);
  const membres = t.membres.map((m): [string, string] => [m.id, m.nom]);
  const projets = t.projets.map((p): [string, string] => [p.id, p.nom]);

  return (
    <Bloc titre={T("Journal de preuves")} range>
      <p>{T("Pour justifier un passage ou une intervention : chaque prise, étape et retour, avec l'heure du serveur.")}</p>
      <div className={carte}>
        <Formulaire
          bouton={T("Préparer le journal")}
          envoyer={async () => {
            if (!du || !au || au < du) return T("La date de fin doit être après la date de début.");
            const fin = new Date(`${au}T00:00`);
            fin.setDate(fin.getDate() + 1);
            const lignes = await base<Ligne[]>("journal", {
              p_structure: t.structure.id, p_vehicule: vehicule || null, p_membre: membre || null, p_projet: projet || null,
              p_du: new Date(`${du}T00:00`).toISOString(), p_au: fin.toISOString(),
            });
            const dates = [du, au].map((d) => new Date(`${d}T12:00`).toLocaleDateString(locale()));
            setR({ lignes, titre: [T("Du {a} au {b}", { a: dates[0], b: dates[1] }), choix(vehicules, vehicule), choix(membres, membre), choix(projets, projet)].filter(Boolean).join(", ") });
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Texte nom={T("Du")} type="date" valeur={du} changer={change(setDu)} />
            <Texte nom={T("Au")} type="date" valeur={au} changer={change(setAu)} />
          </div>
          <Choix nom={T("Véhicule")} valeur={vehicule} changer={change(setVehicule)} vide={T("Tous")} options={vehicules} />
          <Choix nom={T("Conducteur")} valeur={membre} changer={change(setMembre)} vide={T("Tous")} options={membres} />
          {projets.length > 0 && <Choix nom={T("Chantier, client ou tournée")} valeur={projet} changer={change(setProjet)} vide={T("Tous")} options={projets} />}
        </Formulaire>
        {r && (
          <div className="space-y-2" role="status">
            <p className="font-semibold">{r.lignes.length === 0 ? T("Aucune ligne sur cette période.") : r.lignes.length === 1 ? T("Une seule ligne.") : T("Lignes : {a}", { a: r.lignes.length.toLocaleString(locale()) })}</p>
            {r.lignes.length >= MAX && <p className="text-perte">{T("Seules les {a} premières lignes sont là. Choisissez une période plus courte.", { a: MAX.toLocaleString(locale()) })}</p>}
            {r.lignes.length > 0 && (
              <>
                <Bouton onClick={() => window.print()}>{T("Journal en PDF")}</Bouton>
                <p className="text-sm text-gris">{T("Dans la fenêtre d'impression, choisissez « Enregistrer en PDF ».")}</p>
                <Bouton
                  style="clair"
                  onClick={() =>
                    telecharger(
                      `journal-${du}-${au}.csv`,
                      versTableur(
                        ["N°", T("Date et heure"), T("Véhicule"), T("Conducteur"), T("Action"), T("Détail"), T("Chantier ou client"), T("Enregistré par")],
                        r.lignes.map((l) => [l.id, seconde(l.quand), l.plaque, l.nom, action(l), l.detail, l.projet, l.auteur]),
                      ),
                    )
                  }
                >{T("Télécharger pour Excel (CSV)")}</Bouton>
                {createPortal(
                  <div className="rapport" aria-hidden="true">
                    <p className="text-[20pt] font-extrabold">{t.structure.nom}</p>
                    <p className="text-[14pt]">{T("Journal des véhicules")}</p>
                    <p className="mt-2">{r.titre}</p>
                    <table className="mt-5 w-full border-collapse text-[10pt]">
                      <thead>
                        <tr>
                          {["N°", T("Date et heure"), T("Véhicule"), T("Conducteur"), T("Action et détail")].map((c) => (
                            <th key={c} className="border-b-2 border-asphalte py-1.5 pe-2 text-start font-semibold">{c}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {r.lignes.map((l) => (
                          <tr key={l.id} className="break-inside-avoid align-top">
                            <td className="border-b border-trait py-1.5 pe-2">{l.id}</td>
                            <td className="border-b border-trait py-1.5 pe-2 whitespace-nowrap">{seconde(l.quand)}</td>
                            <td className="border-b border-trait py-1.5 pe-2 whitespace-nowrap">{l.plaque}</td>
                            <td className="border-b border-trait py-1.5 pe-2">{l.nom}</td>
                            <td className="border-b border-trait py-1.5 pe-2">
                              <strong className="font-semibold">{action(l)}</strong>
                              {[l.detail, l.projet && !l.detail.includes(l.projet) && l.projet, l.auteur !== l.nom && T("par {a}", { a: l.auteur })].filter(Boolean).map((x) => `, ${x}`)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-5 text-[9pt]">{T("Heures enregistrées par le serveur, affichées à l'heure locale. Les lignes ne peuvent pas être modifiées dans {a}. Les étapes sont déclarées par le conducteur, sans suivi GPS. Édité le {b}.", { a: config.nom, b: new Date().toLocaleString(locale(), { dateStyle: "short", timeStyle: "short" }) })}</p>
                  </div>,
                  document.body,
                )}
              </>
            )}
          </div>
        )}
      </div>
    </Bloc>
  );
}
