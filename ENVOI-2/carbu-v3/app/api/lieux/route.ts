// app/api/lieux/route.ts
// GET /api/lieux?type=carburant&lat=33.57&lng=-7.59&rayon=10     (stations sans prix, monde entier)
// GET /api/lieux?type=borne&lat=33.57&lng=-7.59
import { erreur, nombre } from "@/lib/api";
import { lieuxAutour } from "@/lib/monde";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const lat = nombre(params, "lat") ?? NaN;
  const lng = nombre(params, "lng") ?? NaN;
  const rayon = nombre(params, "rayon") ?? 10;
  if (type !== "carburant" && type !== "borne") return erreur("Type attendu : carburant ou borne", 400);
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return erreur("Coordonnées lat/lng invalides", 400);
  if (!(rayon >= 1 && rayon <= 50)) return erreur("Rayon attendu : 1 à 50 km", 400);
  try {
    return Response.json(await lieuxAutour(type, { lat, lng }, rayon), { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (e) {
    console.error("[lieux]", e);
    return erreur("La carte mondiale ne répond pas. Réessayez dans une minute.", 503);
  }
}
