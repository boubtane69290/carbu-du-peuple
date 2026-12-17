// GET /api/rappels?marque=Peugeot&modele=208 : rappels constructeurs publiés par l'État.
import { erreur } from "@/lib/api";
import { estMarque } from "@/lib/marques";
import { chercherRappels } from "@/lib/rappels";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const marque = params.get("marque") ?? "";
  const modele = (params.get("modele") ?? "").slice(0, 40);
  if (!estMarque(marque)) return erreur("Marque inconnue", 400);
  try {
    return Response.json(await chercherRappels(marque, modele), { headers: { "Cache-Control": "public, max-age=3600, s-maxage=21600" } });
  } catch (e) {
    console.error("[rappels]", e);
    return erreur("Le service ne répond pas. Réessayez dans une minute.", 503);
  }
}
