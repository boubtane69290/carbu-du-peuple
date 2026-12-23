"use client";
// « Ce que vous risquez sans outil » : de vraies amendes françaises, et ce que FULLX fait vraiment pour les éviter.
import { t as T } from "@/lib/langue";

export default function Risques() {
  const lignes: [string, string, string][] = [
    [T("Un radar flashe un véhicule de l'entreprise et personne ne désigne le conducteur"), T("675 € d'amende pour l'entreprise, en plus de l'amende d'origine (450 € sous 15 jours, 1 875 € en retard)"), T("« Qui conduisait ? » retrouve le conducteur avec la date et l'heure de l'avis.")],
    [T("Un contrôle technique dépassé"), T("135 € d'amende, jusqu'à 750 €, et le véhicule peut être immobilisé"), T("Un rappel avant l'échéance, et toute l'équipe voit un contrôle dépassé avant de partir.")],
    [T("Un véhicule qui roule sans assurance"), T("Un délit : jusqu'à 3 750 € d'amende"), T("La fin d'assurance de chaque véhicule est rappelée à l'avance.")],
    [T("Une mention obligatoire oubliée sur une facture"), T("15 € par mention oubliée, jusqu'au quart du montant de la facture"), T("Les mentions obligatoires sont écrites toutes seules sur chaque facture.")],
    [T("Un travail fait sans facture"), T("Une amende de 50 % du montant"), T("La facture se fait en une minute, depuis le devis ou la location.")],
    [T("Des travaux sans devis signé"), T("Pas d'amende, mais un client qui conteste et un impayé difficile à réclamer"), T("Le client signe le devis sur place ou à distance, depuis son téléphone.")],
  ];
  return (
    <section aria-labelledby="risques" className="pt-10">
      <h2 id="risques" className="text-2xl font-extrabold">{T("Ce que vous risquez sans outil")}</h2>
      <p className="mt-2">{T("De vraies sanctions, prévues par la loi en France :")}</p>
      <ul className="mt-4 space-y-3">
        {lignes.map(([cas, prix, aide]) => (
          <li key={cas} className="rounded-lg border-s-8 border-perte bg-white p-4 shadow-[0_0_0_1px_var(--color-trait)]">
            <p className="font-semibold">{cas}</p>
            <p className="mt-1 text-lg font-extrabold text-perte">{prix}</p>
            <p className="mt-2"><span className="font-semibold text-gain">{T("Avec FULLX :")}</span> {aide}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-gris">{T("Montants en vigueur en France fin 2026 (Code de la route, article 1737 du Code général des impôts). FULLX vous aide à ne rien oublier, mais ne remplace pas un comptable. FULLX n'est pas une plateforme agréée pour la facture électronique obligatoire entre entreprises.")}</p>
    </section>
  );
}
