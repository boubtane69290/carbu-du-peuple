// Lien entre le site et l'application Android (Play Store) : l'application s'ouvre en plein écran, sans barre d'adresse.
// L'empreinte vient du paquet Android ; elle n'a rien de secret.
import config from "@/data/config.json";

export const dynamic = "force-static";

export function GET() {
  const a = (config as { android?: { paquet: string; empreintes: string[] } }).android;
  const liens = a && a.empreintes.length ? [{ relation: ["delegate_permission/common.handle_all_urls"], target: { namespace: "android_app", package_name: a.paquet, sha256_cert_fingerprints: a.empreintes } }] : [];
  return Response.json(liens);
}
