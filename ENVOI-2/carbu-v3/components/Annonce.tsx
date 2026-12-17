import { t } from "@/lib/langue";
import donnees from "@/data/annonces.json";

// Toutes les publicités se règlent dans data/annonces.json
const actives = donnees.annonces.filter((a) => a.actif);
const PAS = Math.max(1, donnees.toutesLes);

/** Faut-il une publicité après la station n° `index` (compté à partir de 0) ? */
export const annonceApres = (index: number) => actives.length > 0 && (index + 1) % PAS === 0;
/** Les publicités actives défilent à tour de rôle. */
const annonceDe = (index: number) => actives[(Math.floor((index + 1) / PAS) - 1) % actives.length];

export default function Annonce({ index }: { index: number }) {
  const a = annonceDe(index);
  if (!a) return null;
  const externe = /^https?:/.test(a.lien);
  return (
    <a
      href={a.lien}
      {...(externe ? { target: "_blank", rel: "sponsored noopener noreferrer" } : {})}
      className="flex items-center gap-4 rounded-lg bg-asphalte p-3 text-white"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={a.image} alt="" width={80} height={80} loading="lazy" className="size-20 shrink-0 rounded object-cover" />
      <span>
        <span className="block text-sm text-signal">{t("Sponsorisé")}</span>
        <span className="block text-lg leading-snug font-semibold">{a.titre}</span>
        <span className="block text-[0.95rem] leading-snug text-white/85">{a.texte}</span>
      </span>
    </a>
  );
}
