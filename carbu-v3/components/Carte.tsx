"use client";
// Carte légère : fonds IGN en France, OpenStreetMap ailleurs. Aucun composant externe.
// Les images ne sont demandées que si la personne ouvre la carte.
import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/lib/langue";

export interface PointCarte {
  id: string;
  lat: number;
  lng: number;
  texte: string; // prix affiché
}
interface Vue {
  x: number; // centre, en fraction du monde (0 à 1)
  y: number;
  z: number;
}

const COTE = 256;
const versX = (lng: number) => (lng + 180) / 360;
const versY = (lat: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const borner = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

const image = (ign: boolean, z: number, x: number, y: number) =>
  ign
    ? `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`
    : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

/** Cadre qui montre tous les points. */
function cadrer(points: { lat: number; lng: number }[], l: number, h: number): Vue {
  const xs = points.map((p) => versX(p.lng));
  const ys = points.map((p) => versY(p.lat));
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const z = Math.log2(Math.min(Math.max(l - 90, 1) / COTE / (x1 - x0 || 1e-9), Math.max(h - 80, 1) / COTE / (y1 - y0 || 1e-9)));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: borner(z, 2, 15) };
}

export default function Carte({ points, repere, choisi, choisir, france, nom, aide }: { points: PointCarte[]; repere?: { lat: number; lng: number }[]; choisi: string | null; choisir: (id: string) => void; france: boolean; nom?: string; aide?: string }) {
  const cadre = useRef<HTMLDivElement>(null);
  const doigts = useRef(new Map<number, { x: number; y: number }>());
  const [taille, setTaille] = useState({ l: 0, h: 0 });
  const [bouge, setBouge] = useState<{ cle: string; vue: Vue } | null>(null);
  const cle = points.map((p) => p.id).join();

  useEffect(() => {
    const e = cadre.current;
    if (!e) return;
    const o = new ResizeObserver(() => setTaille({ l: e.clientWidth, h: e.clientHeight }));
    o.observe(e);
    return () => o.disconnect();
  }, []);

  const { l, h } = taille;
  // Nouvelle liste : la carte se recadre. Sinon elle garde la vue choisie par la personne.
  const depart = useMemo(() => cadrer([...points, ...(repere ?? [])], l, h), [cle, l, h]); // eslint-disable-line react-hooks/exhaustive-deps
  const vue = bouge?.cle === cle ? bouge.vue : depart;
  const monde = COTE * 2 ** vue.z;

  /** Déplace de dx, dy pixels, et zoome de dz autour du point px, py. */
  function bouger(dx: number, dy: number, dz = 0, px = l / 2, py = h / 2) {
    setBouge((b) => {
      const v = b?.cle === cle ? b.vue : depart;
      const avant = COTE * 2 ** v.z;
      const z = borner(v.z + dz, 2, 18);
      const apres = COTE * 2 ** z;
      const gx = v.x + (px - l / 2) / avant;
      const gy = v.y + (py - h / 2) / avant;
      return { cle, vue: { z, x: borner(gx - (px - l / 2) / apres - dx / apres, 0, 1), y: borner(gy - (py - h / 2) / apres - dy / apres, 0, 1) } };
    });
  }

  function glisser(e: PointerEvent) {
    const avant = doigts.current.get(e.pointerId);
    if (!avant) return;
    const ici = { x: e.clientX, y: e.clientY };
    const autre = [...doigts.current].find(([id]) => id !== e.pointerId)?.[1];
    doigts.current.set(e.pointerId, ici);
    if (!autre) return bouger(ici.x - avant.x, ici.y - avant.y);
    const bord = cadre.current!.getBoundingClientRect();
    const ecart = (a: { x: number; y: number }) => Math.hypot(a.x - autre.x, a.y - autre.y) || 1;
    bouger((ici.x - avant.x) / 2, (ici.y - avant.y) / 2, Math.log2(ecart(ici) / ecart(avant)), (ici.x + autre.x) / 2 - bord.left, (ici.y + autre.y) / 2 - bord.top);
  }
  const lacher = (e: PointerEvent) => doigts.current.delete(e.pointerId);

  const zi = Math.round(borner(vue.z, 2, 18));
  const pas = COTE * 2 ** (vue.z - zi);
  const n = 2 ** zi;
  const gauche = vue.x * monde - l / 2;
  const haut = vue.y * monde - h / 2;
  const tuiles: [number, number][] = [];
  if (l > 0) {
    for (let y = Math.max(0, Math.floor(haut / pas)); y <= Math.min(n - 1, Math.floor((haut + h) / pas)); y++) {
      for (let x = Math.max(0, Math.floor(gauche / pas)); x <= Math.min(n - 1, Math.floor((gauche + l) / pas)); x++) tuiles.push([x, y]);
    }
  }

  // Les prix les plus bas d'abord : ceux qui se chevauchent deviennent de simples points.
  const poses: { x: number; y: number }[] = [];
  const ordre = choisi ? [...points].sort((a, b) => Number(b.id === choisi) - Number(a.id === choisi)) : points;
  const marques = ordre.flatMap((p) => {
    const x = versX(p.lng) * monde - gauche;
    const y = versY(p.lat) * monde - haut;
    if (x < -40 || y < -10 || x > l + 40 || y > h + 50) return [];
    const etiquette = !poses.some((q) => Math.abs(q.x - x) < 66 && Math.abs(q.y - y) < 38);
    if (etiquette) poses.push({ x, y });
    return [{ p, x, y, etiquette }];
  });

  const bouton = "grid size-11 place-items-center bg-white text-2xl font-semibold";
  return (
    <div>
      <div
        ref={cadre}
        dir="ltr"
        role="group"
        aria-label={nom ?? t("Carte des stations")}
        className="relative h-[55dvh] min-h-72 touch-none overflow-hidden rounded-lg border border-trait bg-brume select-none"
        onPointerDown={(e) => {
          doigts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={glisser}
        onPointerUp={lacher}
        onPointerCancel={lacher}
        onPointerLeave={lacher}
      >
        {tuiles.map(([x, y]) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`${zi}/${x}/${y}`}
            src={image(france, zi, x, y)}
            alt=""
            draggable={false}
            className="pointer-events-none absolute max-w-none"
            style={{ width: pas + 0.5, height: pas + 0.5, left: x * pas - gauche, top: y * pas - haut }}
          />
        ))}
        {(repere ?? []).map((r, i) => (
          <span key={i} aria-hidden="true" className="absolute size-4 -translate-1/2 rounded-full border-3 border-white bg-route" style={{ left: versX(r.lng) * monde - gauche, top: versY(r.lat) * monde - haut }} />
        ))}
        {marques.toReversed().map(({ p, x, y, etiquette }) => (
          <button
            key={p.id}
            type="button"
            onClick={() => choisir(p.id)}
            aria-pressed={p.id === choisi}
            aria-label={p.texte}
            className={
              etiquette
                ? `after:absolute after:-inset-x-1 after:-inset-y-2 absolute -translate-x-1/2 -translate-y-full rounded-md border-2 px-1.5 py-1 text-base leading-none font-extrabold tabular-nums ${p.id === choisi ? "border-asphalte bg-asphalte text-white" : p.id === points[0]?.id ? "border-asphalte bg-signal" : "border-route bg-white"}`
                : "absolute size-3.5 -translate-1/2 rounded-full border-2 border-white bg-route after:absolute after:-inset-2.5"
            }
            style={{ left: x, top: y }}
          >
            {etiquette && p.texte}
          </button>
        ))}
        <div className="absolute end-2 top-2 divide-y divide-trait overflow-hidden rounded-lg border border-gris/60">
          <button type="button" className={bouton} aria-label={t("Agrandir la carte")} onClick={() => bouger(0, 0, 1)}>+</button>
          <button type="button" className={bouton} aria-label={t("Réduire la carte")} onClick={() => bouger(0, 0, -1)}>−</button>
        </div>
      </div>
      <p className="mt-1 px-1 text-sm text-gris">
        {france ? "© IGN, Géoplateforme" : <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>}. {aide ?? t("Touchez un prix pour voir la station.")}
      </p>
    </div>
  );
}

/** Bascule entre la liste et la carte. */
export function ListeOuCarte({ carte, changer }: { carte: boolean; changer: (c: boolean) => void }) {
  return (
    <div role="group" aria-label={t("Affichage")} className="flex rounded-lg border border-gris/60 bg-white p-0.5">
      {[false, true].map((c) => (
        <button key={String(c)} type="button" aria-pressed={carte === c} onClick={() => changer(c)} className={`h-10 rounded-md px-4 font-semibold ${carte === c ? "bg-route text-white" : ""}`}>
          {c ? t("Carte") : t("Liste")}
        </button>
      ))}
    </div>
  );
}
