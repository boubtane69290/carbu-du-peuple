// Ouvre une rubrique par son nom : clique le bouton ou le tiroir, puis fait défiler jusqu'à lui.
export async function suivreEtapes(etapes: string[], tr: (s: string) => string) {
  const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const nom = (x: Element) => (x.textContent ?? "").replace(/\s+/g, " ").trim();
  let dernier: HTMLElement | null = null;
  for (const e of etapes) {
    const voulu = tr(e);
    let b: HTMLElement | undefined;
    for (let i = 0; i < 20 && !b; i++) {
      await attendre(90);
      const tous = [...document.querySelectorAll<HTMLButtonElement>("main button")];
      b = tous.find((x) => x.dataset.tiroir === undefined && nom(x) === voulu) ?? tous.find((x) => x.dataset.tiroir !== undefined && nom(x).startsWith(voulu)) ?? [...document.querySelectorAll<HTMLElement>("main h2")].find((x) => nom(x) === voulu);
    }
    if (!b) break;
    if (b.tagName === "BUTTON" && (b.dataset.tiroir === undefined || b.getAttribute("aria-expanded") === "false")) b.click();
    dernier = b;
  }
  await attendre(90);
  (dernier ?? document.querySelector("main"))?.scrollIntoView({ block: "start", behavior: "smooth" });
}
