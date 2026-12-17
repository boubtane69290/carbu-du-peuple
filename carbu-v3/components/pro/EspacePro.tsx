"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Connexion, { CreerStructure, NouveauMotDePasse } from "@/components/pro/Connexion";
import Flotte from "@/components/pro/Flotte";
import Gestion from "@/components/pro/Gestion";
import MaJournee from "@/components/pro/MaJournee";
import Presentation from "@/components/pro/Presentation";
import ProSavingsCalculator from "@/components/pro/ProSavingsCalculator";
import Suivi, { urgence } from "@/components/pro/Suivi";
import Tickets from "@/components/pro/Tickets";
import { Bouton } from "@/components/pro/ui";
import { base, deconnecter, type Droit, ErreurPro, estConnecte, lireLienEmail, proConfigure, type PropsPro, type Tableau } from "@/lib/pro";
import { enFrancais } from "@/lib/langue";
import { useStocke } from "@/lib/stockage";

type Ecran = "chargement" | "connexion" | "motdepasse" | "creation" | "choix" | "tableau";
type Onglet = "journee" | "flotte" | "suivi" | "tickets" | "gestion";
interface Espace {
  id: string;
  nom: string;
}

const codeInvitation = () => new URLSearchParams(location.search).get("invitation");
const oublierInvitation = () => history.replaceState(null, "", location.pathname);

export default function EspacePro() {
  useState(() => typeof document !== "undefined" && enFrancais()); // écran en français seulement
  const [ecran, setEcran] = useState<Ecran>("chargement");
  const [espaces, setEspaces] = useState<Espace[]>([]);
  const [espace, setEspace] = useStocke<string>("pro-espace", "");
  const [t, setT] = useState<Tableau | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("journee");
  const [invitation, setInvitation] = useState<{ structure: string; nom: string } | null>(null);
  const [essai, setEssai] = useState(0);
  const [info, setInfo] = useState<{ texte: string; erreur: boolean } | null>(null);

  const echec = useCallback((e: unknown) => {
    setInfo({ texte: e instanceof Error ? e.message : "L'action n'a pas abouti.", erreur: true });
    if (e instanceof ErreurPro && e.deconnecte) {
      setT(null);
      setEcran("connexion");
    }
  }, []);

  const ouvrirEspace = useCallback(
    async (id: string) => {
      setT(await base<Tableau>("tableau", { p_structure: id }));
      setEspace(id);
      setEcran("tableau");
    },
    [setEspace],
  );

  /** Après la connexion : accepte l'invitation éventuelle, puis ouvre le bon espace. */
  const demarrer = useCallback(
    async (prefere: string) => {
      try {
        const code = codeInvitation();
        if (code) {
          try {
            prefere = await base<string>("accepter_invitation", { p_code: code });
            setInfo({ texte: "Bienvenue dans l'équipe.", erreur: false });
          } catch (e) {
            if (e instanceof ErreurPro && e.deconnecte) throw e;
            setInfo({ texte: (e as Error).message, erreur: true });
          }
          oublierInvitation();
          setInvitation(null);
        }
        const liste = await base<Espace[]>("mes_espaces");
        setEspaces(liste);
        const choisi = liste.find((x) => x.id === prefere) ?? (liste.length === 1 ? liste[0] : undefined);
        if (choisi) await ouvrirEspace(choisi.id);
        else setEcran(liste.length ? "choix" : "creation");
      } catch (e) {
        echec(e);
        if (!(e instanceof ErreurPro && e.deconnecte)) setEcran("connexion");
      }
    },
    [echec, ouvrirEspace],
  );

  useEffect(() => {
    if (!proConfigure) return;
    const lien = lireLienEmail();
    if (lien === "erreur") setInfo({ texte: "Ce lien n'est plus valable. Demandez-en un nouveau.", erreur: true });
    if (lien === "recovery") return setEcran("motdepasse");
    if (estConnecte()) {
      demarrer(localStorage.getItem("pf:pro-espace")?.replace(/"/g, "") ?? "");
      return;
    }
    const code = codeInvitation();
    if (!code) return setEcran("connexion");
    base<{ structure: string; nom: string } | null>("voir_invitation", { p_code: code }, true)
      .then((i) => {
        setInvitation(i);
        if (!i) setInfo({ texte: "Cette invitation n'est plus valable. Demandez un nouveau lien.", erreur: true });
      })
      .catch(echec)
      .finally(() => setEcran("connexion"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Actualise quand on revient sur l'application, par exemple après un appel.
  useEffect(() => {
    if (ecran !== "tableau" || !espace) return;
    const revenir = () => {
      if (document.visibilityState === "visible") base<Tableau>("tableau", { p_structure: espace }).then(setT).catch(() => {});
    };
    document.addEventListener("visibilitychange", revenir);
    const minuterie = setInterval(revenir, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", revenir);
      clearInterval(minuterie);
    };
  }, [ecran, espace]);

  if (!proConfigure) return <Presentation />;

  const faire: PropsPro["faire"] = async (fonction, args, succes) => {
    setInfo(null);
    try {
      await base(fonction, args);
      setInfo(succes ? { texte: succes, erreur: false } : null);
      if (fonction === "supprimer_structure") await demarrer("");
      else await ouvrirEspace(espace);
      return true;
    } catch (e) {
      echec(e);
      return false;
    }
  };

  function quitter() {
    deconnecter();
    setT(null);
    setEspace("");
    setOnglet("journee");
    setInfo(null);
    setEcran("connexion");
  }

  async function supprimerCompte() {
    if (!confirm("Supprimer votre compte ? Vous n'aurez plus accès à cette équipe. C'est définitif.")) return;
    try {
      await base("supprimer_compte");
      quitter();
      setInfo({ texte: "Votre compte est supprimé.", erreur: false });
    } catch (e) {
      echec(e);
    }
  }

  const droit = (d: Droit) => t?.moi.permissions.includes(d) ?? false;
  const parId = new Map(t?.vehicules.map((v) => [v.id, v]));
  const alertes = t
    ? {
        journee: t.messages.filter((m) => m.pour_moi && !m.lu).length,
        flotte: t.vehicules.filter((v) => v.trajet?.demande).length,
        suivi: t.messages.filter((m) => m.type === "probleme" && !m.regle).length + t.entretiens.filter((e) => urgence(e, parId.get(e.vehicule)) === 0).length,
        tickets: 0,
        gestion: 0,
      }
    : null;
  const onglets: [Onglet, string, boolean][] = [
    ["journee", "Ma journée", true],
    ["flotte", "Flotte", droit("trajets")],
    ["suivi", "Suivi", droit("trajets") || droit("entretien")],
    ["tickets", "Tickets", true],
    ["gestion", droit("equipe") ? "Gestion" : "Compte", true],
  ];

  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <header className="bg-asphalte px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-4 text-white">
        <Link href="/" className="inline-flex h-11 items-center underline underline-offset-4">Changer de mode</Link>
        <h1 className="text-2xl leading-tight font-extrabold">{t && ecran === "tableau" ? t.structure.nom : "Espace Pro, Flottes & Locations"}</h1>
      </header>

      <div role={info?.erreur ? "alert" : "status"} className={info ? `flex items-start gap-3 border-b border-trait border-s-8 bg-white px-4 py-3 ${info.erreur ? "border-s-perte" : "border-s-gain"}` : ""}>
        {info && (
          <>
            <p className="flex-1 pt-2">{info.texte}</p>
            <button type="button" aria-label="Fermer le message" onClick={() => setInfo(null)} className="grid size-11 place-items-center text-2xl text-gris">
              <span aria-hidden="true">×</span>
            </button>
          </>
        )}
      </div>

      <main className="px-4 py-5">
        {ecran === "chargement" && <p role="status" className="py-8 text-center text-lg">Un instant…</p>}
        {ecran === "connexion" && (
          <div id="compte">
          <Connexion
            key={`${invitation?.structure}${essai}`}
            creer={essai > 0}
            invitation={invitation}
            suite={() => {
              setInfo(null);
              demarrer(espace);
            }}
          />
          </div>
        )}
        {ecran === "connexion" && !invitation && (
          <div className="mt-10">
            <ProSavingsCalculator
              essayer={() => {
                setEssai(essai + 1);
                document.getElementById("compte")?.scrollIntoView({ block: "start" });
              }}
            />
          </div>
        )}
        {ecran === "motdepasse" && (
          <NouveauMotDePasse
            suite={() => {
              setInfo({ texte: "Mot de passe changé.", erreur: false });
              demarrer(espace);
            }}
          />
        )}
        {ecran === "creation" && (
          <>
            <CreerStructure
              annuler={espaces.length ? () => setEcran("choix") : undefined}
              suite={(id) => {
                setOnglet("gestion");
                demarrer(id);
              }}
            />
            <div className="mt-3">
              <Bouton style="clair" onClick={quitter}>Se déconnecter</Bouton>
            </div>
          </>
        )}
        {ecran === "choix" && (
          <div className="space-y-3">
            <h2 className="text-2xl font-extrabold">Quelle structure ?</h2>
            {espaces.map((x) => (
              <Bouton key={x.id} onClick={() => ouvrirEspace(x.id).catch(echec)}>{x.nom}</Bouton>
            ))}
            <Bouton style="clair" onClick={() => setEcran("creation")}>Créer une autre structure</Bouton>
            <Bouton style="clair" onClick={quitter}>Se déconnecter</Bouton>
          </div>
        )}
        {ecran === "tableau" && t && (
          <>
            {onglet === "journee" && <MaJournee t={t} droit={droit} faire={faire} />}
            {onglet === "flotte" && droit("trajets") && <Flotte t={t} droit={droit} faire={faire} />}
            {onglet === "suivi" && (droit("trajets") || droit("entretien")) && <Suivi t={t} droit={droit} faire={faire} />}
            {onglet === "tickets" && <Tickets t={t} droit={droit} faire={faire} />}
            {onglet === "gestion" && (
              <Gestion t={t} droit={droit} faire={faire} quitter={quitter} supprimerCompte={supprimerCompte} changerEspace={() => setEcran("choix")} />
            )}
          </>
        )}
      </main>

      {ecran === "tableau" && t && (
        <nav aria-label="Espace Pro" className="fixed inset-x-0 bottom-0 z-10 border-t border-trait bg-white pb-[env(safe-area-inset-bottom)]">
          <ul className="mx-auto flex max-w-xl">
            {onglets.filter(([, , visible]) => visible).map(([id, nom]) => (
              <li key={id} className="flex-1">
                <button
                  type="button"
                  aria-current={onglet === id ? "page" : undefined}
                  onClick={() => {
                    setOnglet(id);
                    setInfo(null);
                    window.scrollTo(0, 0);
                  }}
                  className={`flex h-16 w-full items-center justify-center gap-1 border-t-4 px-0.5 text-[0.95rem] ${onglet === id ? "border-signal font-extrabold" : "border-transparent text-gris"}`}
                >
                  {nom}
                  {!!alertes?.[id] && (
                    <span className="grid min-w-5 place-items-center rounded-full bg-perte px-1 text-sm font-semibold text-white">
                      {alertes[id]}
                      <span className="sr-only"> à traiter</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
