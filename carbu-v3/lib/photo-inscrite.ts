"use client";
// Date, heure et adresse inscrites en bas de la photo, comme une preuve du passage. Tout se fait dans le téléphone.

export async function inscrire(image: string, lignes: string[], qualite = 0.8): Promise<string> {
  const img = await new Promise<HTMLImageElement>((ok, ko) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = ko;
    i.src = image;
  });
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d");
  if (!g) return image;
  g.drawImage(img, 0, 0);
  const taille = Math.max(14, Math.round(c.width / 38));
  const marge = Math.round(taille * 0.6);
  const textes = lignes.filter(Boolean).slice(0, 3);
  const haut = textes.length * taille * 1.3 + marge * 2;
  g.fillStyle = "rgba(0,0,0,0.62)";
  g.fillRect(0, c.height - haut, c.width, haut);
  g.fillStyle = "#ffffff";
  g.font = `600 ${taille}px system-ui, sans-serif`;
  g.textBaseline = "top";
  textes.forEach((t, i) => {
    let s = t;
    while (s.length > 4 && g.measureText(s).width > c.width - marge * 2) s = s.slice(0, -2);
    if (s !== t) s = `${s.trimEnd()}…`;
    g.fillText(s, marge, c.height - haut + marge + i * taille * 1.3);
  });
  // La base refuse au-delà de 400 000 caractères : on baisse la qualité s'il le faut.
  for (const q of [qualite, 0.7, 0.6, 0.5, 0.4]) {
    const x = c.toDataURL("image/jpeg", q);
    if (x.length < 390_000) return x;
  }
  return image;
}
