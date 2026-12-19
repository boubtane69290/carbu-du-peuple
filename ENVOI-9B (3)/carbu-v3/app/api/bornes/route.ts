// app/api/bornes/route.ts
// GET /api/bornes?lat=45.76&lng=4.83&rayon=5&puissance=50
// GET /api/bornes?cp=69001
// GET /api/bornes?de=45.764,4.835&vers=44.933,4.892&ecart=2      (le long d'un trajet)
import { erreur, nombre, position } from "@/lib/api";
import { ajouterDirect, lireZone, mesurerDepuis, parGroupes, regrouper, type Zone, zoneAutour } from "@/lib/bornes";
import { calculerItineraire, ItineraireIntrouvable, mesureur } from "@/lib/itineraire";
import { lieuxLeLong } from "@/lib/monde";
import { paysAutour } from "@/lib/pays";
import { localiserCp, type Position } from "@/lib/stations";
import type { Borne, Centre, ReponseBornes } from "@/lib/types";

const LIMITE = 60;
const PAGES_MAX = 8; // 1 600 points de charge
const ENTETES = { "Cache-Control": "private, max-age=120" };
const INDISPONIBLE = "La base nationale des bornes ne répond pas. Réessayez dans une minute.";

const publier = (liste: (Borne & { points: string[] })[]): Borne[] => liste.map(({ points: _, ...b }) => b);

async function surTrajet(de: Position, vers: Position, ecart: number, puissance: number, france: boolean, gratuit: boolean): Promise<ReponseBornes | null> {
  const route = await calculerItineraire(de, vers, { france });
  if (!route) return null;
  if (!france) {
    const lieux = await lieuxLeLong("borne", route, ecart);
    return {
      centre: null, rayonKm: ecart, puissance, total: 0, bornes: [], lieux,
      trajet: { distanceKm: Math.round(route.distanceKm), dureeMin: Math.round(route.dureeMin) },
    };
  }
  // Des petites zones le long de la route, plutôt qu'un immense rectangle.
  const pas = Math.max(25, route.distanceKm / 30);
  const zones: Zone[] = [];
  let debut = 0;
  for (let i = 1; i < route.points.length; i++) {
    if (route.cumul[i] - route.cumul[debut] < pas && i < route.points.length - 1) continue;
    const tronc = route.points.slice(debut, i + 1);
    const coins = [tronc[0], tronc[tronc.length - 1]];
    const marge = zoneAutour(coins[0], ecart);
    zones.push({
      s: Math.min(...tronc.map((p) => p.lat)) - (coins[0].lat - marge.s),
      n: Math.max(...tronc.map((p) => p.lat)) + (marge.n - coins[0].lat),
      o: Math.min(...tronc.map((p) => p.lng)) - (coins[0].lng - marge.o),
      e: Math.max(...tronc.map((p) => p.lng)) + (marge.e - coins[0].lng),
    });
    debut = i;
  }
  const lues = await parGroupes(zones, 4, (z) => lireZone(z, puissance, 3));
  const mesurer = mesureur(route, ecart);
  const trouvees = regrouper(lues.flatMap((l) => l.lignes)).flatMap((s) => {
    const m = gratuit && !s.gratuit ? null : mesurer(s);
    return m ? [{ ...s, distanceKm: Math.round(m.ecartKm * 100) / 100, kmTrajet: Math.round(m.km) }] : [];
  });
  // Les plus puissantes d'abord pour la sélection, puis l'ordre de la route à l'affichage.
  const retenues = trouvees
    .sort((a, b) => b.puissance - a.puissance || a.distanceKm - b.distanceKm)
    .slice(0, LIMITE)
    .sort((a, b) => a.kmTrajet - b.kmTrajet);
  await ajouterDirect(retenues);
  return {
    centre: null,
    rayonKm: ecart,
    puissance,
    total: trouvees.length,
    bornes: publier(retenues),
    trajet: { distanceKm: Math.round(route.distanceKm), dureeMin: Math.round(route.dureeMin) },
  };
}

async function autour(centre: Centre, rayon: number, puissance: number, gratuit: boolean): Promise<ReponseBornes> {
  let r = rayon;
  let lu = await lireZone(zoneAutour(centre, r), puissance, PAGES_MAX);
  // Trop de bornes : on resserre la zone pour être sûr de montrer les plus proches.
  for (let essai = 0; !lu.complet && essai < 4; essai++) {
    r = Math.max(0.3, r * Math.min(0.7, Math.sqrt((PAGES_MAX * 200) / lu.total) * 0.9));
    lu = await lireZone(zoneAutour(centre, r), puissance, PAGES_MAX);
  }
  const mesurer = mesurerDepuis(centre);
  const trouvees = regrouper(lu.lignes)
    .map((s) => ({ ...s, distanceKm: mesurer(s) }))
    .filter((s) => s.distanceKm <= r && (!gratuit || s.gratuit))
    .sort((a, b) => a.distanceKm - b.distanceKm);
  const retenues = trouvees.slice(0, LIMITE);
  await ajouterDirect(retenues);
  return { centre, rayonKm: Math.round(r * 10) / 10, puissance, total: trouvees.length, bornes: publier(retenues) };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const puissance = nombre(params, "puissance") ?? 0;
  const gratuit = params.get("gratuit") === "1";
  if (!(puissance >= 0 && puissance <= 400)) return erreur("Puissance attendue : 0 à 400 kW", 400);

  try {
    if (params.has("de") || params.has("vers")) {
      const de = position(params.get("de"));
      const vers = position(params.get("vers"));
      if (!de || !vers) return erreur("Indiquez un départ et une arrivée", 400);
      const ecart = nombre(params, "ecart") ?? 2;
      if (!(ecart >= 0.5 && ecart <= 10)) return erreur("Écart attendu : 0,5 à 10 km", 400);
      const france = params.get("france") !== "0" && [de, vers].every((p) => paysAutour(p.lat, p.lng, 0).includes("FR"));
      const trouve = await surTrajet(de, vers, ecart, Math.max(puissance, 50), france, gratuit);
      if (!trouve) return erreur("Le calcul de trajet hors de France n'est pas encore activé.", 501);
      return Response.json(trouve, { headers: ENTETES });
    }

    const rayon = nombre(params, "rayon") ?? 5;
    if (!(rayon >= 0.5 && rayon <= 50)) return erreur("Rayon attendu : 0,5 à 50 km", 400);
    const cp = params.get("cp")?.trim();
    const lat = nombre(params, "lat");
    const lng = nombre(params, "lng");
    let centre: Centre | null;
    if (lat !== undefined && lng !== undefined) {
      if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return erreur("Coordonnées lat/lng invalides", 400);
      centre = { lat, lng, nom: null };
    } else if (cp && /^\d{5}$/.test(cp)) {
      centre = await localiserCp(cp, []);
      if (!centre) return erreur("Code postal introuvable", 404);
    } else return erreur("Indiquez lat et lng, ou un code postal (cp)", 400);
    return Response.json(await autour(centre, rayon, puissance, gratuit), { headers: ENTETES });
  } catch (e) {
    if (e instanceof ItineraireIntrouvable) {
      return erreur("Aucune route trouvée entre ces deux lieux.", 404);
    }
    console.error("[bornes]", e);
    return erreur(INDISPONIBLE, 503);
  }
}
