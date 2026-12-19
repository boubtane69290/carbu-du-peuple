// Bornes et stations E85 des États-Unis et du Canada. Serveur uniquement.
// Alternative Fuels Data Center, ministère américain de l'Énergie, par l'API du NLR (ex-NREL). Clé gratuite dans NREL_CLE.
import type { Position } from "@/lib/stations";
import type { Lieu } from "@/lib/types";

const API = "https://developer.nlr.gov/api/alt-fuel-stations/v1/nearest.json";
const KM_PAR_MILE = 1.609344;
const PRISES: Record<string, string> = {
  J1772COMBO: "Combo CCS", J1772: "Type 1", CHADEMO: "CHAdeMO", TESLA: "Tesla",
  NEMA515: "Prise classique", NEMA520: "Prise classique", NEMA1450: "Prise classique",
};

export const cleNrel = () => process.env.NREL_CLE?.trim() || "";

const propre = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

export function parserNrel(type: Lieu["type"], corps: any): Lieu[] {
  if (!Array.isArray(corps?.fuel_stations)) throw new Error("NREL : réponse inattendue");
  return corps.fuel_stations.flatMap((s: any): Lieu[] => {
    const lat = Number(s.latitude);
    const lng = Number(s.longitude);
    // Réservé aux clients d'un hôtel ou d'un commerce : on ne l'envoie pas là-bas pour rien.
    if (!lat || !lng || s.id == null || s.restricted_access === true) return [];
    const connecteurs = (s.ev_charging_units ?? []).flatMap((u: any) => Object.values(u?.connectors ?? {})) as { power_kw?: number | null }[];
    const kw = Math.max(0, ...connecteurs.map((c) => Number(c?.power_kw) || 0));
    const prises = [...new Set(((s.ev_connector_types ?? []) as string[]).map((c) => PRISES[c]).filter(Boolean))];
    return [{
      id: `us${s.id}`,
      type,
      nom: propre(s.station_name) || null,
      adresse: propre(s.street_address),
      ville: propre([s.city, s.state].filter(Boolean).join(" ")),
      lat,
      lng,
      distanceKm: 0,
      ...(/^24 hours daily/i.test(propre(s.access_days_time)) ? { ouvert24h: true } : {}),
      ...(kw > 0 && kw <= 2000 ? { puissance: Math.round(kw) } : {}),
      ...(prises.length ? { prises } : {}),
      ...(type === "borne" && propre(s.ev_pricing) ? { tarif: propre(s.ev_pricing).slice(0, 160) } : {}),
    }];
  });
}

/** Lieux ouverts au public autour d'un point, du plus proche au plus éloigné. */
export async function lireNrel(type: Lieu["type"], c: Position, km: number, puissance: number): Promise<Lieu[]> {
  const q = new URLSearchParams({
    latitude: String(c.lat), longitude: String(c.lng), radius: ((km + 1) / KM_PAR_MILE).toFixed(1), limit: "100",
    fuel_type: type === "borne" ? "ELEC" : "E85", status: "E", access: "public", country: "all",
    ...(type === "borne" && puissance > 0 ? { ev_power_kw_min: String(puissance) } : {}),
  });
  // La clé passe dans un en-tête : elle n'apparaît dans aucun journal d'adresses.
  const rep = await fetch(`${API}?${q}`, { cache: "no-store", signal: AbortSignal.timeout(10_000), headers: { "X-Api-Key": cleNrel() } });
  if (!rep.ok) throw new Error(`NREL : HTTP ${rep.status}`);
  return parserNrel(type, await rep.json());
}
