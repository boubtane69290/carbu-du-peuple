// GET /api/sans-autoroute?de=45.764,4.835&vers=44.933,4.892 : distance et durée du même trajet, sans autoroute.
import { erreur, position } from "@/lib/api";
import { calculerItineraire, ItineraireIntrouvable } from "@/lib/itineraire";
import { paysAutour } from "@/lib/pays";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const [de, vers] = [position(q.get("de")), position(q.get("vers"))];
  if (!de || !vers) return erreur("Indiquez un départ et une arrivée", 400);
  const france = [de, vers].every((p) => paysAutour(p.lat, p.lng, 0).includes("FR"));
  try {
    const r = await calculerItineraire(de, vers, { camion: q.get("pl") === "1", france, sansAutoroute: true });
    if (!r) return erreur("Le calcul de trajet hors de France n'est pas encore activé.", 501);
    return Response.json({ distanceKm: Math.round(r.distanceKm), dureeMin: Math.round(r.dureeMin) }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch (e) {
    if (e instanceof ItineraireIntrouvable) return erreur("Aucune route trouvée entre ces deux lieux.", 404);
    console.error("[sans-autoroute]", e);
    return erreur("Le calcul d'itinéraire ne répond pas. Réessayez dans une minute.", 503);
  }
}
