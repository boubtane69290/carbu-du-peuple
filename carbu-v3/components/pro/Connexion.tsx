"use client";

import { useState } from "react";
import { Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { attendreLien } from "@/lib/compte";
import { listeMonnaies } from "@/lib/monnaie-pro";
import { deviner } from "@/lib/ou";
import { deviseDe } from "@/lib/pays";
import { AUTRE_METIER, base, changerMotDePasse, connecter, inscrire, motDePasseOublie, SECTEURS } from "@/lib/pro";
import { serveur as S, t as T } from "@/lib/langue";

const verifier = (email: string, mdp: string | null) =>
  !/^\S+@\S+\.\S+$/.test(email.trim())
    ? T("Indiquez une adresse email valable.")
    : mdp !== null && mdp.length < 8
      ? T("Le mot de passe doit avoir au moins 8 caractères.")
      : undefined;

export default function Connexion({ invitation, suite, creer = false, perso = false }: { creer?: boolean; /** compte d'un particulier */ perso?: boolean; invitation: { structure: string; nom: string } | null; suite: () => void }) {
  const [mode, setMode] = useState<"connexion" | "inscription" | "oubli">(invitation || creer ? "inscription" : "connexion");
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [info, setInfo] = useState<string | null>(null);

  async function envoyer() {
    setInfo(null);
    const refus = verifier(email, mode === "oubli" ? null : mdp);
    if (refus) return refus;
    attendreLien(perso && mode !== "connexion");
    if (mode === "oubli") {
      await motDePasseOublie(email.trim());
      return setInfo(T("Si un compte existe avec cet email, vous allez recevoir un lien."));
    }
    if (mode === "inscription" && !(await inscrire(email.trim(), mdp))) {
      setMode("connexion");
      return setInfo(T("Compte créé. Ouvrez le lien reçu par email, puis connectez-vous ici."));
    }
    if (mode === "connexion") await connecter(email.trim(), mdp);
    attendreLien(false);
    suite();
  }

  return (
    <div className="space-y-5">
      {invitation ? (
        <p className="text-lg">{T("Bonjour {a}. {b} vous invite dans son équipe. Créez votre compte, ou connectez-vous si vous en avez déjà un.", { a: invitation.nom, b: invitation.structure })}</p>
      ) : (
        mode === "inscription" && !perso && <p className="text-lg">{T("Gratuit. Vous indiquerez votre entreprise juste après.")}</p>
      )}
      <h2 className="text-2xl font-extrabold">
        {mode === "connexion" ? T("Se connecter") : mode === "inscription" ? T("Créer un compte") : T("Mot de passe oublié")}
      </h2>
      <p role="status" className={info ? "rounded-lg border-s-8 border-gain bg-brume p-4" : "sr-only"}>
        {info}
      </p>
      <Formulaire envoyer={envoyer} bouton={mode === "connexion" ? T("Se connecter") : mode === "inscription" ? T("Créer mon compte") : T("Recevoir un lien")}>
        <Texte nom={T("Email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" valeur={email} changer={setEmail} />
        {mode !== "oubli" && (
          <Texte
            nom={T("Mot de passe")}
            aide={mode === "inscription" ? T("8 caractères au minimum") : undefined}
            type="password"
            autoComplete={mode === "inscription" ? "new-password" : "current-password"}
            valeur={mdp}
            changer={setMdp}
          />
        )}
      </Formulaire>
      <div className="space-y-2">
        {mode !== "connexion" && <Bouton style="clair" onClick={() => setMode("connexion")}>{T("J'ai déjà un compte")}</Bouton>}
        {mode !== "inscription" && <Bouton style="clair" onClick={() => setMode("inscription")}>{T("Créer un compte")}</Bouton>}
        {mode === "connexion" && <Bouton style="clair" onClick={() => setMode("oubli")}>{T("Mot de passe oublié")}</Bouton>}
      </div>
    </div>
  );
}

export function NouveauMotDePasse({ suite }: { suite: () => void }) {
  const [mdp, setMdp] = useState("");
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold">{T("Choisissez un nouveau mot de passe")}</h2>
      <Formulaire
        bouton={T("Enregistrer")}
        envoyer={async () => {
          if (mdp.length < 8) return T("Le mot de passe doit avoir au moins 8 caractères.");
          await changerMotDePasse(mdp);
          suite();
        }}
      >
        <Texte nom={T("Nouveau mot de passe")} aide={T("8 caractères au minimum")} type="password" autoComplete="new-password" valeur={mdp} changer={setMdp} />
      </Formulaire>
    </div>
  );
}

export function CreerStructure({ suite, annuler }: { suite: (id: string) => void; annuler?: () => void }) {
  const [nom, setNom] = useState("");
  const [secteur, setSecteur] = useState(SECTEURS[0]);
  const [metier, setMetier] = useState("");
  const autre = secteur === AUTRE_METIER;
  const [responsable, setResponsable] = useState("");
  const [tel, setTel] = useState("");
  const [devise, setDevise] = useState(() => deviseDe(deviner()));
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold">{T("Votre structure")}</h2>
      <p>{T("Si on vous a invité dans une équipe, ouvrez plutôt le lien que vous avez reçu.")}</p>
      <Formulaire
        bouton={T("Créer mon espace")}
        annuler={annuler}
        envoyer={async () => {
          if (autre && metier.trim().length < 2) return T("Indiquez votre métier.");
          suite(await base<string>("creer_structure", { p_nom: nom, p_secteur: autre ? metier.trim() : secteur, p_responsable: responsable, p_telephone: tel, p_devise: devise }));
        }}
      >
        <Texte nom={T("Nom de la structure")} autoComplete="organization" valeur={nom} changer={setNom} />
        <Choix nom={T("Votre activité")} valeur={secteur} changer={setSecteur} options={[...SECTEURS.map((s): [string, string] => [s, T(s)]), [AUTRE_METIER, T("Autre métier (je l'écris)")]]} />
        {autre && <Texte nom={T("Votre métier")} placeholder={T("Par exemple : paysagiste, plaquiste, coiffeur à domicile…")} maxLength={60} valeur={metier} changer={setMetier} />}
        <Texte nom={T("Nom et prénom du responsable")} autoComplete="name" valeur={responsable} changer={setResponsable} />
        <Texte nom={T("Téléphone")} type="tel" autoComplete="tel" valeur={tel} changer={setTel} />
        <Choix nom={T("Monnaie de l'entreprise")} valeur={devise} changer={setDevise} options={listeMonnaies()} />
      </Formulaire>
    </div>
  );
}
