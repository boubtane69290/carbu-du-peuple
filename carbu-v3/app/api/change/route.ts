// GET /api/change : taux de la Banque centrale européenne, pour 1 euro.
import { erreur } from "@/lib/api";
import { lireTaux } from "@/lib/change";

export async function GET() {
  try {
    return Response.json(await lireTaux(), { headers: { "Cache-Control": "public, max-age=3600, s-maxage=21600" } });
  } catch (e) {
    console.error("[change]", e);
    return erreur("Les taux de change ne répondent pas. Réessayez plus tard.", 503);
  }
}
