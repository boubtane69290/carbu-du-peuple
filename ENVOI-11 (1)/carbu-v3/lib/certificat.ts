// Certains sites officiels oublient d'envoyer leur certificat intermédiaire : les navigateurs le retrouvent seuls, pas Node.
// On fait comme eux : on lit l'adresse de l'intermédiaire dans le certificat du site, puis on refait une connexion entièrement vérifiée.
import https from "node:https";
import tls from "node:tls";

const connus = new Map<string, { jusqua: number; pem: Promise<string> }>();

async function intermediaire(hote: string, port: number, ms: number): Promise<string> {
  // Connexion de lecture seule : aucune donnée n'est demandée ni crue ici.
  const adresse = await new Promise<string>((ok, non) => {
    const s = tls.connect({ host: hote, port, servername: hote, rejectUnauthorized: false, timeout: ms }, () => {
      const uri = s.getPeerCertificate().infoAccess?.["CA Issuers - URI"]?.[0];
      s.destroy();
      if (uri && /^https?:\/\//.test(uri)) ok(uri);
      else non(new Error(`Certificat intermédiaire introuvable : ${hote}`));
    });
    s.on("error", non);
    s.on("timeout", () => s.destroy(new Error(`Délai dépassé : ${hote}`)));
  });
  const rep = await fetch(adresse, { cache: "no-store", signal: AbortSignal.timeout(ms) });
  if (!rep.ok) throw new Error(`HTTP ${rep.status} ${new URL(adresse).host}`);
  const brut = Buffer.from(await rep.arrayBuffer());
  if (brut.length > 20_000) throw new Error("Certificat intermédiaire trop gros");
  if (brut.toString("latin1").includes("-----BEGIN CERTIFICATE-----")) return brut.toString("latin1");
  return `-----BEGIN CERTIFICATE-----\n${brut.toString("base64").replace(/(.{64})/g, "$1\n")}\n-----END CERTIFICATE-----\n`;
}

/** Texte d'une page dont le site n'envoie pas toute sa chaîne de certificats. La connexion reste vérifiée jusqu'à une autorité reconnue. */
export async function lireChaineIncomplete(url: string, ms: number, racines: readonly string[] = tls.rootCertificates): Promise<string> {
  const u = new URL(url);
  const port = Number(u.port) || 443;
  let c = connus.get(u.host);
  if (!c || Date.now() > c.jusqua) {
    c = { jusqua: Date.now() + 24 * 3600_000, pem: intermediaire(u.hostname, port, ms) };
    connus.set(u.host, c);
    c.pem.catch(() => connus.delete(u.host));
  }
  const pem = await c.pem;
  return new Promise((ok, non) => {
    const r = https.get(u, { ca: [...racines, pem], signal: AbortSignal.timeout(ms), headers: { Accept: "*/*", "User-Agent": "FULLX/11" } }, (rep) => {
      const morceaux: Buffer[] = [];
      rep.on("data", (m: Buffer) => morceaux.push(m));
      rep.on("error", non);
      rep.on("end", () => (rep.statusCode === 200 ? ok(Buffer.concat(morceaux).toString("utf8")) : non(new Error(`HTTP ${rep.statusCode} ${u.host}`))));
    });
    r.on("error", (e) => (connus.delete(u.host), non(e)));
  });
}
