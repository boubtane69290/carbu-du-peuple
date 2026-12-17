// GET /api/frontiere?lat=42.7&lng=2.89&pays=FR&carburant=Gazole : prix des pays voisins à moins de 40 km.
import { erreur, lireCarburant, nombre } from "@/lib/api";
import { voisins } from "@/lib/frontiere";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const carburant = lireCarburant(params);
  const lat = nombre(params, "lat");
  const lng = nombre(params, "lng");
  const pays = params.get("pays") ?? "FR";
  if (!carburant || !(Math.abs(lat ?? NaN) <= 90 && Math.abs(lng ?? NaN) <= 180) || !/^[A-Z]{2}$/.test(pays)) return erreur("Demande invalide", 400);
  return Response.json({ voisins: await voisins({ lat: lat!, lng: lng! }, pays, carburant) }, { headers: { "Cache-Control": "private, max-age=600" } });
}
