// app/api/tendance/route.ts
// GET /api/tendance?pays=FR : prix moyen, évolution sur une semaine, indice pour la suite
import { erreur } from "@/lib/api";
import { PAYS_MONDE } from "@/lib/pays";
import { lireTendance } from "@/lib/tendance";

export async function GET(request: Request) {
  const pays = new URL(request.url).searchParams.get("pays") ?? "";
  if (!PAYS_MONDE.includes(pays)) return erreur("Pays inconnu", 400);
  // Aucune donnée personnelle : la réponse est partagée entre tous les visiteurs.
  return Response.json(await lireTendance(pays), { headers: { "Cache-Control": "public, max-age=600, s-maxage=1800" } });
}
