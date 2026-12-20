"use client";
// Notifications de l'Espace Pro : le téléphone sonne quand un message arrive, même application fermée.
import { langueCourante } from "@/lib/langue";
import { base, jeton } from "@/lib/pro";

const CHOIX = "pf:pro-notifications";
export type EtatNotifications = "impossible" | "installer" | "bloquees" | "eteintes" | "allumees";

const octets = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const choisi = () => {
  try {
    return localStorage.getItem(CHOIX) === "oui";
  } catch {
    return false;
  }
};
const retenir = (oui: boolean) => {
  try {
    if (oui) localStorage.setItem(CHOIX, "oui");
    else localStorage.removeItem(CHOIX);
  } catch {
    // sans stockage, il faudra le redemander
  }
};

export function etatNotifications(): EtatNotifications {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    // Sur iPhone, Apple ne les permet qu'à une application posée sur l'écran d'accueil.
    return /iPhone|iPad/.test(navigator.userAgent) && !matchMedia("(display-mode: standalone)").matches ? "installer" : "impossible";
  }
  if (Notification.permission === "denied") return "bloquees";
  return Notification.permission === "granted" && choisi() ? "allumees" : "eteintes";
}

async function abonner() {
  const { cle } = (await (await fetch("/api/prevenir")).json()) as { cle: string | null };
  if (!cle) throw new Error("Les notifications ne sont pas encore prêtes sur ce site.");
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  let a = await reg.pushManager.getSubscription();
  // Une clé changée rend l'ancien abonnement inutile.
  const avant = a?.options.applicationServerKey;
  if (a && avant && btoa(String.fromCharCode(...new Uint8Array(avant))) !== btoa(String.fromCharCode(...octets(cle)))) {
    await a.unsubscribe();
    a = null;
  }
  a ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
  const { endpoint, keys } = a.toJSON();
  await base("appareil", { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth, p_langue: langueCourante() });
}

/** Demande l'accord de la personne, puis enregistre ce téléphone. */
export async function allumer(): Promise<EtatNotifications> {
  if ((await Notification.requestPermission()) !== "granted") return etatNotifications();
  await abonner();
  retenir(true);
  return "allumees";
}

/** À chaque ouverture : l'adresse donnée par le navigateur peut changer. */
export const rafraichir = () => {
  if (etatNotifications() === "allumees") abonner().catch(() => {});
};

export async function eteindre(): Promise<void> {
  retenir(false);
  const a = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
  if (!a) return;
  // À la déconnexion aussi : ce téléphone ne doit plus recevoir les messages de cette personne.
  await base("appareil_retirer", { p_endpoint: a.endpoint }).catch(() => {});
  await a.unsubscribe();
}

/** Après l'envoi d'un message. Un échec ne gêne pas : le message est déjà enregistré. */
export async function prevenir(structure: string) {
  try {
    await fetch("/api/prevenir", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await jeton()}` }, body: JSON.stringify({ structure }) });
  } catch {
    // le destinataire verra le message en ouvrant l'application
  }
}
