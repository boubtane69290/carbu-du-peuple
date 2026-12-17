// app/api/villes/route.ts
// GET /api/villes?pays=ES&q=figueres&langue=fr    (la France utilise geo.api.gouv.fr)
import { erreur } from "@/lib/api";
import { chercherVilles } from "@/lib/etranger";
import { cleTomTom, villesMonde } from "@/lib/monde";
import { PAYS_MONDE } from "@/lib/pays";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const pays = params.get("pays") ?? "";
  const q = (params.get("q") ?? "").trim().slice(0, 80);
  const langue = /^[a-z]{2}$/.test(params.get("langue") ?? "") ? params.get("langue")! : "fr";
  if (!PAYS_MONDE.includes(pays)) return erreur("Pays inconnu", 400);
  const rendre = (villes: unknown[]) => Response.json({ villes }, { headers: { "Cache-Control": "public, max-age=3600" } });
  const locales = async () => (pays === "ES" || pays === "IT" || pays === "AT" || pays === "DE" ? chercherVilles(pays, q) : []);
  if (q.length < 2) return rendre([]);
  try {
    // Espagne et Italie : la liste officielle des stations donne déjà les villes.
    if (!cleTomTom() && (pays === "ES" || pays === "IT")) {
      const v = await locales().catch(() => []);
      if (v.length) return rendre(v);
    }
    const v = await villesMonde(pays, q, langue);
    return rendre(v.length ? v : await locales());
  } catch (e) {
    console.error("[villes]", e);
    const v = await locales().catch(() => []);
    if (v.length) return rendre(v);
    return erreur("La recherche de ville ne répond pas. Réessayez dans une minute.", 503);
  }
}
