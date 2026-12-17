// Villes qui ont leur page pour les moteurs de recherche. Positions : GeoNames (CC BY 4.0), arrondies à 1 km.
import { distanceKm, type Position } from "@/lib/stations";

export interface VilleFrance extends Position {
  nom: string;
  slug: string;
  dep: string;
}

const LISTE =
  "Paris 75 48.85 2.35,Marseille 13 43.30 5.38,Lyon 69 45.75 4.85,Toulouse 31 43.60 1.44,Nice 06 43.70 7.27,Nantes 44 47.22 -1.55,Strasbourg 67 48.58 7.75,Bordeaux 33 44.84 -0.58,Montpellier 34 43.61 3.88,Lille 59 50.63 3.06,Rennes 35 48.11 -1.67,Reims 51 49.27 4.03,Le Havre 76 49.49 0.11,Saint-Étienne 42 45.43 4.39,Toulon 83 43.12 5.93,Angers 49 47.47 -0.55,Dijon 21 47.31 5.01,Grenoble 38 45.18 5.71,Nîmes 30 43.84 4.36,Clermont-Ferrand 63 45.78 3.09,Aix-en-Provence 13 43.53 5.45,Brest 29 48.39 -4.49,Le Mans 72 48.00 0.20,Amiens 80 49.90 2.30,Tours 37 47.39 0.70,Limoges 87 45.83 1.25,Villeurbanne 69 45.77 4.88,Besançon 25 47.25 6.02,Metz 57 49.12 6.17,Orléans 45 47.90 1.90,Rouen 76 49.44 1.10,Mulhouse 68 47.75 7.33,Montreuil 93 48.86 2.44,Perpignan 66 42.70 2.90,Caen 14 49.19 -0.36,Boulogne-Billancourt 92 48.84 2.24,Nancy 54 48.68 6.18,Argenteuil 95 48.95 2.25,Roubaix 59 50.69 3.17,Tourcoing 59 50.72 3.16,Saint-Denis 93 48.94 2.35,Avignon 84 43.95 4.81,Asnières-sur-Seine 92 48.92 2.28,Nanterre 92 48.89 2.21,Dunkerque 59 51.03 2.38,Poitiers 86 46.58 0.34,Versailles 78 48.80 2.13,Courbevoie 92 48.90 2.26,Créteil 94 48.79 2.47,Pau 64 43.31 -0.36,Colombes 92 48.92 2.25,Vitry-sur-Seine 94 48.79 2.40,Aulnay-sous-Bois 93 48.94 2.49,La Rochelle 17 46.16 -1.15,Champigny-sur-Marne 94 48.82 2.49,Rueil-Malmaison 92 48.88 2.19,Antibes 06 43.58 7.12,Saint-Maur-des-Fossés 94 48.79 2.49,Cannes 06 43.55 7.01,Calais 62 50.95 1.86,Béziers 34 43.34 3.21,Aubervilliers 93 48.92 2.38,Mérignac 33 44.84 -0.65,Bourges 18 47.08 2.40,Saint-Nazaire 44 47.28 -2.22,Colmar 68 48.08 7.36,Valence 26 44.93 4.91,Quimper 29 48.00 -4.10,Drancy 93 48.93 2.45,Noisy-le-Grand 93 48.85 2.56,Villeneuve-d'Ascq 59 50.62 3.17,La Seyne-sur-Mer 83 43.10 5.88,Levallois-Perret 92 48.89 2.29,Chambéry 73 45.57 5.92,Issy-les-Moulineaux 92 48.82 2.28,Neuilly-sur-Seine 92 48.88 2.27,Troyes 10 48.30 4.09,Antony 92 48.75 2.30,La Roche-sur-Yon 85 46.67 -1.43,Lorient 56 47.75 -3.37,Sarcelles 95 49.00 2.38,Pessac 33 44.81 -0.63,Ivry-sur-Seine 94 48.82 2.38,Évreux 27 49.02 1.15,Vénissieux 69 45.70 4.89,Cergy 95 49.04 2.08,Clichy 92 48.90 2.31,Saint-Quentin 02 49.85 3.29,Niort 79 46.32 -0.46,Belfort 90 47.64 6.85,Ajaccio 2A 41.92 8.74,Vannes 56 47.66 -2.76,Sartrouville 78 48.95 2.19,Maisons-Alfort 94 48.81 2.44,Meaux 77 48.96 2.88,Blois 41 47.59 1.33,Brive-la-Gaillarde 19 45.16 1.53,Arles 13 43.68 4.63,Beauvais 60 49.43 2.08,Châteauroux 36 46.81 1.69,Cholet 49 47.06 -0.88,Fréjus 83 43.43 6.74,Pantin 93 48.89 2.41,Saint-Brieuc 22 48.52 -2.77,Montauban 82 44.02 1.35,Charleville-Mézières 08 49.77 4.72,Albi 81 43.93 2.15,Tarbes 65 43.23 0.07,Fontenay-sous-Bois 94 48.85 2.48,Évry-Courcouronnes 91 48.63 2.44,Clamart 92 48.80 2.27,Châlons-en-Champagne 51 48.95 4.37,Narbonne 11 43.18 3.00,Saint-Malo 35 48.65 -2.01,Laval 53 48.07 -0.77,Hyères 83 43.12 6.13,Carcassonne 11 43.22 2.35,Angoulême 16 45.65 0.15,Annecy 74 45.91 6.13,Bondy 93 48.90 2.49,Le Blanc-Mesnil 93 48.94 2.46,Villejuif 94 48.79 2.36,Grasse 06 43.66 6.93,Sevran 93 48.94 2.53,Castres 81 43.61 2.24,Chalon-sur-Saône 71 46.78 4.85,Arras 62 50.29 2.78,Boulogne-sur-Mer 62 50.72 1.61,Chelles 77 48.88 2.59,Cagnes-sur-Mer 06 43.66 7.15,Saint-Herblain 44 47.21 -1.65,Douai 59 50.37 3.08,Épinay-sur-Seine 93 48.95 2.32,Vincennes 94 48.85 2.44,Martigues 13 43.41 5.06,Bourg-en-Bresse 01 46.21 5.23,Bobigny 93 48.91 2.45,Montluçon 03 46.34 2.60,Aubagne 13 43.29 5.57,Valenciennes 59 50.36 3.53,Suresnes 92 48.87 2.23,Meudon 92 48.81 2.24,Bayonne 64 43.49 -1.47,Istres 13 43.51 4.99";

const enSlug = (nom: string) => nom.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** De la plus peuplée à la moins peuplée. */
export const VILLES_FRANCE: VilleFrance[] = LISTE.split(",").map((l) => {
  const m = /^(.+) (\w{2}) ([\d.]+) (-?[\d.]+)$/.exec(l)!;
  return { nom: m[1], slug: enSlug(m[1]), dep: m[2], lat: Number(m[3]), lng: Number(m[4]) };
});

export const villeParSlug = (slug: string) => VILLES_FRANCE.find((v) => v.slug === slug);
export const villesProches = (v: VilleFrance, n: number) =>
  VILLES_FRANCE.filter((x) => x !== v)
    .map((x) => ({ x, d: distanceKm(v, x) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map(({ x }) => x);

/** "à Lyon", "au Havre", "aux Ulis", "à La Rochelle". */
export const aVille = (nom: string) => (nom.startsWith("Le ") ? `au ${nom.slice(3)}` : nom.startsWith("Les ") ? `aux ${nom.slice(4)}` : `à ${nom}`);
