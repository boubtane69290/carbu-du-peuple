import { type FormEvent, useState } from "react";
import { nomCarburant } from "@/components/ChoixCarburant";
import { activerArrierePlan, type Alerte as Reglage, arreterArrierePlan, enPrix, idsSuivis } from "@/lib/alerte";
import { lireNombre, prixLitre, symbole } from "@/lib/format";
import { t } from "@/lib/langue";
import { deviseDe, paysDeId } from "@/lib/pays";
import { useStocke } from "@/lib/stockage";
import type { Carburant } from "@/lib/types";

/** Réglage de l'alerte prix, dans l'onglet Favoris. */
export default function Alerte({ favoris, carburant }: { favoris: string[]; carburant: Carburant }) {
  const [alerte, setAlerte] = useStocke<Reglage | null>("alerte", null);
  const [fond, setFond] = useStocke<boolean>("alerte-fond", false);
  const [seuil, setSeuil] = useState("");
  const [erreur, setErreur] = useState(false);
  const pays = paysDeId(favoris[0]);
  const devise = deviseDe(pays);

  async function activer(e: FormEvent) {
    e.preventDefault();
    const n = lireNombre(seuil);
    if (!(n > 0.01 && n < 200_000)) return setErreur(true);
    setErreur(false);
    setAlerte({ carburant, seuil: n, devise });
    setFond(await activerArrierePlan());
  }

  return (
    <section className="rounded-lg bg-white p-4">
      <h3 className="text-lg font-extrabold">{t("Alerte prix")}</h3>
      {alerte && idsSuivis(favoris, alerte.devise).length > 0 ? (
        <>
          <p className="mt-1">{t("Active : {carburant} à {prix} ou moins dans vos favoris.", { carburant: nomCarburant(alerte.carburant, pays), prix: enPrix(alerte.seuil, alerte.devise) })}</p>
          <p className="mt-1 text-gris">
            {fond
              ? t("Votre téléphone vérifie de temps en temps, même application fermée.")
              : t("Vous êtes prévenu quand vous ouvrez l'application. Sur Android, installez-la sur l'écran d'accueil puis réactivez l'alerte pour être prévenu application fermée.")}
          </p>
          <button
            type="button"
            onClick={() => {
              setAlerte(null);
              setFond(false);
              arreterArrierePlan();
            }}
            className="mt-1 h-11 font-semibold text-route underline underline-offset-4"
          >
            {t("Arrêter l'alerte")}
          </button>
        </>
      ) : (
        <form onSubmit={activer} noValidate className="mt-1">
          <label>
            {t("Me prévenir quand {carburant} passe à ({devise}/L) :", { carburant: nomCarburant(carburant, pays), devise: symbole(devise) })}
            <span className="mt-1 flex">
              <input
                inputMode="decimal"
                autoComplete="off"
                placeholder={devise === "EUR" ? prixLitre(1.6) : ""}
                value={seuil}
                onChange={(e) => setSeuil(e.currentTarget.value)}
                className="h-12 min-w-0 flex-1 rounded-s-lg border border-gris/60 px-3 text-lg"
              />
              <button type="submit" className="h-12 rounded-e-lg bg-route px-5 font-semibold text-white">{t("Activer")}</button>
            </span>
          </label>
          {erreur && <p role="alert" className="mt-1 text-perte">{t("Indiquez le prix au litre, par exemple 1,649.")}</p>}
        </form>
      )}
    </section>
  );
}
