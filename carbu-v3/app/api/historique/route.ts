// GET /api/historique?id=45000001&carburant=Gazole : prix d'une station française sur 30 jours.
import { erreur, INDISPONIBLE, lireCarburant } from "@/lib/api";
import { historique } from "@/lib/historique";

export const maxDuration = 60;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id") ?? "";
  const carburant = lireCarburant(params);
  if (!/^\w{1,20}$/.test(id) || !carburant) return erreur("Station ou carburant invalide", 400);
  try {
    return Response.json({ points: await historique(id, carburant) }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=21600" } });
  } catch (e) {
    console.error("[historique]", e);
    return erreur(INDISPONIBLE, 503);
  }
}
