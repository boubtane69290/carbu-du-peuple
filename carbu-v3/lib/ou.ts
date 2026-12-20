"use client";
// Pays proposé à la première ouverture, deviné avec le fuseau horaire puis la langue du téléphone.
// Aucune position n'est demandée.
import { useEffect } from "react";
import { PAYS_MONDE } from "@/lib/pays";
import { jamaisChoisi, useStocke } from "@/lib/stockage";
import { reglerUnites } from "@/lib/unites";

const FUSEAUX: Record<string, string> = {
  "Europe/Paris": "FR", "Europe/Madrid": "ES", "Atlantic/Canary": "ES", "Europe/Rome": "IT", "Europe/Vienna": "AT", "Europe/Berlin": "DE",
  "Europe/Brussels": "BE", "Europe/Luxembourg": "LU", "Europe/Zurich": "CH", "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Lisbon": "PT",
  "Europe/Amsterdam": "NL", "Africa/Casablanca": "MA", "Africa/Algiers": "DZ", "Africa/Tunis": "TN", "Africa/Cairo": "EG", "Africa/Dakar": "SN",
  "Africa/Abidjan": "CI", "Africa/Douala": "CM", "Africa/Porto-Novo": "BJ", "Africa/Lome": "TG", "Asia/Riyadh": "SA", "Asia/Dubai": "AE", "Asia/Qatar": "QA", "Asia/Kuwait": "KW", "Asia/Amman": "JO",
  "Asia/Beirut": "LB", "America/Toronto": "CA", "America/Montreal": "CA", "America/Mexico_City": "MX", "America/Bogota": "CO", "America/Lima": "PE",
  "America/Santiago": "CL", "America/Argentina/Buenos_Aires": "AR", "Australia/Sydney": "AU", "Australia/Perth": "AU", "Australia/Melbourne": "AU", "Australia/Brisbane": "AU",
  "Atlantic/Madeira": "PT", "Atlantic/Azores": "PT", "Europe/Zagreb": "HR", "Europe/Ljubljana": "SI", "Atlantic/Reykjavik": "IS", "Europe/Warsaw": "PL", "Europe/Prague": "CZ",
  "Europe/Budapest": "HU", "Europe/Bucharest": "RO", "Europe/Sofia": "BG", "Europe/Athens": "GR", "Europe/Copenhagen": "DK", "Europe/Stockholm": "SE", "Europe/Oslo": "NO",
  "Europe/Helsinki": "FI", "Europe/Istanbul": "TR", "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US", "America/Sao_Paulo": "BR",
  "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Tokyo": "JP", "Asia/Shanghai": "CN", "Pacific/Auckland": "NZ", "Africa/Johannesburg": "ZA",
};

export function deviner(): string {
  const fuseau = FUSEAUX[Intl.DateTimeFormat().resolvedOptions().timeZone];
  if (fuseau) return fuseau;
  for (const l of navigator.languages ?? [navigator.language]) {
    const region = /[-_]([A-Z]{2})\b/.exec(l)?.[1];
    if (region && PAYS_MONDE.includes(region)) return region;
  }
  return "FR";
}

/** Pays choisi, gardé d'une visite à l'autre. */
export function usePays(): [string, (p: string) => void] {
  const [brut, setPays] = useStocke<string>("pays", "");
  useEffect(() => {
    if (!brut && jamaisChoisi("pays")) setPays(deviner());
  }, [brut, setPays]);
  reglerUnites(brut || "FR"); // miles et gallons pour tout ce qui s'affiche ensuite
  return [brut || "FR", setPays];
}
