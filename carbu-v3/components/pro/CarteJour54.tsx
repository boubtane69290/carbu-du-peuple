"use client";
// Paquet 54 : les missions du jour sur une carte, dans l'application (fonds IGN, gratuits).
// Les adresses ne sont envoyées au service public de géocodage que si la personne ouvre la carte.
import { useEffect, useState } from "react";
import Carte, { type PointCarte } from "@/components/Carte";
import { chercherAdresse } from "@/lib/lieux";
import { t as T } from "@/lib/langue";
import type { Mission } from "@/lib/pro";

const itineraire = (adresse: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse)}`;
const cache = new Map<string, [number, number] | null>();

export function CarteJour({ l }: { l: Mission[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [points, setPoints] = useState<(PointCarte & { m: Mission })[]>([]);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [etat, setEtat] = useState("");
  const avec = l.filter((m) => m.adresse.trim());
  useEffect(() => {
    if (!ouvert) return;
    let fini = false;
    (async () => {
      setEtat(T("Un instant…"));
      const p: (PointCarte & { m: Mission })[] = [];
      for (const [i, m] of avec.entries()) {
        const a = m.adresse.trim();
        if (!cache.has(a)) { try { const r = await chercherAdresse(a); cache.set(a, r[0]?.centre?.coordinates ?? null); } catch { cache.set(a, null); } }
        const c = cache.get(a);
        if (c) p.push({ id: m.id, lng: c[0], lat: c[1], texte: `${i + 1}${m.heure ? ` · ${m.heure}` : ""}`, m });
      }
      if (fini) return;
      setPoints(p);
      setEtat(p.length < avec.length ? T("{a} adresse(s) introuvable(s) sur la carte.", { a: avec.length - p.length }) : "");
    })();
    return () => { fini = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouvert, avec.map((m) => m.id + m.adresse).join()]);
  if (!avec.length) return null;
  const m = points.find((x) => x.id === choisi)?.m;
  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)} className="flex min-h-12 w-full items-center justify-center rounded-3xl border-2 border-route px-4 font-semibold text-route">
        {ouvert ? T("Fermer la carte") : T("Voir les missions sur la carte")}
      </button>
      {ouvert && (
        <>
          {points.length > 0 && <Carte points={points} choisi={choisi} choisir={setChoisi} france nom={T("Carte des missions du jour")} aide={T("Touchez un numéro pour voir la mission.")} />}
          {etat && <p role="status" className="text-sm">{etat}</p>}
          {m && (
            <div className="space-y-1 rounded-lg bg-brume p-3">
              <p className="font-semibold">{[m.heure, m.titre].filter(Boolean).join(" · ")}</p>
              <p className="text-sm">{m.adresse}</p>
              <a href={itineraire(m.adresse)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{T("Itinéraire")}</a>
            </div>
          )}
        </>
      )}
    </div>
  );
}
