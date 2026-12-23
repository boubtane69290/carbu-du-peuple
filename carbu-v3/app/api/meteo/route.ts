// app/api/meteo/route.ts
// GET /api/meteo?lat=45.76&lng=4.83 : le temps des 3 prochains jours, pour un chantier.
// Notre serveur demande à Open-Meteo (gratuit, sans clé) avec un point arrondi à 1 km : le téléphone ne lui parle pas.
import { erreur, nombre } from "@/lib/api";

// Le navigateur et Vercel gardent la réponse 30 minutes (Cache-Control plus bas).

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const lat = nombre(q, "lat"), lng = nombre(q, "lng");
  if (lat === undefined || lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return erreur("Position non valable.", 400);
  const p = new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lng.toFixed(2), forecast_days: "3", timezone: "auto",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max",
  });
  try {
    const rep = await fetch(`https://api.open-meteo.com/v1/forecast?${p}`, { signal: AbortSignal.timeout(8000) });
    if (!rep.ok) throw new Error(String(rep.status));
    const d = await rep.json();
    const j = d.daily ?? {};
    const jours = (j.time ?? []).map((jour: string, i: number) => ({
      jour, code: j.weather_code?.[i] ?? null, max: j.temperature_2m_max?.[i] ?? null, min: j.temperature_2m_min?.[i] ?? null,
      pluie: j.precipitation_probability_max?.[i] ?? null, vent: j.wind_speed_10m_max?.[i] ?? null,
    }));
    return Response.json({ jours }, { headers: { "Cache-Control": "public, max-age=1800" } });
  } catch {
    return erreur("La météo ne répond pas pour le moment.", 503);
  }
}
