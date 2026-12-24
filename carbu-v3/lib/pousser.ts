// Notifications du navigateur (Web Push, RFC 8030, 8188, 8291 et 8292), sans bibliothèque ni service payant. Serveur uniquement.
import { createCipheriv, createECDH, createHmac, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";
import config from "@/data/config.json";

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");
const lire = (s: string) => Buffer.from(s, "base64url");

export interface Appareil {
  endpoint: string;
  p256dh: string;
  auth: string;
}

let cles: { prive: Buffer; publique: Buffer } | null | undefined;
/**
 * La paire de clés est toujours la même pour un même secret : rien à créer ni à copier à la main.
 * Le secret est NOTIFICATIONS_CLE, ou à défaut une clé que seul le serveur connaît déjà.
 */
export function paire(secret = process.env.NOTIFICATIONS_CLE || process.env.TOMTOM_CLE || process.env.NREL_CLE || "") {
  if (cles !== undefined) return cles;
  if (secret.trim().length < 16) return (cles = null);
  for (let i = 0; i < 10; i++) {
    try {
      const ecdh = createECDH("prime256v1");
      const prive = createHmac("sha256", secret.trim()).update(`fullx notifications ${i}`).digest();
      ecdh.setPrivateKey(prive); // refusé, avec une chance infime, si le nombre est hors de la courbe
      return (cles = { prive, publique: ecdh.getPublicKey() });
    } catch {
      // essai suivant
    }
  }
  return (cles = null);
}
export const clePublique = () => {
  const p = paire();
  return p ? b64(p.publique) : null;
};

/** Seuls les services de notification des navigateurs : notre serveur n'appelle aucune autre adresse. */
export function adressePermise(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && u.port === "" && /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(u.hostname);
  } catch {
    return false;
  }
}

const deriver = (cle: Buffer, sel: Buffer, info: Buffer | string, n: number) => Buffer.from(hkdfSync("sha256", cle, sel, info, n));

/** Chiffre pour un seul téléphone : le service de notification ne peut pas lire le message. */
export function chiffrer(texte: string, a: Pick<Appareil, "p256dh" | "auth">, test?: { prive: Buffer; sel: Buffer }): Buffer {
  const lui = lire(a.p256dh);
  const ecdh = createECDH("prime256v1");
  if (test) ecdh.setPrivateKey(test.prive);
  else ecdh.generateKeys();
  const moi = ecdh.getPublicKey();
  const sel = test?.sel ?? randomBytes(16);
  const ikm = deriver(ecdh.computeSecret(lui), lire(a.auth), Buffer.concat([Buffer.from("WebPush: info\0"), lui, moi]), 32);
  const c = createCipheriv("aes-128-gcm", deriver(ikm, sel, "Content-Encoding: aes128gcm\0", 16), deriver(ikm, sel, "Content-Encoding: nonce\0", 12));
  const corps = Buffer.concat([c.update(Buffer.from(texte, "utf8")), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(4096);
  return Buffer.concat([sel, taille, Buffer.from([moi.length]), moi, corps]);
}

/** Preuve que la notification vient bien de notre site. */
export function jetonVapid(endpoint: string, p: { prive: Buffer; publique: Buffer }, maintenant = Date.now()): string {
  const cle = createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: b64(p.prive), x: b64(p.publique.subarray(1, 33)), y: b64(p.publique.subarray(33)) } });
  const corps = [{ typ: "JWT", alg: "ES256" }, { aud: new URL(endpoint).origin, exp: Math.floor(maintenant / 1000) + 12 * 3600, sub: `mailto:${config.email}` }].map((x) => b64(Buffer.from(JSON.stringify(x)))).join(".");
  return `${corps}.${b64(sign("sha256", Buffer.from(corps), { key: cle, dsaEncoding: "ieee-p1363" }))}`;
}

export async function pousser(a: Appareil, message: { titre: string; texte: string; url: string }): Promise<number> {
  const p = paire();
  if (!p || !adressePermise(a.endpoint)) return 0;
  const rep = await fetch(a.endpoint, {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
    headers: { TTL: "86400", Urgency: "high", "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm", Authorization: `vapid t=${jetonVapid(a.endpoint, p)}, k=${b64(p.publique)}` },
    body: new Uint8Array(chiffrer(JSON.stringify(message), a)),
  });
  return rep.status;
}

/** Le téléphone affiche sa langue, même application fermée. */
export const PHRASES: Record<string, { message: string; probleme: string; mention: string; urgent: string; fil: string }> = {
  fr: { message: "Nouveau message de {a}", probleme: "Problème signalé par {a}", mention: "{a} vous a mentionné sur un chantier", urgent: "Message urgent de {a}", fil: "Nouveau message de chantier de {a}" },
  en: { message: "New message from {a}", probleme: "Problem reported by {a}", mention: "{a} mentioned you on a site", urgent: "Urgent message from {a}", fil: "New site message from {a}" },
  es: { message: "Nuevo mensaje de {a}", probleme: "Problema señalado por {a}", mention: "{a} le ha mencionado en una obra", urgent: "Mensaje urgente de {a}", fil: "Nuevo mensaje de obra de {a}" },
  de: { message: "Neue Nachricht von {a}", probleme: "Problem gemeldet von {a}", mention: "{a} hat Sie auf einer Baustelle erwähnt", urgent: "Dringende Nachricht von {a}", fil: "Neue Baustellen-Nachricht von {a}" },
  ar: { message: "رسالة جديدة من {a}", probleme: "مشكلة أبلغ عنها {a}", mention: "أشار إليك {a} في ورشة", urgent: "رسالة عاجلة من {a}", fil: "رسالة ورشة جديدة من {a}" },
  it: { message: "Nuovo messaggio da {a}", probleme: "Problema segnalato da {a}", mention: "{a} ti ha menzionato in un cantiere", urgent: "Messaggio urgente da {a}", fil: "Nuovo messaggio di cantiere da {a}" },
  pt: { message: "Nova mensagem de {a}", probleme: "Problema comunicado por {a}", mention: "{a} mencionou-o numa obra", urgent: "Mensagem urgente de {a}", fil: "Nova mensagem de obra de {a}" },
  nl: { message: "Nieuw bericht van {a}", probleme: "Probleem gemeld door {a}", mention: "{a} heeft u genoemd op een werf", urgent: "Dringend bericht van {a}", fil: "Nieuw werfbericht van {a}" },
  tr: { message: "Yeni mesaj: {a}", probleme: "Sorun bildiren: {a}", mention: "{a} bir şantiyede sizden bahsetti", urgent: "Acil mesaj: {a}", fil: "Yeni şantiye mesajı: {a}" },
  pl: { message: "Nowa wiadomość: {a}", probleme: "Zgłoszony problem: {a}", mention: "{a} wspomniał(a) o Tobie na budowie", urgent: "Pilna wiadomość: {a}", fil: "Nowa wiadomość z budowy: {a}" },
  ro: { message: "Mesaj nou de la {a}", probleme: "Problemă semnalată de {a}", mention: "{a} v-a menționat pe un șantier", urgent: "Mesaj urgent de la {a}", fil: "Mesaj nou de șantier de la {a}" },
  hr: { message: "Nova poruka: {a}", probleme: "Prijavljen problem: {a}", mention: "{a} vas je spomenuo/la na gradilištu", urgent: "Hitna poruka: {a}", fil: "Nova poruka s gradilišta: {a}" },
  sl: { message: "Novo sporočilo: {a}", probleme: "Prijavljena težava: {a}", mention: "{a} vas je omenil/a na gradbišču", urgent: "Nujno sporočilo: {a}", fil: "Novo sporočilo z gradbišča: {a}" },
  is: { message: "Ný skilaboð frá {a}", probleme: "Vandamál tilkynnt af {a}", mention: "{a} minntist á þig á verkstað", urgent: "Áríðandi skilaboð frá {a}", fil: "Ný skilaboð af verkstað frá {a}" },
};
