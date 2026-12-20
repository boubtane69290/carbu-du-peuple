import { type ReactNode, useState } from "react";

function Chevron({ ouvert }: { ouvert: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 ${ouvert ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/**
 * Une rubrique fermée : son nom, puis son contenu quand on la touche. Le contenu reste monté, la saisie n'est pas perdue.
 * `sous` : ce qu'il faut savoir sans ouvrir. `ouvert` : état de départ, par exemple quand quelque chose est en cours.
 */
export default function Tiroir({ titre, sous, nombre, ouvert = false, id, children }: { titre: string; nombre?: number; sous?: ReactNode; ouvert?: boolean; id?: string; children: ReactNode }) {
  const [choix, setChoix] = useState<boolean | null>(null);
  const vu = choix ?? ouvert;
  return (
    <section id={id} className="rounded-lg bg-white">
      <h2>
        <button type="button" data-tiroir="" aria-expanded={vu} onClick={() => setChoix(!vu)} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-start">
          <span className="min-w-0">
            <span className="block text-lg leading-snug font-extrabold wrap-anywhere">{titre}{!!nombre && <span className="ms-2 inline-block rounded-full bg-brume px-2.5 text-base font-semibold text-gris">{nombre}</span>}</span>
            {sous && !vu && <span className="block leading-snug font-semibold text-gain">{sous}</span>}
          </span>
          <span className="text-route"><Chevron ouvert={vu} /></span>
        </button>
      </h2>
      <div hidden={!vu} className="px-4 pb-4">{children}</div>
    </section>
  );
}

/** Un bouton discret qui montre ou cache des réglages, sans cadre autour. */
export function BoutonPlus({ nom, ouvert, basculer, style }: { nom: ReactNode; ouvert: boolean; basculer: () => void; style: string }) {
  return (
    <button type="button" data-tiroir="" aria-expanded={ouvert} onClick={basculer} className={`flex min-h-11 items-center gap-1.5 text-start font-semibold ${style}`}>
      {nom}
      <Chevron ouvert={ouvert} />
    </button>
  );
}
