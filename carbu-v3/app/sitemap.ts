import type { MetadataRoute } from "next";
import config from "@/data/config.json";
import { VILLES_FRANCE } from "@/lib/villes";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: config.site, priority: 1 },
    { url: `${config.site}/particulier`, priority: 0.9 },
    { url: `${config.site}/pro`, priority: 0.6 },
    { url: `${config.site}/entreprises`, priority: 0.8 },
    { url: `${config.site}/entreprises/garages`, priority: 0.8 },
    { url: `${config.site}/entreprises/location`, priority: 0.8 },
    { url: `${config.site}/entreprises/transport`, priority: 0.8 },
    { url: `${config.site}/entreprises/batiment`, priority: 0.8 },
    { url: `${config.site}/conditions`, priority: 0.3 },
    { url: `${config.site}/supprimer-compte`, priority: 0.3 },
    { url: `${config.site}/sous-traitance`, priority: 0.3 },
    { url: `${config.site}/prix-carburant`, priority: 0.8 },
    ...VILLES_FRANCE.map((v) => ({ url: `${config.site}/prix-carburant/${v.slug}`, changeFrequency: "daily" as const, priority: 0.7 })),
  ];
}
