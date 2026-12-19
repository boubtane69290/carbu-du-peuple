// app/api/lieux/route.ts
// GET /api/lieux?type=carburant&lat=33.57&lng=-7.59&rayon=10     (stations sans prix, monde entier)
// GET /api/lieux?type=borne&lat=33.57&lng=-7.59
// GET /api/lieux?type=borne&lat=40.71&lng=-74.01&pays=US&puissance=50   (type=carburant&e85=1 : stations E85)
import { erreur, nombre } from "@/lib/api";
import { lieuxAutour } from "@/lib/monde";
import { prixAmericain } from "@/lib/tendance";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const lat = nombre(params, "lat") ?? NaN;
  const lng = nombre(params, "lng") ?? NaN;
  const rayon = nombre(params, "rayon") ?? 10;
  if (type !== "carburant" && type !== "borne") return erreur("Type attendu : carburant ou borne", 400);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return erreur("Coordonnées lat/lng invalides", 400);
  if (!(rayon >= 1 && rayon <= 50)) return erreur("Rayon attendu : 1 à 50 km", 400);
  const puissance = nombre(params, "puissance") ?? 0;
  if (!(puissance >= 0 && puissance <= 400)) return erreur("Puissance attendue : 0 à 400 kW", 400);
  const us = params.get("pays") === "US" ? { e85: params.get("e85") === "1", puissance } : undefined;
  try {
    const { etat, ...rep } = await lieuxAutour(type, { lat, lng }, rayon, us);
    const moyenne = type === "carburant" && etat ? await prixAmericain(etat, { lat, lng }) : null;
    return Response.json({ ...rep, ...(moyenne ? { moyenne } : {}) }, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (e) {
    console.error("[lieux]", e);
    return erreur("La carte mondiale ne répond pas. Réessayez dans une minute.", 503);
  }
}
