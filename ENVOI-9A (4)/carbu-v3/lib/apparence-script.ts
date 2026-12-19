// Exécuté avant le premier affichage, pour éviter un éclair blanc la nuit.
export const SCRIPT = `(function(){try{var l=function(k){return JSON.parse(localStorage.getItem("pf:"+k))},h=document.documentElement,s=l("theme");if(s==="sombre"||(s==="auto"&&matchMedia("(prefers-color-scheme: dark)").matches))h.classList.add("sombre");if(l("grand-texte"))h.classList.add("grand")}catch(e){}})()`;
