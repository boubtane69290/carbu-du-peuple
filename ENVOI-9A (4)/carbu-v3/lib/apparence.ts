"use client";
// Écran sombre et grand texte. Le réglage est appliqué avant le premier affichage (voir app/layout.tsx).
import { useEffect } from "react";
import { useStocke } from "@/lib/stockage";

export type Theme = "clair" | "auto" | "sombre";

export function useApparence() {
  const [theme, setTheme] = useStocke<Theme>("theme", "clair");
  const [grand, setGrand] = useStocke<boolean>("grand-texte", false);
  useEffect(() => {
    const h = document.documentElement;
    const nuit = matchMedia("(prefers-color-scheme: dark)");
    const appliquer = () => h.classList.toggle("sombre", theme === "sombre" || (theme === "auto" && nuit.matches));
    appliquer();
    h.classList.toggle("grand", grand);
    nuit.addEventListener("change", appliquer);
    return () => nuit.removeEventListener("change", appliquer);
  }, [theme, grand]);
  return { theme, setTheme, grand, setGrand };
}
