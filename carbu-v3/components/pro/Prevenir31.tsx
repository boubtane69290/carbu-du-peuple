"use client";
// Paquet 31 : prévenir le client en 1 geste, depuis la mission : j'arrive, je suis en retard, rendez-vous confirmé,
// intervention terminée. Le texte est prêt ; c'est vous qui l'envoyez par SMS ou WhatsApp. Aucune position n'est lue.
import { useState } from "react";
import { Choix } from "@/components/pro/ui";
import { ListeLibre } from "@/components/pro/Ventes";
import { lienSms, lienWhatsApp, telValable } from "@/lib/contact";
import { locale, t as T } from "@/lib/langue";
import type { Mission, Tableau } from "@/lib/pro";

type Sorte = "route" | "retard" | "confirme" | "fini";
const DELAIS: [string, string][] = [["15", "15 minutes"], ["30", "30 minutes"], ["45", "45 minutes"], ["60", "1 heure"], ["90", "1 h 30"]];

export function texteClient(t: Tableau, m: Mission, sorte: Sorte, minutes: number, maintenant = Date.now()) {
  const qui = t.moi.nom.split(" ")[0], ent = t.facturation?.raison || t.structure.nom;
  const vers = new Date(maintenant + minutes * 60_000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  const jour = new Date(`${m.jour}T12:00`).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
  if (sorte === "route") return T("Bonjour, ici {a} de {b}. Je suis en route, j'arrive vers {c}.", { a: qui, b: ent, c: vers });
  if (sorte === "retard") return T("Bonjour, ici {a} de {b}. Je suis désolé, j'ai du retard : j'arrive vers {c}.", { a: qui, b: ent, c: vers });
  if (sorte === "confirme") return m.heure ? T("Bonjour, {a} confirme votre rendez-vous le {b} à {c}.", { a: ent, b: jour, c: m.heure }) : T("Bonjour, {a} confirme votre rendez-vous le {b}.", { a: ent, b: jour });
  return T("Bonjour, l'intervention est terminée. Merci pour votre accueil. {a}", { a: ent });
}

export function PrevenirClient({ t, m }: { t: Tableau; m: Mission }) {
  const c = (t.clients ?? []).find((x) => x.id === m.client);
  const [sorte, setSorte] = useState<Sorte>(m.fait ? "fini" : m.jour > new Date().toLocaleDateString("sv-SE") ? "confirme" : "route");
  const [dans, setDans] = useState("30");
  if (!c || !telValable(c.telephone)) return null;
  const texte = texteClient(t, m, sorte, Number(dans) || 0);
  return (
    <div className="space-y-2 rounded-lg bg-brume p-3">
      <Choix nom={T("Prévenir le client")} valeur={sorte} changer={(v) => setSorte(v as Sorte)}
        options={[["route", T("J'arrive")], ["retard", T("Je suis en retard")], ["confirme", T("Rendez-vous confirmé")], ["fini", T("Intervention terminée")]]} />
      {(sorte === "route" || sorte === "retard") && <ListeLibre memoire="delais" nombre nom={T("J'arrive dans (minutes)")} valeur={dans} changer={setDans} options={DELAIS.map(([v, n]) => [v, T(n)])} autre={T("Autre délai")} placeholder="20" max={3} />}
      <p className="rounded-lg bg-white p-2 text-sm">{texte}</p>
      <div className="flex flex-wrap gap-2">
        <a href={lienSms(c.telephone, texte)} className="inline-flex min-h-11 items-center rounded-3xl bg-route px-4 font-semibold text-white">{T("SMS")}</a>
        <a href={lienWhatsApp(c.telephone, texte)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-3xl border border-asphalte px-4 font-semibold">WhatsApp</a>
      </div>
    </div>
  );
}
