// Va droit à une rubrique : ouvre le bon sous-onglet puis le bon tiroir, et n'affiche QUE cette rubrique.
// Un bandeau « Voir toute la page » permet de revenir à la page entière.

// Les espaces insécables (avant « ? », « : »…) comptent comme des espaces normaux.
const net = (x: string) => x.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\s+/g, " ").trim();
const nom = (x: Element) => net(x.textContent ?? "");
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Revient à la page entière. */
export function toutAfficher() {
  for (const e of document.querySelectorAll("[data-chemin],[data-cible]")) {
    e.removeAttribute("data-chemin");
    e.removeAttribute("data-cible");
  }
  if (document.documentElement.dataset.seul !== undefined) {
    delete document.documentElement.dataset.seul;
    delete document.documentElement.dataset.vide;
    window.dispatchEvent(new Event("fx-seul"));
  }
}

/** Cache tout sauf la rubrique (et ce qui l'entoure, pour garder le bandeau et l'en-tête). */
function isoler(cible: HTMLElement, titre: string) {
  toutAfficher();
  const main = document.querySelector("main");
  if (!main || !main.contains(cible)) return;
  cible.setAttribute("data-cible", "");
  for (let x = cible.parentElement; x; x = x.parentElement) {
    x.setAttribute("data-chemin", "");
    if (x === main) break;
  }
  document.documentElement.dataset.seul = titre;
  window.dispatchEvent(new Event("fx-seul"));
}

/** Cherche le bouton (sous-onglet, tiroir) ou le titre qui porte ce nom. */
function trouver(voulu: string): HTMLElement | undefined {
  const v = net(voulu).toLowerCase();
  const boutons = [...document.querySelectorAll<HTMLElement>("main button")].filter((x) => x.closest("[hidden]") === null);
  const egal = (x: Element) => nom(x).toLowerCase() === v;
  // Le nom d'un tiroir peut être suivi d'un nombre ou d'un petit résumé.
  const debut = (x: Element) => (x.querySelector("span span, span") ? nom(x.querySelector("span span") ?? x).toLowerCase() : nom(x).toLowerCase()).startsWith(v);
  const titres = [...document.querySelectorAll<HTMLElement>("main h2, main h3, main h4")];
  return (
    boutons.find((x) => x.dataset.tiroir === undefined && egal(x)) ??
    boutons.find((x) => x.dataset.tiroir !== undefined && debut(x)) ??
    titres.find(egal) ??
    titres.find((x) => nom(x).toLowerCase().startsWith(v)) ??
    boutons.find((x) => x.dataset.tiroir !== undefined && nom(x).toLowerCase().startsWith(v))
  );
}

/** La boîte qui contient la rubrique : la section du tiroir ou du titre. */
function boite(x: HTMLElement): HTMLElement {
  return (x.closest("section") as HTMLElement | null) ?? (x.closest("fieldset") as HTMLElement | null) ?? x.parentElement ?? x;
}

/**
 * Suit les étapes : chacune est le nom d'un sous-onglet, d'un tiroir ou d'un titre.
 * La dernière étape, si c'est une rubrique, est affichée seule. Renvoie false si une étape n'a pas été trouvée.
 */
export async function suivreEtapes(etapes: string[], tr: (s: string) => string): Promise<boolean> {
  toutAfficher();
  let dernier: HTMLElement | undefined;
  // « ?Nom » : étape facultative (passée si elle n'existe pas). « A|B » : l'un ou l'autre nom.
  const reelles = etapes.filter((e, i) => !e.startsWith("?") || i < etapes.length - 1);
  for (const [i, brut] of reelles.entries()) {
    const facultatif = brut.startsWith("?");
    const noms = brut.replace(/^\?/, "").split("|").map((x) => tr(x));
    let b: HTMLElement | undefined;
    for (let n = 0; n < (facultatif ? 8 : 25) && !b; n++) {
      await attendre(80);
      for (const v of noms) if (!b) b = trouver(v);
    }
    if (!b && facultatif) continue;
    if (!b) {
      // L'étape d'avant était une rubrique : on montre au moins celle-ci.
      if (dernier && (dernier.dataset.tiroir !== undefined || /^H[234]$/.test(dernier.tagName))) {
        isoler(boite(dernier), nom(dernier.querySelector("span span") ?? dernier).replace(/\d+$/, "").trim());
        window.scrollTo({ top: 0 });
        return true;
      }
      vide(noms[0]);
      return false;
    }
    const tiroir = b.tagName === "BUTTON" && b.dataset.tiroir !== undefined;
    if (b.tagName === "BUTTON" && (!tiroir || b.getAttribute("aria-expanded") === "false")) {
      // Un sous-onglet déjà choisi n'a pas besoin d'être retouché.
      if (tiroir || b.getAttribute("aria-pressed") !== "true") b.click();
    }
    dernier = b;
    if (i === reelles.length - 1 && (tiroir || /^H[234]$/.test(b.tagName))) {
      await attendre(60);
      // Le titre sans le petit nombre affiché à côté.
      const zone = b.tagName === "BUTTON" ? (b.querySelector("span span") ?? b) : b;
      const titre = [...zone.childNodes].filter((x) => x.nodeType === 3).map((x) => x.textContent).join(" ").replace(/\s+/g, " ").trim() || nom(zone);
      isoler(boite(b), titre.replace(/\s*\(\d+\)$/, ""));
    }
  }
  await attendre(60);
  if (document.documentElement.dataset.seul !== undefined) window.scrollTo({ top: 0 });
  else (dernier ?? document.querySelector("main"))?.scrollIntoView({ block: "start" });
  return true;
}

/** La rubrique n'existe pas encore (rien dedans) : on le dit clairement au lieu de montrer toute la page. */
function vide(titre: string) {
  toutAfficher();
  const main = document.querySelector("main");
  if (!main) return;
  main.setAttribute("data-chemin", "");
  document.documentElement.dataset.seul = titre;
  document.documentElement.dataset.vide = "";
  window.dispatchEvent(new Event("fx-seul"));
  window.scrollTo({ top: 0 });
}
