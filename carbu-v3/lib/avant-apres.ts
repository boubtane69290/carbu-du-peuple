// Paquet 32 : une seule image « Avant / Après » (1080 × 1350, le format des réseaux et des messageries),
// faite sur le téléphone à partir de deux photos du chantier. Rien n'est envoyé : c'est vous qui la partagez.
const charger = (src: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });

function couvrir(c: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const r = Math.max(w / img.width, h / img.height), sw = w / r, sh = h / r;
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

function etiquette(c: CanvasRenderingContext2D, texte: string, x: number, y: number) {
  c.font = "700 46px system-ui, sans-serif";
  const w = c.measureText(texte).width + 44;
  c.fillStyle = "rgba(20,18,18,0.82)";
  c.beginPath(); c.roundRect(x, y, w, 72, 36); c.fill();
  c.fillStyle = "#fff"; c.textBaseline = "middle"; c.fillText(texte, x + 22, y + 37);
}

export async function imageAvantApres(avant: string, apres: string, noms: { avant: string; apres: string; bas: string }, rtl = false): Promise<Blob> {
  const [a, b] = await Promise.all([charger(avant), charger(apres)]);
  const W = 1080, H = 1350, bande = 110, moitie = (H - bande - 8) / 2;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, W, H);
  couvrir(c, a, 0, 0, W, moitie);
  couvrir(c, b, 0, moitie + 8, W, moitie);
  c.direction = rtl ? "rtl" : "ltr";
  etiquette(c, noms.avant, 28, 28);
  etiquette(c, noms.apres, 28, moitie + 36);
  c.fillStyle = "#452718"; c.fillRect(0, H - bande, W, bande);
  c.fillStyle = "#fff"; c.font = "700 44px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(noms.bas.slice(0, 40), W / 2, H - bande / 2);
  return new Promise((ok, ko) => cv.toBlob((x) => (x ? ok(x) : ko(new Error("image"))), "image/jpeg", 0.88));
}
