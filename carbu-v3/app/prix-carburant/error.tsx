"use client";

/** Les prix officiels n'ont pas pu être lus : rien de faux n'est affiché, et Google repassera. */
export default function Erreur({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto min-h-dvh max-w-xl space-y-4 px-4 py-10">
      <h1 className="text-2xl font-extrabold">Les prix officiels ne répondent pas</h1>
      <p>Réessayez dans une minute, ou ouvrez l'application.</p>
      <button type="button" onClick={reset} className="h-14 w-full rounded-lg bg-signal text-lg font-extrabold">Réessayer</button>
      <a href="/particulier" className="flex h-12 items-center justify-center font-semibold text-route underline underline-offset-4">Ouvrir l'application</a>
    </main>
  );
}
