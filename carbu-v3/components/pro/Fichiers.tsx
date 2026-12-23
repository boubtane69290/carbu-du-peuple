"use client";
// Photos et papiers de l'Espace Pro : les choisir, les prendre, les revoir.
import { lireFichier, pourEnvoi } from "@/lib/stockage-fichiers";
import Partager from "@/components/Partager";
import { partagerFichiers } from "@/lib/partage";
import { type ReactNode, useEffect, useState } from "react";
import { Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { compresser } from "@/lib/photo";
import { base, DETAILS_LOCATION, type DocumentPro, PAPIERS, type PropsPro, type Vehicule, VUES_LOCATION } from "@/lib/pro";

const VUES = VUES_LOCATION; // 12 photos, pour les salariés comme pour la location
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
            const donnees = (await lireFichier("fichier", id)) ?? "";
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
/** Les photos d'état des lieux, prêtes à envoyer : elles passent par lib/stockage-fichiers comme tous les fichiers. */
export const enListe = (p: PhotosEtat) => Promise.all(Object.entries(p).map(async ([vue, image]) => ({ vue, image: await pourEnvoi(image) })));
export const manquePhotos = (v: Vehicule, p: PhotosEtat, vues = VUES) => v.etat === "obligatoires" && vues.some(([x]) => !p[x]);

/** Les 12 photos d'état des lieux, une touche par vue, et jusqu'à 4 gros plans. */
export function EtatDesLieux({ v, photos, changer, vues = VUES, details = DETAILS_LOCATION }: { v: Vehicule; photos: PhotosEtat; changer: (p: PhotosEtat) => void; vues?: [string, string][]; details?: [string, string][] }) {
  const [erreur, setErreur] = useState(false);
  const n = vues.filter(([x]) => photos[x]).length;
  return (
    <fieldset>
      <legend className="font-semibold">{v.etat === "proposees" ? T("Photos du véhicule (facultatif)") : T("Photos du véhicule")}</legend>
      <p className="text-sm text-gris">{T("Une touche, une photo. {a} sur {b}.", { a: n, b: vues.length })}</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[...vues, ...details].map(([vue, nom]) => (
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
      {details.length > 0 && <p className="mt-1 text-sm text-gris">{T("Les gros plans de dégâts sont en plus, si besoin.")}</p>}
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
            if (await faire("document", { p_vehicule: v.id, p_type: type, p_nom: nom, p_fichier: await pourEnvoi(fichier.donnees) }, T("Papier enregistré."))) {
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
/** Les deux photos d'une même vue dans une seule image : avant à gauche, après à droite. */
async function assembler(images: string[], titres: string[], vue: string): Promise<string> {
  const charger = (src: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const im = await Promise.all(images.map(charger));
  const H = 900, marge = 12;
  const larg = im.map((i) => Math.round((i.naturalWidth * H) / i.naturalHeight));
  const largeur = larg.reduce((a, b) => a + b, 0) + marge * (im.length + 1);
  // Écriture lisible même quand l'image est réduite sur un téléphone.
  const taille = Math.round(Math.max(44, largeur / (im.length > 1 ? 16 : 10)));
  const bande = Math.round(taille * 1.7);
  const c = document.createElement("canvas");
  c.width = largeur;
  c.height = H + bande + marge * 2 + Math.round(taille * 1.3);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.textBaseline = "middle";
  let x = marge;
  im.forEach((i, n) => {
    g.fillStyle = n === 0 ? "#452718" : "#0a6b40";
    g.fillRect(x, marge, larg[n], bande);
    g.fillStyle = "#fff";
    g.font = `bold ${taille}px sans-serif`;
    g.fillText(titres[n], x + taille / 2, marge + bande / 2);
    g.drawImage(i, x, marge + bande, larg[n], H);
    x += larg[n] + marge;
  });
  g.font = `${Math.round(taille * 0.7)}px sans-serif`;
  g.fillStyle = "#141212";
  g.fillText(vue, marge + taille / 2, c.height - Math.round(taille * 0.7));
  return c.toDataURL("image/jpeg", 0.85);
}

export function Comparer({ photos, vues: liste = [...VUES, ...DETAILS_LOCATION] }: { photos: { id: string; moment: "prise" | "retour"; vue: string }[]; vues?: [string, string][] }) {
  const [vue, setVue] = useState("");
  const [image, setImage] = useState("");
  const [etat, setEtat] = useState<"" | "attente" | "panne">("");
  const vues = liste.filter(([x]) => photos.some((p) => p.vue === x));
  if (vues.length === 0) return <p className="text-sm text-gris">{T("Aucune photo pour ce trajet.")}</p>;
  const montrer = async (x: string, nom: string) => {
    setVue(x);
    setImage("");
    setEtat("attente");
    try {
      const deux = (["prise", "retour"] as const).map((m) => photos.find((p) => p.vue === x && p.moment === m)).filter((p) => p !== undefined);
      const donnees = await Promise.all(deux.map(async (p) => (await lireFichier("fichier", p.id)) ?? ""));
      setImage(await assembler(donnees, deux.map((p) => (p.moment === "prise" ? T("À la prise") : T("Au retour"))), nom));
      setEtat("");
    } catch {
      setEtat("panne");
    }
  };
  const nomVue = vues.find(([x]) => x === vue)?.[1] ?? "";
  return (
    <div className="space-y-2">
      <p className="text-sm text-gris">{T("Choisissez un côté : les photos d'avant et d'après sont mises dans la même image.")}</p>
      <div className="flex flex-wrap gap-2">
        {vues.map(([x, nom]) => (
          <button key={x} type="button" aria-pressed={vue === x} onClick={() => montrer(x, nom)} className={`min-h-11 rounded-lg border px-3 font-semibold ${vue === x ? "border-asphalte bg-asphalte text-white" : "border-gris/60 bg-white"}`}>
            {nom}
          </button>
        ))}
      </div>
      {etat === "attente" && <p role="status">{T("Un instant…")}</p>}
      {etat === "panne" && <p role="alert" className="text-perte">{T("Ce fichier n'a pas pu être chargé. Réessayez.")}</p>}
      {image && (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <a href={image} target="_blank" rel="noopener"><img src={image} alt={T("Avant et après : {a}", { a: nomVue })} className="w-full rounded-lg border border-trait" /></a>
          {photos.filter((p) => p.vue === vue).length < 2 && <p className="text-sm text-gris">{T("Une seule photo pour ce côté.")}</p>}
          <Partager
            nom={T("Envoyer l'image")}
            faire={async () => {
              const b = await (await fetch(image)).blob();
              partagerFichiers([new File([b], `${T("Avant et après")} ${nomVue}`.replace(/[^\p{L}\p{N} _-]+/gu, " ").trim() + ".jpg", { type: "image/jpeg" })]);
            }}
          />
        </div>
      )}
    </div>
  );
}

