"use client";

import { useState } from "react";
import { Bouton, Choix, Formulaire, Texte } from "@/components/pro/ui";
import { base, changerMotDePasse, connecter, inscrire, motDePasseOublie, SECTEURS } from "@/lib/pro";

const verifier = (email: string, mdp: string | null) =>
  !/^\S+@\S+\.\S+$/.test(email.trim())
    ? "Indiquez une adresse email valable."
    : mdp !== null && mdp.length < 8
      ? "Le mot de passe doit avoir au moins 8 caractères."
      : undefined;

export default function Connexion({ invitation, suite, creer = false }: { creer?: boolean; invitation: { structure: string; nom: string } | null; suite: () => void }) {
  const [mode, setMode] = useState<"connexion" | "inscription" | "oubli">(invitation || creer ? "inscription" : "connexion");
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [info, setInfo] = useState<string | null>(null);

  async function envoyer() {
    setInfo(null);
    const refus = verifier(email, mode === "oubli" ? null : mdp);
    if (refus) return refus;
    if (mode === "oubli") {
      await motDePasseOublie(email.trim());
      return setInfo("Si un compte existe avec cet email, vous allez recevoir un lien.");
    }
    if (mode === "inscription" && !(await inscrire(email.trim(), mdp))) {
      setMode("connexion");
      return setInfo("Compte créé. Ouvrez le lien reçu par email, puis connectez-vous ici.");
    }
    if (mode === "connexion") await connecter(email.trim(), mdp);
    suite();
  }

  return (
    <div className="space-y-5">
      {invitation ? (
        <p className="text-lg">
          Bonjour {invitation.nom}. <strong className="font-semibold">{invitation.structure}</strong> vous invite dans son
          équipe. Créez votre compte, ou connectez-vous si vous en avez déjà un.
        </p>
      ) : (
        mode === "inscription" && <p className="text-lg">Gratuit. Vous indiquerez votre entreprise juste après.</p>
      )}
      <h2 className="text-2xl font-extrabold">
        {mode === "connexion" ? "Se connecter" : mode === "inscription" ? "Créer un compte" : "Mot de passe oublié"}
      </h2>
      <p role="status" className={info ? "rounded-lg border-s-8 border-gain bg-brume p-4" : "sr-only"}>
        {info}
      </p>
      <Formulaire envoyer={envoyer} bouton={mode === "connexion" ? "Se connecter" : mode === "inscription" ? "Créer mon compte" : "Recevoir un lien"}>
        <Texte nom="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" valeur={email} changer={setEmail} />
        {mode !== "oubli" && (
          <Texte
            nom="Mot de passe"
            aide={mode === "inscription" ? "8 caractères au minimum" : undefined}
            type="password"
            autoComplete={mode === "inscription" ? "new-password" : "current-password"}
            valeur={mdp}
            changer={setMdp}
          />
        )}
      </Formulaire>
      <div className="space-y-2">
        {mode !== "connexion" && <Bouton style="clair" onClick={() => setMode("connexion")}>J'ai déjà un compte</Bouton>}
        {mode !== "inscription" && <Bouton style="clair" onClick={() => setMode("inscription")}>Créer un compte</Bouton>}
        {mode === "connexion" && <Bouton style="clair" onClick={() => setMode("oubli")}>Mot de passe oublié</Bouton>}
      </div>
    </div>
  );
}

export function NouveauMotDePasse({ suite }: { suite: () => void }) {
  const [mdp, setMdp] = useState("");
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold">Choisissez un nouveau mot de passe</h2>
      <Formulaire
        bouton="Enregistrer"
        envoyer={async () => {
          if (mdp.length < 8) return "Le mot de passe doit avoir au moins 8 caractères.";
          await changerMotDePasse(mdp);
          suite();
        }}
      >
        <Texte nom="Nouveau mot de passe" aide="8 caractères au minimum" type="password" autoComplete="new-password" valeur={mdp} changer={setMdp} />
      </Formulaire>
    </div>
  );
}

export function CreerStructure({ suite, annuler }: { suite: (id: string) => void; annuler?: () => void }) {
  const [nom, setNom] = useState("");
  const [secteur, setSecteur] = useState(SECTEURS[0]);
  const [responsable, setResponsable] = useState("");
  const [tel, setTel] = useState("");
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-extrabold">Votre structure</h2>
      <p>Si on vous a invité dans une équipe, ouvrez plutôt le lien que vous avez reçu.</p>
      <Formulaire
        bouton="Créer mon espace"
        annuler={annuler}
        envoyer={async () =>
          suite(await base<string>("creer_structure", { p_nom: nom, p_secteur: secteur, p_responsable: responsable, p_telephone: tel }))
        }
      >
        <Texte nom="Nom de la structure" autoComplete="organization" valeur={nom} changer={setNom} />
        <Choix nom="Votre activité" valeur={secteur} changer={setSecteur} options={SECTEURS.map((s) => [s, s])} />
        <Texte nom="Nom et prénom du responsable" autoComplete="name" valeur={responsable} changer={setResponsable} />
        <Texte nom="Téléphone" type="tel" autoComplete="tel" valeur={tel} changer={setTel} />
      </Formulaire>
    </div>
  );
}
