// Marques de voitures, et leur écriture dans la base RappelConso.
export const CLES_MARQUES = {
  "Alfa Romeo": ["alfa romeo"], Audi: ["audi"], BMW: ["bmw"], Citroën: ["citroen", "citroën"], Cupra: ["cupra"], Dacia: ["dacia"], DS: ["ds"],
  Fiat: ["fiat"], Ford: ["ford"], Honda: ["honda"], Hyundai: ["hyundai"], Jaguar: ["jaguar"], Jeep: ["jeep"], Kia: ["kia"], "Land Rover": ["land rover"],
  Lexus: ["lexus"], Mazda: ["mazda"], "Mercedes-Benz": ["mercedes"], MG: ["mg"], Mini: ["mini"], Mitsubishi: ["mitsubishi"], Nissan: ["nissan"],
  Opel: ["opel"], Peugeot: ["peugeot"], Porsche: ["porsche"], Renault: ["renault"], Seat: ["seat"], Skoda: ["skoda"], Smart: ["smart"], Suzuki: ["suzuki"],
  Tesla: ["tesla"], Toyota: ["toyota"], Volkswagen: ["volkswagen", "vw"], Volvo: ["volvo"],
} as const satisfies Record<string, readonly string[]>;

export type MarqueRappel = keyof typeof CLES_MARQUES;
export const MARQUES = Object.keys(CLES_MARQUES) as MarqueRappel[];
export const estMarque = (m: string): m is MarqueRappel => (MARQUES as string[]).includes(m);
