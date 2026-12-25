"use client";

import { brancherReglages, debrancherReglages } from "@/lib/stockage";
import { PourLesArtisans } from "@/components/pro/Demarrer25";
import { cache } from "@/components/pro/Roles18";
import { affiche } from "@/lib/pro";
import Garage from "@/components/pro/Garage";
import { enAttente, envoyerAttente, mettreEnAttente, PEUT_ATTENDRE, sansReseau } from "@/lib/attente";
import { dernierEspace, effacerTableau, garderTableau, lireTableau } from "@/lib/copie-locale";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import RetourPage from "@/components/RetourPage";
import { toutAfficher } from "@/lib/suivre";
import Atelier from "@/components/pro/Atelier";
import Connexion, { CreerStructure, NouveauMotDePasse } from "@/components/pro/Connexion";
import Flotte from "@/components/pro/Flotte";
import Gestion from "@/components/pro/Gestion";
import MaJournee from "@/components/pro/MaJournee";
import { promesse } from "@/components/pro/Questions";
import Presentation from "@/components/pro/Presentation";
import ProSavingsCalculator from "@/components/pro/ProSavingsCalculator";
import Suivi from "@/components/pro/Suivi";
import { alertes as alertesDe } from "@/lib/echeances";
import Tickets from "@/components/pro/Tickets";
import Ventes from "@/components/pro/Ventes";
import { Notifications } from "@/components/pro/Messages";
import { Bouton } from "@/components/pro/ui";
import { base, deconnecter, type Droit, type Element as Ligne, GARAGE, ErreurPro, estConnecte, lireLienEmail, proConfigure, type PropsPro, type Tableau } from "@/lib/pro";
import { attendreLien, lienAttendu } from "@/lib/compte";
import { eteindre, prevenir } from "@/lib/notifications";
import { useLangue } from "@/lib/langue";
import { fixerMonnaie } from "@/lib/monnaie-pro";
import { TEXTES_PRO } from "@/lib/langue-pro";
import ChoixLangue from "@/components/ChoixLangue";
import { useStocke } from "@/lib/stockage";
import { locale, serveur as S, t as T } from "@/lib/langue";

type Ecran = "chargement" | "connexion" | "motdepasse" | "creation" | "choix" | "tableau";
import { MenuPanneau, type Onglet } from "@/components/pro/Menu";
import { Cloche } from "@/components/pro/Cloche";
import OngletChantiers from "@/components/pro/OngletChantiers";
interface Espace {
  id: string;
  nom: string;
}

const codeInvitation = () => new URLSearchParams(location.search).get("invitation");
const oublierInvitation = () => history.replaceState(null, "", location.pathname);

export default function EspacePro() {
  const [langue, setLangue] = useLangue(TEXTES_PRO);
  const [ecran, setEcran] = useState<Ecran>("chargement");
  const [espaces, setEspaces] = useState<Espace[]>([]);
  const [espace, setEspace] = useStocke<string>("pro-espace", "");
  const [t, setT] = useState<Tableau | null>(null);
  // Sans réseau : la dernière copie reçue, et l'heure où elle a été reçue.
  const [copieDu, setCopieDu] = useState<string | null>(null);
  const [enLigne, setEnLigne] = useState(true);
  useEffect(() => {
    const maj = () => setEnLigne(navigator.onLine);
    maj();
    window.addEventListener("online", maj);
    window.addEventListener("offline", maj);
    return () => { window.removeEventListener("online", maj); window.removeEventListener("offline", maj); };
  }, []);
  useEffect(() => {
    if (t && espace && !copieDu) garderTableau(espace, t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);
  const [onglet, setOnglet] = useState<Onglet>("journee");
  const [invitation, setInvitation] = useState<{ structure: string; nom: string } | null>(null);
  const [essai, setEssai] = useState(0);
  const [info, setInfo] = useState<{ texte: string; erreur: boolean } | null>(null);
  // Un message de réussite part tout seul après 6 secondes. Une erreur reste jusqu'à ce qu'on la ferme.
  useEffect(() => {
    if (!info || info.erreur) return;
    const minuteur = setTimeout(() => setInfo(null), 6000);
    return () => clearTimeout(minuteur);
  }, [info]);

  const echec = useCallback((e: unknown) => {
    setInfo({ texte: e instanceof Error ? S(e.message) : T("L'action n'a pas abouti."), erreur: true });
    if (e instanceof ErreurPro && e.deconnecte) {
      setT(null);
      setEcran("connexion");
    }
  }, []);

  const ouvrirEspace = useCallback(
    async (id: string) => {
      try {
        setT(await base<Tableau>("tableau", { p_structure: id }));
        setCopieDu(null);
      } catch (e) {
        const c = lireTableau(id);
        if (!c || !sansReseau(e)) throw e;
        setT(c.t);
        setCopieDu(c.le);
      }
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
            setInfo({ texte: T("Bienvenue dans l'équipe."), erreur: false });
          } catch (e) {
            if (e instanceof ErreurPro && e.deconnecte) throw e;
            setInfo({ texte: S((e as Error).message), erreur: true });
          }
          oublierInvitation();
          setInvitation(null);
        }
        let liste: Espace[];
        try {
          liste = await base<Espace[]>("mes_espaces");
        } catch (e) {
          // Sans réseau, on rouvre le dernier espace avec sa copie.
          const dernier = prefere || dernierEspace();
          if (sansReseau(e) && dernier && lireTableau(dernier)) return await ouvrirEspace(dernier);
          throw e;
        }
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
    if (lien === "erreur") setInfo({ texte: T("Ce lien n'est plus valable. Demandez-en un nouveau."), erreur: true });
    if (lien === "recovery") return setEcran("motdepasse");
    // Compte d'un particulier, confirmé par email : retour à son écran.
    if (lien && lienAttendu()) {
      attendreLien(false);
      location.replace("/particulier#compte");
      return;
    }
    if (estConnecte()) {
      demarrer(localStorage.getItem("pf:pro-espace")?.replace(/"/g, "") ?? "");
      return;
    }
    const code = codeInvitation();
    if (!code) return setEcran("connexion");
    base<{ structure: string; nom: string } | null>("voir_invitation", { p_code: code }, true)
      .then((i) => {
        setInvitation(i);
        if (!i) setInfo({ texte: T("Cette invitation n'est plus valable. Demandez un nouveau lien."), erreur: true });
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

  const [attente, setAttente] = useState(0);
  const compterAttente = () => setAttente(enAttente(espace).length);
  // Le réseau revient : on envoie ce qui attendait sur le téléphone.
  useEffect(() => {
    if (ecran !== "tableau" || !espace) return;
    const envoyer = async () => {
      if (!enAttente(espace).length) return compterAttente();
      const r = await envoyerAttente();
      compterAttente();
      if (r.envoyes || copieDu) base<Tableau>("tableau", { p_structure: espace }).then((x) => { setT(x); setCopieDu(null); }).catch(() => {});
      if (r.refus.length) setInfo({ texte: `${T("Un envoi fait sans réseau a été refusé :")} ${r.refus.map((x) => S(x)).join(" ")}`, erreur: true });
      else if (r.envoyes) setInfo({ texte: T("{a} envoi(s) fait(s) sans réseau sont arrivés.", { a: r.envoyes }), erreur: false });
    };
    envoyer();
    window.addEventListener("online", envoyer);
    return () => window.removeEventListener("online", envoyer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ecran, espace]);

  if (!proConfigure) return <Presentation langue={<ChoixLangue valeur={langue} changer={setLangue} style="max-w-[50%] border border-gris/40 bg-white" />} />;

  const faire: PropsPro["faire"] = async (fonction, args, succes) => {
    setInfo(null);
    try {
      try {
        await base(fonction, args);
      } catch (e) {
        if (!PEUT_ATTENDRE.has(fonction) || !sansReseau(e)) throw e;
        if (!mettreEnAttente(espace, fonction, args)) throw new Error(T("Pas de réseau, et plus de place sur le téléphone. Réessayez plus tard."));
        compterAttente();
        // L'écran montre tout de suite ce qui a été coché ou ajouté.
        if (fonction === "element_etat") setT((x) => x && { ...x, elements: (x.elements ?? []).map((e) => (e.id === args.p_id ? { ...e, etat: args.p_etat as Ligne["etat"] } : e)) });
        if (fonction === "element" && !args.p_id) setT((x) => x && { ...x, elements: [...(x.elements ?? []), { id: `attente-${Date.now()}`, sorte: args.p_sorte, projet: args.p_projet ?? null, vehicule: args.p_vehicule ?? null, libelle: String(args.p_libelle), quantite: (args.p_quantite as number) ?? null, unite: String(args.p_unite ?? ""), prix_ht: (args.p_prix as number) ?? null, seuil: (args.p_seuil as number) ?? null, etat: "a_faire", membre: null, nom: null, depuis: null, fait_par: null } as unknown as Ligne] });
        setInfo({ texte: T("Pas de réseau : c'est gardé sur ce téléphone. Ce sera envoyé tout seul dès le retour du réseau."), erreur: false });
        return true;
      }
      if (fonction === "message" || fonction === "fil_ecrire" || fonction === "outil_signaler") prevenir(espace);
      if (fonction === "supprimer_structure") await demarrer("");
      else await ouvrirEspace(espace);
      setInfo(succes ? { texte: succes, erreur: false } : null);
      return true;
    } catch (e) {
      echec(e);
      return false;
    }
  };

  async function quitter() {
    await eteindre().catch(() => {}); // avant : il faut encore être connecté
    deconnecter();
    setT(null);
    effacerTableau();
    setEspace("");
    setOnglet("journee");
    setInfo(null);
    setEcran("connexion");
  }

  async function supprimerCompte() {
    if (!confirm(T("Supprimer votre compte ? Vous n'aurez plus accès à cette équipe. C'est définitif."))) return;
    try {
      await base("supprimer_compte");
      await quitter();
      setInfo({ texte: T("Votre compte est supprimé."), erreur: false });
    } catch (e) {
      echec(e);
    }
  }

  fixerMonnaie(t?.structure.devise); // avant d'afficher les écrans
  const droit = (d: Droit) => t?.moi.permissions.includes(d) ?? false;
  const urgentes = t ? alertesDe(t, droit("equipe")).filter((a) => a.niveau < 2) : [];
  const alertes = t
    ? {
        journee: t.messages.filter((m) => m.pour_moi && !m.lu).length,
        flotte: t.vehicules.filter((v) => v.trajet?.demande).length + urgentes.filter((a) => a.onglet === "flotte").length,
        suivi: t.messages.filter((m) => m.type === "probleme" && !m.regle).length + urgentes.filter((a) => a.onglet === "suivi").length,
        tickets: 0,
        devis: alertesDe(t, droit("equipe")).filter((a) => a.onglet === "devis").length,
        gestion: urgentes.filter((a) => a.onglet === "gestion").length,
      }
    : null;
  // Tous les onglets possibles, du plus utile au moins utile : les 4 premiers vont dans la barre du bas, le reste dans « Plus ».
  const onglets: [Onglet, string, boolean, string][] = [
    ["journee", T("Ma journée"), true, "M3 11.5 12 4l9 7.5M5 10v10h14V10M10 20v-6h4v6"],
    ["chantiers", T("Chantiers"), !!t && affiche(t, "chantiers"), "M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"],
    ["devis", T("Devis"), droit("comptabilite") && (!t || (affiche(t, "devis") && !cache(t, "devis"))), "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"],
    ["tickets", T("Frais"), true, "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"],
    ["flotte", T("Flotte"), droit("trajets"), "M3 16V7h11v9M14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"],
    ["suivi", T("Suivi"), droit("trajets") || droit("entretien"), "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-.5-.5-2.5z"],
    ["gestion", droit("equipe") ? T("Gestion") : T("Compte"), true, "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"],
  ];
  const disponibles = onglets.filter(([, , v]) => v);
  const barre = disponibles.slice(0, 4);
  const [menu, setMenu] = useState(false);
  // Changer d'onglet remet toujours la page entière.
  useEffect(() => toutAfficher(), [onglet]);
  // Paquet 50 : les réglages suivent le compte. Un seul branchement par espace, mis à jour à chaque nouveau tableau.
  const reglagesVus = useRef<string>("");
  useEffect(() => {
    if (!t) return;
    const empreinte = `${t.structure.id}:${JSON.stringify(t.moi.reglages ?? {})}`;
    if (reglagesVus.current === empreinte) return;
    reglagesVus.current = empreinte;
    const attente = new Map<string, ReturnType<typeof setTimeout>>();
    brancherReglages(t.moi.reglages, (cle, valeur) => {
      clearTimeout(attente.get(cle));
      attente.set(cle, setTimeout(() => { base("reglage", { p_structure: t.structure.id, p_cle: cle, p_valeur: JSON.stringify(valeur ?? null) }).catch(() => {}); }, 800));
    });
  }, [t]);
  useEffect(() => () => debrancherReglages(), []);
  // Un composant peut demander d'aller à un autre onglet (paquet 30 : ouvrir le chantier créé depuis le devis).
  useEffect(() => {
    const f = (e: Event) => { const o = (e as CustomEvent<Onglet>).detail; if (disponibles.some(([id]) => id === o)) { setOnglet(o); window.scrollTo(0, 0); } };
    window.addEventListener("fx-aller", f);
    return () => window.removeEventListener("fx-aller", f);
  }, [disponibles]);
  // Raccourcis de l'accueil : /pro#devis, /pro#chantiers… ouvrent directement le bon onglet.
  const lienLu = useRef(false);
  useEffect(() => {
    if (lienLu.current || !t) return;
    lienLu.current = true;
    const h = location.hash.slice(1);
    if (h && disponibles.some(([id]) => id === h)) setOnglet(h as Onglet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t]);

  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <header className="bg-brume px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-4">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">{T("Changer de mode")}</Link>
          <span className="flex items-center gap-2">
            <ChoixLangue valeur={langue} changer={setLangue} style="max-w-[9rem] border border-gris/40 bg-white" />
            {t && ecran === "tableau" && <Cloche t={t} droit={droit} aller={(o) => { setOnglet(o); window.scrollTo(0, 0); }} />}
          </span>
        </div>
        <h1 className="mt-2 text-3xl leading-tight font-extrabold">{t && ecran === "tableau" ? t.structure.nom : T("Espace Pro, Flottes & Locations")}</h1>
      </header>

      {/* Le message reste collé en bas de l'écran, au-dessus des onglets : on le voit même quand la page a défilé. */}
      <div
        role={info?.erreur ? "alert" : "status"}
        className={`pointer-events-none fixed inset-x-0 z-[60] px-3 ${ecran === "tableau" ? "bottom-[calc(5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1rem+env(safe-area-inset-bottom))]"}`}
      >
        {info && (
          <div className={`pointer-events-auto mx-auto flex max-w-xl items-start gap-3 rounded-xl border-2 border-s-8 bg-white px-4 py-3 shadow-lg ${info.erreur ? "border-perte" : "border-gain"}`}>
            <span aria-hidden="true" className={`pt-2 text-xl font-extrabold ${info.erreur ? "text-perte" : "text-gain"}`}>{info.erreur ? "!" : "✓"}</span>
            <p className="flex-1 pt-2 font-semibold">{info.texte}</p>
            <button type="button" aria-label={T("Fermer le message")} onClick={() => setInfo(null)} className="grid size-11 shrink-0 place-items-center text-2xl text-gris">
              <span aria-hidden="true">×</span>
            </button>
          </div>
        )}
      </div>

      <main className="px-3 py-4">
        <RetourPage tr={(x) => T(x)} />
        {ecran === "tableau" && (!enLigne || copieDu) && (
          <p role="status" className="mb-3 rounded-lg border-s-8 border-s-perte bg-white px-4 py-3">
            <span className="block font-extrabold">{T("Hors ligne")}{attente > 0 ? ` : ${T("{a} action(s) en attente", { a: attente })}` : ""}</span>
            {copieDu && <span className="block text-sm">{T("Vous voyez les données du {a}.", { a: new Date(copieDu).toLocaleString(locale(), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) })}</span>}
            <span className="block text-sm">{T("Cochez, pointez, prenez des photos : tout part tout seul dès le retour du réseau.")}</span>
          </p>
        )}
        {attente > 0 && enLigne && !copieDu && ecran === "tableau" && <p role="status" className="mb-3 rounded-lg border-s-8 border-s-signal bg-white px-4 py-3 font-semibold">{T("{a} en attente de réseau, gardé(s) sur ce téléphone.", { a: attente })}</p>}
        {ecran === "chargement" && <p role="status" className="py-8 text-center text-lg">{T("Un instant…")}</p>}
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
        {(ecran === "connexion" || ecran === "creation") && <p className="mt-6 border-s-4 border-s-route ps-3">{promesse()}</p>}
        {(ecran === "connexion" || ecran === "creation") && (
          <p className="mt-3 text-[0.95rem]">
            {T("En créant un compte ou un espace, vous acceptez les conditions d'utilisation et le contrat de sous-traitance des données.")}{" "}
            <a href="/conditions" className="underline underline-offset-4">{T("Conditions d'utilisation")}</a>,{" "}
            <a href="/sous-traitance" className="underline underline-offset-4">{T("Contrat de sous-traitance des données")}</a>,{" "}
            <a href="/entreprises" className="underline underline-offset-4">{T("Pour les entreprises")}</a>
          </p>
        )}
        {ecran === "connexion" && !invitation && <PourLesArtisans />}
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
              setInfo({ texte: T("Mot de passe changé."), erreur: false });
              demarrer(espace);
            }}
          />
        )}
        {ecran === "creation" && (
          <>
            <CreerStructure
              annuler={espaces.length ? () => setEcran("choix") : undefined}
              suite={(id) => {
                // Le nouveau responsable arrive sur « Ma journée », où « Pour bien démarrer » lui montre les premières étapes.
                setOnglet("journee");
                window.scrollTo({ top: 0 });
                demarrer(id);
              }}
            />
            <div className="mt-3">
              <Bouton style="clair" onClick={quitter}>{T("Se déconnecter")}</Bouton>
            </div>
          </>
        )}
        {ecran === "choix" && (
          <div className="space-y-3">
            <h2 className="text-2xl font-extrabold">{T("Quelle structure ?")}</h2>
            {espaces.map((x) => (
              <Bouton key={x.id} onClick={() => ouvrirEspace(x.id).catch(echec)}>{x.nom}</Bouton>
            ))}
            <Bouton style="clair" onClick={() => setEcran("creation")}>{T("Créer une autre structure")}</Bouton>
            <Bouton style="clair" onClick={quitter}>{T("Se déconnecter")}</Bouton>
          </div>
        )}
        {ecran === "tableau" && t && (
          <>
            {onglet === "journee" && <Notifications />}
            {onglet === "journee" && (droit("entretien") || droit("equipe")) && affiche(t, "atelier") && <Atelier t={t} droit={droit} faire={faire} />}
            {onglet === "journee" && (droit("entretien") || droit("trajets")) && t.structure.secteur === GARAGE && <Garage t={t} droit={droit} faire={faire} />}
            {onglet === "journee" && (
              <MaJournee
                t={t}
                droit={droit}
                faire={faire}
                aller={(o, vue) => {
                  if (o === "flotte" && vue) try { sessionStorage.setItem("fx-flotte-vue", vue); } catch {}
                  if (o === "chantiers" && vue) try { sessionStorage.setItem("fx-chantiers-vue", vue); } catch {}
                  setOnglet(o);
                  window.scrollTo(0, 0);
                }}
              />
            )}
            {onglet === "chantiers" && affiche(t, "chantiers") && <OngletChantiers t={t} droit={droit} faire={faire} aller={() => setOnglet("devis")} />}
            {onglet === "flotte" && droit("trajets") && <Flotte t={t} droit={droit} faire={faire} />}
            {onglet === "suivi" && (droit("trajets") || droit("entretien")) && <Suivi t={t} droit={droit} faire={faire} />}
            {onglet === "tickets" && <Tickets t={t} droit={droit} faire={faire} />}
            {onglet === "devis" && droit("comptabilite") && !cache(t, "devis") && <Ventes t={t} droit={droit} faire={faire} />}
            {onglet === "gestion" && (
              <Gestion t={t} droit={droit} faire={faire} quitter={quitter} supprimerCompte={supprimerCompte} changerEspace={() => setEcran("choix")} />
            )}
          </>
        )}
      </main>
      {menu && t && <MenuPanneau t={t} droit={droit} pages={disponibles.slice(4).map(([o, n, , tr]) => [o, n, tr])} visibles={disponibles.map(([o]) => o)} aller={(o) => { setOnglet(o); setInfo(null); window.scrollTo(0, 0); }} fermer={() => setMenu(false)} />}

      {ecran === "tableau" && t && (
        <nav aria-label={T("Espace Pro")} className="fixed inset-x-0 bottom-0 z-10 border-t border-trait bg-white pb-[env(safe-area-inset-bottom)]">
          <ul className="mx-auto flex max-w-xl">
            {barre.map(([id, nom, , trace]) => (
              <li key={id} className="flex-1">
                <button
                  type="button"
                  aria-current={onglet === id ? "page" : undefined}
                  onClick={() => {
                    toutAfficher();
                    setOnglet(id);
                    setInfo(null);
                    window.scrollTo(0, 0);
                  }}
                  className={`relative flex h-16 w-full flex-col items-center justify-center gap-0.5 border-t-2 px-0.5 text-center text-[0.8rem] leading-tight font-semibold ${onglet === id ? "border-route text-route" : "border-transparent text-gris"}`}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={trace} /></svg>
                  <span className="max-w-full truncate">{nom}</span>
                  {!!alertes?.[id as keyof typeof alertes] && (
                    <span className="absolute end-2 top-1 grid min-w-5 place-items-center rounded-full bg-perte px-1 text-xs font-semibold text-white">
                      {alertes[id as keyof typeof alertes]}
                      <span className="sr-only">{" "}{T("à traiter")}</span>
                    </span>
                  )}
                </button>
              </li>
            ))}
            <li className="flex-1">
              <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog"
                className={`relative flex h-16 w-full flex-col items-center justify-center gap-0.5 border-t-2 px-0.5 text-center text-[0.8rem] leading-tight font-semibold ${!barre.some(([id]) => id === onglet) ? "border-route text-route" : "border-transparent text-gris"}`}>
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
                <span>{T("Plus")}</span>
              </button>
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
