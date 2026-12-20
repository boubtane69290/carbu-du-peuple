"use client";
// Photos et papiers de l'Espace Pro : les choisir, les prendre, les revoir.
import Partager from "@/components/Partager";
import { partagerFichiers } from "@/lib/partage";
import { type ReactNode, useEffect, useState } from "react";
import { Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { compresser } from "@/lib/photo";
import { base, type DocumentPro, PAPIERS, type PropsPro, type Vehicule, VUES } from "@/lib/pro";
import { t as T } from "@/lib/langue";

const ILLISIBLE = "Cette photo ne peut pas être lue. Essayez-en une autre.";

/** Bouton qui ouvre l'appareil photo ou les fichiers. */
export function ChoisirFichier({ children, accept = T("image/*"), camera = false, choisi, className = "min-h-12 rounded-lg border border-gris/60 bg-white px-4" }: { children: ReactNode; accept?: string; camera?: boolean; choisi: (f: File) => void; className?: string }) {
  return (
    <label className={`flex cursor-pointer items-center justify-center text-center font-semibold focus-within:outline-3 focus-within:outline-route ${className}`}>
      {children}
      <input
        type="file"
        accept={accept}
        capture={camera ? "environment" : undefined}
        className="sr-only"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (f) choisi(f);
        }}
      />
    </label>
  );
}

/** Photo ou PDF gardé dans la base, chargé seulement quand on le demande. */
export function VoirFichier({ id, nom, pdf = false }: { id: string; nom: string; pdf?: boolean }) {
  const [url, setUrl] = useState("");
  const [etat, setEtat] = useState<"" | "attente" | "panne">("");
  useEffect(() => () => void (url.startsWith("blob:") && URL.revokeObjectURL(url)), [url]);
  // Le partage du téléphone demande un nouvel appui : il vient donc une fois le fichier chargé.
  const envoyer = (
    <Partager
      faire={async () => {
        const b = await (await fetch(url)).blob();
        partagerFichiers([new File([b], `${nom.replace(/[^\p{L}\p{N} _-]+/gu, " ").trim().slice(0, 60) || "fichier"}.${b.type === "application/pdf" ? "pdf" : "jpg"}`, { type: b.type })]);
      }}
    />
  );
  if (url && pdf) {
    return (
      <div>
        <a href={url} target="_blank" rel="noopener" className="flex min-h-12 items-center justify-center rounded-lg bg-asphalte px-4 text-center font-semibold text-white">{T("Ouvrir : {a}", { a: nom })}</a>
        {envoyer}
      </div>
    );
  }
  if (url)
    return (
      <div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <a href={url} target="_blank" rel="noopener"><img src={url} alt={nom} className="w-full rounded-lg border border-trait" /></a>
        {envoyer}
      </div>
    );
  return (
    <div>
      <Bouton
        style="clair"
        disabled={etat === "attente"}
        onClick={async () => {
          setEtat("attente");
          try {
            const donnees = await base<string>("fichier", { p_fichier: id });
            setUrl(URL.createObjectURL(await (await fetch(donnees)).blob()));
          } catch {
            setEtat("panne");
          }
        }}
      >
        {etat === "attente" ? T("Un instant…") : nom}
      </Bouton>
      {etat === "panne" && <p role="alert" className="mt-1 text-perte">{T("Ce fichier n'a pas pu être chargé. Réessayez.")}</p>}
    </div>
  );
}

/** Justificatif facultatif d'un frais. */
export function PhotoJointe({ photo, changer, nom }: { photo: string | null; changer: (p: string | null) => void; nom: string }) {
  const [erreur, setErreur] = useState(false);
  return (
    <div className="space-y-2">
      <ChoisirFichier
        choisi={async (f) => {
          setErreur(false);
          try {
            changer(await compresser(f, 1200, 200_000));
          } catch {
            setErreur(true);
          }
        }}
      >
        {photo ? T("Changer la photo") : nom}
      </ChoisirFichier>
      {erreur && <p role="alert" className="text-perte">{T(ILLISIBLE)}</p>}
      {photo && (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt={T("Justificatif à envoyer")} className="max-h-60 rounded-lg border border-trait" />
          <button type="button" onClick={() => changer(null)} className="h-11 font-semibold underline underline-offset-4">{T("Retirer la photo")}</button>
        </div>
      )}
    </div>
  );
}

export type PhotosEtat = Record<string, string>;
export const enListe = (p: PhotosEtat) => Object.entries(p).map(([vue, image]) => ({ vue, image }));
export const manquePhotos = (v: Vehicule, p: PhotosEtat) => v.etat === "obligatoires" && Object.keys(p).length < VUES.length;

/** Les 5 photos d'état des lieux, une touche par vue. */
export function EtatDesLieux({ v, photos, changer }: { v: Vehicule; photos: PhotosEtat; changer: (p: PhotosEtat) => void }) {
  const [erreur, setErreur] = useState(false);
  const n = Object.keys(photos).length;
  return (
    <fieldset>
      <legend className="font-semibold">{v.etat === "proposees" ? T("Photos du véhicule (facultatif)") : T("Photos du véhicule")}</legend>
      <p className="text-sm text-gris">{T("Une touche, une photo. {a} sur {b}.", { a: n, b: VUES.length })}</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {VUES.map(([vue, nom]) => (
          <ChoisirFichier
            key={vue}
            camera
            className={`relative h-24 overflow-hidden rounded-lg border-2 ${photos[vue] ? "border-gain" : "border-dashed border-gris/60"} bg-white px-1 text-[0.95rem] leading-tight`}
            choisi={async (f) => {
              setErreur(false);
              try {
                changer({ ...photos, [vue]: await compresser(f, 1000, 130_000) });
              } catch {
                setErreur(true);
              }
            }}
          >
            {photos[vue] ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photos[vue]} alt="" className="absolute inset-0 size-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-gain py-0.5 text-sm text-white">{nom}</span>
              </>
            ) : (
              nom
            )}
          </ChoisirFichier>
        ))}
      </div>
      {erreur && <p role="alert" className="mt-1 text-perte">{T(ILLISIBLE)}</p>}
    </fieldset>
  );
}

export const nomPapier = (d: DocumentPro) => (d.nom ? `${PAPIERS[d.type]}, ${d.nom}` : PAPIERS[d.type]);

/** Papiers d'un véhicule ; `faire` n'est donné qu'à ceux qui peuvent en ajouter. */
export function Papiers({ v, faire }: { v: Vehicule; faire?: PropsPro["faire"] }) {
  const [ajout, setAjout] = useState(false);
  const [type, setType] = useState("carte_grise");
  const [nom, setNom] = useState("");
  const [fichier, setFichier] = useState<{ nom: string; donnees: string } | null>(null);
  const [erreur, setErreur] = useState("");

  async function choisir(f: File) {
    setErreur("");
    try {
      if (f.type === "application/pdf") {
        if (f.size > 2_000_000) return setErreur(T("Ce PDF est trop lourd : 2 Mo au maximum. Prenez le papier en photo."));
        const donnees = await new Promise<string>((oui, non) => {
          const l = new FileReader();
          l.onload = () => oui(String(l.result));
          l.onerror = non;
          l.readAsDataURL(f);
        });
        setFichier({ nom: f.name, donnees });
      } else setFichier({ nom: T("Photo prête"), donnees: await compresser(f, 1800, 380_000) });
    } catch {
      setErreur(T("Ce fichier ne peut pas être lu. Choisissez une photo ou un PDF."));
    }
  }

  return (
    <div className="space-y-2">
      {v.documents.length === 0 && <p>{T("Aucun papier enregistré pour ce véhicule.")}</p>}
      {v.documents.map((d) => (
        <div key={d.id} className="space-y-1">
          <VoirFichier id={d.id} nom={nomPapier(d)} pdf={d.pdf} />
          {faire && (
            <button type="button" className="h-11 font-semibold text-perte underline underline-offset-4" onClick={() => confirm(T("Supprimer « {a} » ?", { a: nomPapier(d) })) && faire("supprimer_document", { p_fichier: d.id }, T("Papier supprimé."))}>{T("Supprimer : {a}", { a: PAPIERS[d.type] })}</button>
          )}
        </div>
      ))}
      {faire && !ajout && <Bouton style="clair" onClick={() => setAjout(true)}>{T("Ajouter un papier")}</Bouton>}
      {faire && ajout && (
        <Formulaire
          bouton={T("Enregistrer le papier")}
          annuler={() => setAjout(false)}
          envoyer={async () => {
            if (!fichier) return T("Choisissez une photo ou un PDF.");
            if (await faire("document", { p_vehicule: v.id, p_type: type, p_nom: nom, p_fichier: fichier.donnees }, T("Papier enregistré."))) {
              setAjout(false);
              setFichier(null);
              setNom("");
            }
          }}
        >
          <Choix nom={T("Papier")} valeur={type} changer={setType} options={Object.entries(PAPIERS)} />
          <Texte nom={T("Précision (facultatif)")} placeholder={T("Valable jusqu'en juin")} maxLength={80} valeur={nom} changer={setNom} />
          <ChoisirFichier accept="image/*,application/pdf" choisi={choisir}>{fichier ? fichier.nom : T("Choisir une photo ou un PDF")}</ChoisirFichier>
          {erreur && <p role="alert" className="text-perte">{erreur}</p>}
          <p className="text-sm text-gris">{T("N'enregistrez jamais la copie d'un permis de conduire.")}</p>
        </Formulaire>
      )}
    </div>
  );
}

/** Photos d'un trajet, prise et retour côte à côte. */
export function Comparer({ photos }: { photos: { id: string; moment: "prise" | "retour"; vue: string }[] }) {
  const [vue, setVue] = useState("");
  const vues = VUES.filter(([x]) => photos.some((p) => p.vue === x));
  if (vues.length === 0) return <p className="text-sm text-gris">{T("Aucune photo pour ce trajet.")}</p>;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {vues.map(([x, nom]) => (
          <button key={x} type="button" aria-pressed={vue === x} onClick={() => setVue(x)} className={`min-h-11 rounded-lg border px-3 font-semibold ${vue === x ? "border-asphalte bg-asphalte text-white" : "border-gris/60 bg-white"}`}>
            {nom}
          </button>
        ))}
      </div>
      {vue && (
        <div className="grid grid-cols-2 gap-2">
          {(["prise", "retour"] as const).map((moment) => {
            const p = photos.find((x) => x.vue === vue && x.moment === moment);
            return (
              <div key={moment}>
                <p className="font-semibold">{moment === "prise" ? T("À la prise") : T("Au retour")}</p>
                {p ? <VoirFichier key={p.id} id={p.id} nom={T("Voir la photo")} /> : <p className="text-sm text-gris">{T("Pas de photo")}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

