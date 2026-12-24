// GET /api/prevenir : clé publique des notifications, ou null si elles ne sont pas possibles.
// POST /api/prevenir { structure } : prévient les destinataires des messages que la personne vient d'envoyer.
// La base vérifie qui envoie et à qui ; ici, on ne fait que transmettre. Le texte du message ne sort pas de l'application.
import config from "@/data/config.json";
import { erreur } from "@/lib/api";
import { type Appareil, clePublique, PHRASES, pousser } from "@/lib/pousser";

const URL_BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL || config.supabaseUrl || "").trim().replace(/\/+$/, "");
const CLE = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || config.supabaseCle || "").trim();

export const GET = () => Response.json({ cle: clePublique() }, { headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const jeton = /^Bearer ([\w.-]{10,4000})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const corps = (await request.json().catch(() => null)) as { structure?: unknown } | null;
  if (!jeton || typeof corps?.structure !== "string" || !/^[0-9a-f-]{36}$/i.test(corps.structure) || !URL_BASE) return erreur("Demande incomplète", 400);
  try {
    const rep = await fetch(`${URL_BASE}/rest/v1/rpc/pro_a_prevenir`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { apikey: CLE, "Content-Type": "application/json", Authorization: `Bearer ${jeton}` },
      body: JSON.stringify({ p_structure: corps.structure }),
    });
    if (!rep.ok) return erreur("Refusé", rep.status === 401 ? 401 : 403);
    const liste = ((await rep.json()) as (Appareil & { langue: string; type: string; de: string })[]).slice(0, 100);
    const etats = await Promise.allSettled(
      liste.map((a) => {
        const sorte = (["probleme", "mention", "urgent", "fil"] as const).find((x) => x === a.type) ?? "message";
        const phrase = (PHRASES[a.langue] ?? PHRASES.en)[sorte];
        return pousser(a, { titre: config.nom, texte: phrase.replace("{a}", a.de), url: "/pro" });
      }),
    );
    return Response.json({ prevenus: etats.filter((e) => e.status === "fulfilled" && e.value >= 200 && e.value < 300).length }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[prevenir]", e);
    return erreur("Les notifications ne répondent pas.", 503);
  }
}
