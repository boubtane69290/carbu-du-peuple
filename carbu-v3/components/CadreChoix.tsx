import type { ReactNode } from "react";

// Un sélecteur avec une icône et son nom écrit en petit : on voit tout de suite si c'est la langue ou le pays.
const ICONES = {
  langue: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
    </>
  ),
  pays: (
    <>
      <path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.8" r="2.4" />
    </>
  ),
};

export default function CadreChoix({ icone, nom, style, children }: { icone: keyof typeof ICONES; nom: string; style: string; children: ReactNode }) {
  return (
    <div className={`relative flex h-11 min-w-0 items-center rounded-lg ${style}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute start-2 size-5 shrink-0 fill-none stroke-current stroke-2 text-gris">
        {ICONES[icone]}
      </svg>
      <span aria-hidden="true" className="pointer-events-none absolute start-9 top-0.5 text-[0.7rem] leading-none text-gris">
        {nom}
      </span>
      {children}
    </div>
  );
}
