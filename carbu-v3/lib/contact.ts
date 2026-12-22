// Écrire à un client depuis le téléphone du professionnel : WhatsApp ou SMS. Rien ne passe par nos serveurs.

/** Numéro au format international, sans « + » : 06 12 34 56 78 -> 33612345678. Les numéros français sont supposés par défaut. */
export function international(tel: string, pays = "33"): string {
  const d = tel.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0") && d.length === 10) return pays + d.slice(1);
  return d;
}
export const lienWhatsApp = (tel: string, texte: string) => `https://wa.me/${international(tel)}?text=${encodeURIComponent(texte)}`;
export const lienSms = (tel: string, texte: string) => `sms:${tel.replace(/[^\d+]/g, "")}?body=${encodeURIComponent(texte)}`;
export const telValable = (tel: string) => tel.replace(/\D/g, "").length >= 8;
