// Paquet 49 : la facture électronique au format Factur-X (profil EN 16931). Le PDF que le client lit, avec à l'intérieur
// le fichier factur-x.xml que les logiciels lisent tout seuls. Tout est fait sur le téléphone ; rien n'est envoyé.
import type { LigneVente, Vente } from "@/lib/pro";
import { totalLigne } from "@/lib/ventes";

/** Profil de couleurs sRGB (pour le PDF/A-3 demandé par Factur-X). */
export const SRGB_ICC = "AAACTGxjbXMEQAAAbW50clJHQiBYWVogB+oADAAYABUAFAAiYWNzcEFQUEwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1sY21zAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALZGVzYwAAAQgAAAA2Y3BydAAAAUAAAABMd3RwdAAAAYwAAAAUY2hhZAAAAaAAAAAsclhZWgAAAcwAAAAUYlhZWgAAAeAAAAAUZ1hZWgAAAfQAAAAUclRSQwAAAggAAAAgZ1RSQwAAAggAAAAgYlRSQwAAAggAAAAgY2hybQAAAigAAAAkbWx1YwAAAAAAAAABAAAADGVuVVMAAAAaAAAAHABzAFIARwBCACAAYgB1AGkAbAB0AC0AaQBuAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAADAAAAAcAE4AbwAgAGMAbwBwAHkAcgBpAGcAaAB0ACwAIAB1AHMAZQAgAGYAcgBlAGUAbAB5WFlaIAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDEIAAAXe///zJQAAB5MAAP2Q///7of///aIAAAPcAADAblhZWiAAAAAAAABvoAAAOPUAAAOQWFlaIAAAAAAAACSfAAAPhAAAtsNYWVogAAAAAAAAYpcAALeHAAAY2XBhcmEAAAAAAAMAAAACZmYAAPKnAAANWQAAE9AAAApbY2hybQAAAAAAAwAAAACj1wAAVHsAAEzNAACZmgAAJmYAAA9c";

const x = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const m = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const d102 = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
const UNITES: Record<string, string> = { u: "C62", h: "HUR", jour: "DAY", km: "KMT", forfait: "LS", m2: "MTK", m3: "MTQ", ml: "MTR", kg: "KGM", lot: "LS" };

/** Une adresse écrite d'un bloc (« 12 rue de la Paix 69002 Lyon ») : la rue, le code postal, la ville. */
export function adresse(s: string) {
  const a = (s ?? "").replace(/\s+/g, " ").trim();
  const c = /^(.*?)[,\s]+(\d{5})\s+(.+)$/.exec(a);
  return c ? { rue: c[1].replace(/,\s*$/, ""), cp: c[2], ville: c[3] } : { rue: a, cp: "", ville: "" };
}

export interface Vendeur { raison?: string; nom?: string; siren?: string; tva_intra?: string; adresse?: string; iban?: string; bic?: string; franchise?: string; email?: string; telephone?: string }

/** Le fichier factur-x.xml (CII, profil EN 16931) d'une facture ou d'un avoir émis. */
export function versFacturX(v: Vente, f: Vendeur, mentions: string[] = [], modePaiement = ""): string {
  const termes = v.type === "avoir" ? "Avoir : montant remboursé ou déduit de la prochaine facture." : modePaiement || (v.echeance ? "" : "Paiement à réception de la facture.");
  const avoir = v.type === "avoir";
  const franchise = f.franchise === "oui";
  const autoliq = v.conditions?.autoliquidation === "oui";
  const cat = franchise ? "E" : autoliq ? "AE" : "S";
  const raison = franchise ? "TVA non applicable, art. 293 B du CGI" : autoliq ? "Autoliquidation" : "";
  const signe = 1; // un avoir (381) porte des montants positifs
  const lignes = v.lignes.filter((l: LigneVente) => !l.titre && l.designation.trim());
  // Chaque ligne : quantité signée, prix net jamais négatif (règle BR-27).
  const L = lignes.map((l, i) => {
    const total = signe * totalLigne(l);
    const net = Math.abs(l.prix_ht * (1 - (l.remise ?? 0) / 100));
    const q = Math.sign(total || 1) * Math.abs(l.quantite) || 0;
    const taux = cat === "S" ? l.tva : 0;
    return { i: i + 1, nom: l.designation.trim().slice(0, 300), q, unite: UNITES[l.unite] ?? "C62", net, total: Math.round(total * 100) / 100, taux };
  });
  const parTaux = new Map<number, number>();
  for (const l of L) parTaux.set(l.taux, Math.round(((parTaux.get(l.taux) ?? 0) + l.total) * 100) / 100);
  const taxes = [...parTaux].map(([t, base]) => ({ t, base, tva: Math.round(base * t) / 100 }));
  const ht = Math.round(L.reduce((s, l) => s + l.total, 0) * 100) / 100;
  const tva = Math.round(taxes.reduce((s, t) => s + t.tva, 0) * 100) / 100;
  const ttc = Math.round((ht + tva) * 100) / 100;
  const va = f.adresse ? adresse(f.adresse) : null, ca = v.client.adresse ? adresse(v.client.adresse) : null;
  const siren = (s?: string) => (s && /^\d{9}$/.test(s.replace(/\s/g, "")) ? s.replace(/\s/g, "") : "");
  const partie = (balise: string, nom: string, sir: string, ad: ReturnType<typeof adresse> | null, tvaIntra = "", mel = "", fiscal = "") => `
      <ram:${balise}>
        <ram:Name>${x(nom)}</ram:Name>${sir ? `
        <ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">${sir}</ram:ID></ram:SpecifiedLegalOrganization>` : ""}
        <ram:PostalTradeAddress>${ad?.cp ? `<ram:PostcodeCode>${x(ad.cp)}</ram:PostcodeCode>` : ""}${ad?.rue ? `<ram:LineOne>${x(ad.rue)}</ram:LineOne>` : ""}${ad?.ville ? `<ram:CityName>${x(ad.ville)}</ram:CityName>` : ""}<ram:CountryID>FR</ram:CountryID></ram:PostalTradeAddress>${mel ? `
        <ram:URIUniversalCommunication><ram:URIID schemeID="EM">${x(mel)}</ram:URIID></ram:URIUniversalCommunication>` : ""}${tvaIntra ? `
        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${x(tvaIntra.replace(/\s/g, ""))}</ram:ID></ram:SpecifiedTaxRegistration>` : fiscal ? `
        <ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">${x(fiscal)}</ram:ID></ram:SpecifiedTaxRegistration>` : ""}
      </ram:${balise}>`;
  const iban = (f.iban ?? "").replace(/\s/g, "");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${x(v.numero)}</ram:ID>
    <ram:TypeCode>${avoir ? "381" : "380"}</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102">${d102(v.emis ?? new Date().toISOString())}</udt:DateTimeString></ram:IssueDateTime>${mentions.filter(Boolean).map((n) => `
    <ram:IncludedNote><ram:Content>${x(n)}</ram:Content></ram:IncludedNote>`).join("")}
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>${L.map((l) => `
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument><ram:LineID>${l.i}</ram:LineID></ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct><ram:Name>${x(l.nom)}</ram:Name></ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${l.net.toFixed(4)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${l.unite}">${l.q.toFixed(4)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${cat}</ram:CategoryCode><ram:RateApplicablePercent>${m(l.taux)}</ram:RateApplicablePercent></ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${m(l.total)}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`).join("")}
    <ram:ApplicableHeaderTradeAgreement>${partie("SellerTradeParty", f.raison || f.nom || "", siren(f.siren), va, f.tva_intra ?? "", f.email ?? "", franchise ? siren(f.siren) : "")}${partie("BuyerTradeParty", v.client.nom ?? "", v.client.pro === "oui" ? siren(v.client.siren) : "", ca, v.client.pro === "oui" ? v.client.tva_intra ?? "" : "", v.client.email ?? "")}
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery>${v.date_prestation ? `
      <ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">${d102(v.date_prestation)}</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>` : ""}
    </ram:ApplicableHeaderTradeDelivery>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>${iban ? `
      <ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${x(iban)}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>` : ""}${taxes.map((t) => `
      <ram:ApplicableTradeTax>
        <ram:CalculatedAmount>${m(t.tva)}</ram:CalculatedAmount>
        <ram:TypeCode>VAT</ram:TypeCode>${raison ? `
        <ram:ExemptionReason>${x(raison)}</ram:ExemptionReason>` : ""}
        <ram:BasisAmount>${m(t.base)}</ram:BasisAmount>
        <ram:CategoryCode>${cat}</ram:CategoryCode>${cat === "AE" ? `
        <ram:ExemptionReasonCode>VATEX-EU-AE</ram:ExemptionReasonCode>` : ""}
        <ram:RateApplicablePercent>${m(t.t)}</ram:RateApplicablePercent>
      </ram:ApplicableTradeTax>`).join("")}${termes || (v.echeance && !avoir) ? `
      <ram:SpecifiedTradePaymentTerms>${termes ? `<ram:Description>${x(termes)}</ram:Description>` : ""}${v.echeance && !avoir ? `<ram:DueDateDateTime><udt:DateTimeString format="102">${d102(v.echeance)}</udt:DateTimeString></ram:DueDateDateTime>` : ""}</ram:SpecifiedTradePaymentTerms>` : ""}
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${m(ht)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${m(ht)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">${m(tva)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${m(ttc)}</ram:GrandTotalAmount>
        <ram:DuePayableAmount>${m(ttc)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`;
}

/** Les métadonnées XMP du PDF/A-3 avec l'extension Factur-X. */
export function xmpFacturX(titre: string, quand: Date): string {
  const iso = quand.toISOString().replace(/\.\d+Z$/, "Z");
  return `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"><pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance></rdf:Description>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${x(titre)}</rdf:li></rdf:Alt></dc:title></rdf:Description>
<rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreateDate>${iso}</xmp:CreateDate><xmp:ModifyDate>${iso}</xmp:ModifyDate><xmp:CreatorTool>FULLX</xmp:CreatorTool></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><pdf:Producer>FULLX</pdf:Producer></rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/" xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
<pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">
<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema><pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix>
<pdfaSchema:property><rdf:Seq>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentFileName</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>name of the embedded XML invoice file</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>DocumentType</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>INVOICE</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>Version</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The actual version of the Factur-X XML schema</pdfaProperty:description></rdf:li>
<rdf:li rdf:parseType="Resource"><pdfaProperty:name>ConformanceLevel</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType><pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>The conformance level of the embedded Factur-X data</pdfaProperty:description></rdf:li>
</rdf:Seq></pdfaSchema:property></rdf:li></rdf:Bag></pdfaExtension:schemas></rdf:Description>
<rdf:Description rdf:about="" xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#"><fx:DocumentType>INVOICE</fx:DocumentType><fx:DocumentFileName>factur-x.xml</fx:DocumentFileName><fx:Version>1.0</fx:Version><fx:ConformanceLevel>EN 16931</fx:ConformanceLevel></rdf:Description>
</rdf:RDF></x:xmpmeta>
<?xpacket end="w"?>`;
}
