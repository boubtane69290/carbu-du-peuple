"use client";
// Paquet 35 : la carte de visite numérique. Le client scanne le QR code avec l'appareil photo et enregistre le contact,
// ou vous lui envoyez le fichier contact (.vcf). Tout est fait sur le téléphone.
import { CodeQR } from "@/components/pro/CodeQR";
import { Bloc, Bouton } from "@/components/pro/ui";
import { partagerFichier } from "@/lib/dessin-document";
import { t as T } from "@/lib/langue";
import type { Tableau } from "@/lib/pro";

const echapper = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, " ");

export function infosCarte(t: Tableau) {
  const f = t.facturation ?? {};
  const monTel = (t.annuaire ?? []).find((x) => x.id === t.moi.id)?.tel;
  return { entreprise: f.raison || t.structure.nom, nom: t.moi.nom, tel: monTel || f.telephone || "", email: f.email || "", adresse: f.adresse || "", avis: f.avis || "" };
}

export function versVcard(c: ReturnType<typeof infosCarte>): string {
  const l = ["BEGIN:VCARD", "VERSION:3.0", `FN:${echapper(c.nom || c.entreprise)}`, `N:${echapper(c.nom || c.entreprise)};;;;`, `ORG:${echapper(c.entreprise)}`];
  if (c.tel) l.push(`TEL;TYPE=WORK,VOICE:${c.tel.replace(/[^\d+]/g, "")}`);
  if (c.email) l.push(`EMAIL;TYPE=WORK:${c.email}`);
  if (c.adresse) l.push(`ADR;TYPE=WORK:;;${echapper(c.adresse)};;;;`);
  if (c.avis) l.push(`URL:${c.avis}`);
  l.push("END:VCARD", "");
  return l.join("\r\n");
}

export function CarteVisite({ t }: { t: Tableau }) {
  const c = infosCarte(t);
  const vcard = versVcard(c);
  return (
    <Bloc titre={T("Ma carte de visite")} range>
      <p className="text-sm text-gris">{T("Le client scanne ce code avec l'appareil photo de son téléphone et enregistre votre contact.")}</p>
      <CodeQR texte={vcard} legende={[c.nom, c.entreprise].filter(Boolean).join(" · ")} />
      <ul className="text-sm">
        <li><span className="font-semibold">{c.entreprise}</span>{c.nom && c.nom !== c.entreprise ? ` · ${c.nom}` : ""}</li>
        {c.tel && <li>{c.tel}</li>}
        {c.email && <li>{c.email}</li>}
        {c.adresse && <li>{c.adresse}</li>}
      </ul>
      {!c.tel && !c.email && <p className="text-sm text-gris">{T("Ajoutez votre téléphone et votre e-mail dans Devis, « Modifier mes informations de facturation ».")}</p>}
      <Bouton style="clair" onClick={() => partagerFichier("contact.vcf", new Blob([vcard], { type: "text/vcard" }), c.entreprise)}>{T("Envoyer ma carte (fichier contact)")}</Bouton>
    </Bloc>
  );
}
