// Paquet 34 : les missions et rendez-vous dans l'agenda du téléphone (fichier .ics, lu par Google Agenda, Apple, Outlook…).
// Le fichier est fait sur le téléphone ; rien n'est envoyé à un service d'agenda.
import type { Mission } from "@/lib/pro";

const echapper = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const z = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");
const jourSeul = (j: string) => j.replace(/-/g, "");
const lendemain = (j: string) => { const d = new Date(`${j}T12:00`); d.setDate(d.getDate() + 1); return d.toLocaleDateString("sv-SE").replace(/-/g, ""); };

/** L'heure « 14:30 » ou « 9h » de la mission, ou null si elle n'en a pas. */
export function heureDe(h: string): [number, number] | null {
  const m = /^\s*(\d{1,2})\s*[h:.]\s*(\d{2})?/i.exec(h);
  if (!m || Number(m[1]) > 23) return null;
  return [Number(m[1]), Number(m[2] ?? 0)];
}

export function versAgenda(missions: Mission[], entreprise: string, dureeMin = 60): string {
  const l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FULLX//FR", "CALSCALE:GREGORIAN"];
  for (const m of missions) {
    const h = heureDe(m.heure);
    l.push("BEGIN:VEVENT", `UID:${m.id}@fullx`, `DTSTAMP:${z(new Date())}`);
    if (h) {
      const debut = new Date(`${m.jour}T${String(h[0]).padStart(2, "0")}:${String(h[1]).padStart(2, "0")}:00`);
      l.push(`DTSTART:${z(debut)}`, `DTEND:${z(new Date(debut.getTime() + dureeMin * 60_000))}`);
    } else l.push(`DTSTART;VALUE=DATE:${jourSeul(m.jour)}`, `DTEND;VALUE=DATE:${lendemain(m.jour)}`);
    l.push(`SUMMARY:${echapper(m.titre)}`);
    if (m.adresse) l.push(`LOCATION:${echapper(m.adresse)}`);
    l.push(`DESCRIPTION:${echapper([m.detail, entreprise].filter(Boolean).join("\n"))}`);
    if (h) l.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${echapper(m.titre)}`, "TRIGGER:-PT30M", "END:VALARM");
    l.push("END:VEVENT");
  }
  l.push("END:VCALENDAR", "");
  return l.join("\r\n");
}

export function telechargerAgenda(nom: string, texte: string) {
  const url = URL.createObjectURL(new Blob([texte], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = nom; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
