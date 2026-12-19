// Calculs simples pour les particuliers. Rien n'est envoyé : tout se fait sur le téléphone.

/** CO₂ à l'échappement, en kg par litre brûlé. L'E85 et l'électrique ne sont pas comptés. */
const CO2: Record<string, number> = { Gazole: 2.64, SP95: 2.31, E10: 2.24, SP98: 2.31, GPLc: 1.66 };
export const co2 = (litres: number, carburant: string) => (CO2[carburant] ? litres * CO2[carburant] : null);

/** À 110 km/h au lieu de 130, une voiture consomme environ 20 % de moins. */
export function vitesse(km: number, conso: number, prix: number) {
  const a130 = (km * conso) / 100;
  return { gain: a130 * 0.2 * prix, minutes: Math.round((km / 110 - km / 130) * 60) };
}

/** Recharge : 10 % de pertes, et une fin de charge plus lente au-delà de 80 % sur une borne rapide. */
export function minutesCharge(batterie: number, de: number, a: number, kw: number) {
  const bout = (x: number, y: number, lent: number) => (Math.max(0, y - x) / 100) * batterie * 1.1 / (kw * lent);
  const rapide = kw >= 50;
  return Math.round(60 * (bout(de, Math.min(a, 80), 1) + bout(Math.max(de, 80), a, rapide ? 0.4 : 1)));
}

/** Coût du carburant sur un an. Une essence consomme environ 15 % de plus qu'un diesel, et l'E85 25 % de plus que l'essence. */
export const coutsAnnuels = (km: number, consoDiesel: number, p: { diesel: number; essence: number; e85: number }) =>
  ([["Diesel", consoDiesel * p.diesel], ["Essence", consoDiesel * 1.15 * p.essence], ["E85", consoDiesel * 1.15 * 1.25 * p.e85]] as [string, number][])
    .filter(([, x]) => x > 0)
    .map(([nom, x]): [string, number] => [nom, (x * km) / 100])
    .sort((a, b) => a[1] - b[1]);

/** Kilométrage prévu à la fin de la période, au rythme actuel ; null avant 30 jours. */
export function projeter(debut: string, jours: number, kmDebut: number, km: number, maintenant = Date.now()) {
  const ecoules = (maintenant - Date.parse(debut)) / 86_400_000;
  return ecoules < 30 ? null : Math.round(((km - kmDebut) / Math.min(ecoules, jours)) * jours);
}

/** Événement de calendrier avec une alarme à l'heure dite : il sonne même si l'application est fermée. */
export function alarme(titre: string, quand: Date): string {
  const z = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");
  const texte = titre.replace(/[\\;,]/g, "\\$&");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FULLX//FR", "BEGIN:VEVENT", `UID:${quand.getTime()}@fullx`, `DTSTAMP:${z(new Date())}`, `DTSTART:${z(quand)}`, `DTEND:${z(new Date(quand.getTime() + 600_000))}`, `SUMMARY:${texte}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${texte}`, "TRIGGER:PT0S", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

export function telechargerTexte(nom: string, texte: string, type: string) {
  const url = URL.createObjectURL(new Blob([texte], { type: `${type};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Statut selon le nombre de signalements envoyés depuis ce téléphone. */
export const statut = (n: number) => (n >= 100 ? "Expert" : n >= 30 ? "Guide" : n >= 5 ? "Éclaireur" : n >= 1 ? "Débutant" : null);
