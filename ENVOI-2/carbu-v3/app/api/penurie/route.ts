// GET /api/penurie?carburant=Gazole : part des stations en rupture, en France et par département.
import { erreur, INDISPONIBLE, lireCarburant } from "@/lib/api";
import { penuries } from "@/lib/recherche";
import { getFlux } from "@/lib/stations";

export async function GET(request: Request) {
  const carburant = lireCarburant(new URL(request.url).searchParams);
  if (!carburant) return erreur("Carburant inconnu", 400);
  try {
    const deps = penuries((await getFlux()).stations, carburant);
    const total = deps.reduce((s, d) => s + d.total, 0);
    const enRupture = deps.reduce((s, d) => s + d.enRupture, 0);
    if (total === 0) return erreur(INDISPONIBLE, 503);
    return Response.json(
      {
        part: Math.round((enRupture / total) * 1000) / 10,
        enRupture,
        total,
        // Un département avec très peu de stations n'est pas comparable.
        departements: deps.filter((d) => d.total >= 5 && d.enRupture > 0).sort((a, b) => b.part - a.part).slice(0, 10),
      },
      { headers: { "Cache-Control": "public, max-age=600, s-maxage=600" } },
    );
  } catch {
    return erreur(INDISPONIBLE, 503);
  }
}
