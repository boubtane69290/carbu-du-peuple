// GET /api/semaine?dep=35&carburant=Gazole : stations nettement moins chères un jour précis de la semaine.
import { erreur, INDISPONIBLE, lireCarburant } from "@/lib/api";
import { semaine } from "@/lib/semaine";

export const maxDuration = 60;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const dep = params.get("dep") ?? "";
  const carburant = lireCarburant(params);
  if (!/^(\d{2}|2A|2B|97\d)$/.test(dep) || !carburant) return erreur("Département ou carburant invalide", 400);
  try {
    return Response.json({ stations: await semaine(dep, carburant) }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=43200" } });
  } catch (e) {
    console.error("[semaine]", e);
    return erreur(INDISPONIBLE, 503);
  }
}
