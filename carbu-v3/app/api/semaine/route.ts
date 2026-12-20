// GET /api/semaine?dep=35&carburant=Gazole : prix de chaque jour depuis un mois, et stations nettement moins chères un jour précis de la semaine.
// Le paramètre `jour` ne sert qu'à ne pas resservir demain la réponse d'aujourd'hui.
import { erreur, INDISPONIBLE, lireCarburant } from "@/lib/api";
import { semaine } from "@/lib/semaine";

export const maxDuration = 60;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const dep = params.get("dep") ?? "";
  const carburant = lireCarburant(params);
  if (!/^(\d{2}|2A|2B|97\d)$/.test(dep) || !carburant) return erreur("Département ou carburant invalide", 400);
  try {
    const { complet, ...mois } = await semaine(dep, carburant);
    return Response.json(mois, { headers: { "Cache-Control": complet ? "public, max-age=3600, s-maxage=43200" : "public, max-age=600, s-maxage=600" } });
  } catch (e) {
    console.error("[semaine]", e);
    return erreur(INDISPONIBLE, 503);
  }
}
