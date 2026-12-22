"use client";
import { useEffect, useRef, useState } from "react";
import { t as T } from "@/lib/langue";

/** Le client signe avec le doigt. Rendu en JPEG blanc, léger. */
export function Signature({ nom, changer }: { nom: string; changer: (image: string) => void }) {
  const toile = useRef<HTMLCanvasElement | null>(null);
  const trace = useRef(false);
  const [vide, setVide] = useState(true);
  useEffect(() => {
    const c = toile.current!;
    const g = c.getContext("2d");
    if (!g) return;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
  }, []);
  const point = (e: { clientX: number; clientY: number; currentTarget: HTMLCanvasElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * e.currentTarget.width) / r.width, ((e.clientY - r.top) * e.currentTarget.height) / r.height];
  };
  const effacer = () => {
    const c = toile.current!;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
    }
    setVide(true);
    changer("");
  };
  return (
    <fieldset>
      <legend className="font-semibold">{nom}</legend>
      <canvas
        ref={toile}
        width={600}
        height={220}
        aria-label={nom}
        className="mt-1 h-40 w-full touch-none rounded-lg border-2 border-dashed border-gris/60 bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          trace.current = true;
          const g = e.currentTarget.getContext("2d");
          if (!g) return;
          const [x, y] = point(e);
          g.strokeStyle = "#141212";
          g.lineWidth = 4;
          g.lineCap = "round";
          g.lineJoin = "round";
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 0.1, y + 0.1);
          g.stroke();
        }}
        onPointerMove={(e) => {
          if (!trace.current) return;
          const g = e.currentTarget.getContext("2d");
          if (!g) return;
          const [x, y] = point(e);
          g.lineTo(x, y);
          g.stroke();
        }}
        onPointerUp={(e) => {
          if (!trace.current) return;
          trace.current = false;
          setVide(false);
          changer(e.currentTarget.toDataURL("image/jpeg", 0.6));
        }}
      />
      <div className="flex items-center justify-between">
        <p className="text-sm text-gris">{vide ? T("Signez avec le doigt dans le cadre.") : T("Signature faite.")}</p>
        {!vide && <button type="button" onClick={effacer} className="min-h-11 font-semibold underline underline-offset-4">{T("Recommencer")}</button>}
      </div>
    </fieldset>
  );
}

