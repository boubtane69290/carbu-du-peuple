"use client";
// Un QR code dessiné sur le téléphone : le salarié le scanne pour ouvrir son invitation. Rien n'est envoyé ailleurs.
import qrcode from "qrcode-generator";
import { t as T } from "@/lib/langue";

export function CodeQR({ texte, legende }: { texte: string; legende: string }) {
  const q = qrcode(0, "M");
  q.addData(texte);
  q.make();
  const n = q.getModuleCount();
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4},${y + 4}h1v1h-1z`;
  return (
    <figure className="space-y-1 text-center">
      <svg viewBox={`0 0 ${n + 8} ${n + 8}`} role="img" aria-label={legende} className="mx-auto size-56 rounded-lg bg-white" shapeRendering="crispEdges">
        <rect width="100%" height="100%" fill="#fff" />
        <path d={d} fill="#141212" />
      </svg>
      <figcaption className="text-sm text-gris">{T(legende)}</figcaption>
    </figure>
  );
}
