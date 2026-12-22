// Comprend une question simple, sans IA : des débuts de mots par langue, le nom d'un véhicule ou d'une personne, une période.
// Rien n'est envoyé : tout se passe sur l'appareil.

const simple = (x: string) => x.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i").replace(/ł/g, "l").replace(/đ/g, "d").replace(/ø/g, "o").replace(/[’']/g, " ");
const mots = (x: string) => simple(x).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export type Sujet = "cout" | "litres" | "conso" | "tva" | "qui" | "libres" | "panne" | "echeances" | "aide_vehicule" | "aide_equipe" | "aide_plein" | "aide_panne" | "aide_comptable" | "donnees";
type Groupe = "comment" | "vehicule" | "membre" | "plein" | "comptable" | "cout" | "litres" | "conso" | "tva" | "qui" | "libres" | "panne" | "echeances" | "combien" | "dernier" | "mois" | "annee" | "donnees";

/** Débuts de mots, séparés par des espaces. Un « = » devant : le mot entier. */
const MOTS: Record<string, Record<Groupe, string>> = {
  fr: { comment: "comment ajout", vehicule: "vehicul voiture camion utilitaire fourgon auto", membre: "personn chauffeur conducteur salarie employe equipe quelqu membre invit", plein: "plein ticket =essence", comptable: "comptab excel export bilan pdf", cout: "cout depens pay prix =frais budget argent", litres: "litre kwh", conso: "consomm =conso", tva: "=tva", qui: "qui =ou conduit utilise position", libres: "dispo libre", panne: "panne casse probleme reparer repare =hs", echeances: "renouvel echeanc controle assurance entretien revision vidange expir bientot rappel", combien: "combien total", dernier: "dernier derniere passe precedent avant", mois: "=mois", annee: "annee =an annuel", donnees: "donnee prive prives privee confiden secur secret" },
  en: { comment: "how add", vehicule: "vehicle car cars truck van lorry", membre: "person people driver employee team someone member staff invit", plein: "fill refuel receipt ticket", comptable: "accountant accounting excel export report pdf", cout: "cost spen spent pay paid price expens budget money", litres: "litre liter gallon kwh", conso: "consum mpg economy", tva: "=vat =tax", qui: "who where driving using position", libres: "availab free", panne: "broke breakdown problem fault repair", echeances: "renew deadline inspection insurance maintenance service expir soon due reminder", combien: "much many total", dernier: "last previous", mois: "month", annee: "year annual", donnees: "data privat confiden secur" },
  es: { comment: "como anad agreg", vehicule: "vehicul coche carro camion furgon auto", membre: "persona conductor chofer emplead equipo alguien miembro invit", plein: "repost ticket recibo llen", comptable: "contab contable excel export balance pdf", cout: "cost cuest gast pag precio presupuesto dinero", litres: "litro kwh", conso: "consum", tva: "=iva", qui: "quien donde conduce usa", libres: "disponib libre", panne: "averia averiad rota roto problema repar", echeances: "renov vencim venc inspeccion itv seguro manten revision pronto", combien: "cuanto cuanta total", dernier: "pasado ultimo anterior", mois: "=mes", annee: "=ano anual", donnees: "dato privad confiden segur" },
  de: { comment: "=wie hinzufug", vehicule: "fahrzeug auto wagen lkw transporter", membre: "person fahrer mitarbeiter team jemand einlad", plein: "tankvorgang betank tanken beleg quittung tankfull", comptable: "buchhalt steuerberat excel export bericht pdf", cout: "kost ausgeb ausgab bezahl preis budget geld", litres: "liter kwh", conso: "verbrauch", tva: "mwst mehrwertsteuer vorsteuer umsatzsteuer", qui: "=wer =wo fahrt benutzt", libres: "verfugbar frei", panne: "panne defekt kaputt problem repar", echeances: "erneuer frist hauptuntersuchung versicherung wartung inspektion ablauf ablauft fallig bald", combien: "wieviel viel insgesamt gesamt", dernier: "letzt vorig", mois: "monat", annee: "jahr", donnees: "daten privat vertraulich sicher" },
  ar: { comment: "كيف اضاف اضيف", vehicule: "مركب سيار شاحن عرب", membre: "شخص سائق موظف فريق عضو دعو", plein: "تعبئ تذكر ايصال", comptable: "محاسب اكسل excel تصدير حصيل تقرير pdf", cout: "كلف تكلف تكاليف انفق صرف دفع سعر مصاريف ميزاني كم=", litres: "لتر ليتر kwh", conso: "استهلاك يستهلك", tva: "ضريب", qui: "من= اين يقود يستعمل يستخدم", libres: "متاح متوفر فارغ", panne: "عطل معطل مشكل اصلاح", echeances: "تجديد موعد مواعيد فحص تامين صيان ينتهي قريب", combien: "كم= مجموع", dernier: "ماضي سابق اخير", mois: "شهر", annee: "سنة عام=", donnees: "بيانات خاص سري امن" },
  it: { comment: "=come aggiung", vehicule: "veicol auto macchina camion furgon", membre: "persona autist conducent dipendent squadra qualcuno membro invit", plein: "pieno rifornim scontrino", comptable: "contabil commercialista excel esport bilancio pdf", cout: "cost spes pag prezzo budget denaro", litres: "litr kwh", conso: "consum", tva: "=iva", qui: "=chi dove guida usa", libres: "disponib liber", panne: "guast panne rott problem ripar", echeances: "rinnov scadenz scad revisione assicuraz manutenz tagliando presto", combien: "quanto quanti totale", dernier: "scorso ultimo precedente", mois: "=mese", annee: "anno annual", donnees: "=dati privat riservat sicur" },
  pt: { comment: "=como adicion acrescent", vehicule: "veicul carro camiao caminhao carrinha auto", membre: "pessoa condutor motorista empregad funcionar equipa alguem membro convid", plein: "abastec talao ticket recibo", comptable: "contabil excel export balanco pdf", cout: "cust gast pag preco orcamento dinheiro despesa", litres: "litro kwh", conso: "consum", tva: "=iva", qui: "quem onde conduz usa", libres: "disponiv livre", panne: "avari problema repar", echeances: "renov prazo venc inspec seguro manuten revisao breve", combien: "quanto quanta total", dernier: "passado ultimo anterior", mois: "=mes", annee: "=ano anual", donnees: "=dados privad confiden segur" },
  nl: { comment: "=hoe toevoeg", vehicule: "voertuig auto vrachtwagen bestelbus wagen", membre: "persoon persone bestuurder chauffeur medewerker werknemer team iemand uitnod", plein: "tankbeurt tanken bon getankt", comptable: "boekhoud excel export overzicht pdf", cout: "kost uitge uitgav betaal prijs budget geld", litres: "liter kwh", conso: "verbruik", tva: "=btw", qui: "=wie waar rijdt gebruikt", libres: "beschikbaar vrij", panne: "defect pech kapot probleem repar", echeances: "vernieuw vervald keuring verzekering onderhoud verloop verlopen binnenkort", combien: "hoeveel totaal", dernier: "vorig laatst afgelopen", mois: "maand", annee: "jaar", donnees: "gegevens data prive vertrouwelijk veilig" },
  tr: { comment: "nasil ekle", vehicule: "arac araba kamyon otomobil minibus", membre: "kisi surucu sofor calisan ekip personel uye davet", plein: "dolum yakit fis", comptable: "muhaseb excel rapor pdf", cout: "maliyet harca masraf ode fiyat butce para tuttu", litres: "litre kwh", conso: "tuketim tuket", tva: "kdv", qui: "=kim kimde nerede kullan", libres: "musait bos uygun", panne: "ariza bozuk sorun onar tamir", echeances: "yenile sure muayene sigorta bakim dolacak yakinda", combien: "=ne =kac toplam", dernier: "gecen onceki", mois: "=ay =ayi =ayin =ayda", annee: "=yil =yili =yilda yillik", donnees: "veri gizli guven ozel" },
  pl: { comment: "=jak doda", vehicule: "pojazd samochod auto ciezarow", membre: "osob kierowc pracowni zespol ktos zapros", plein: "tankowa paragon", comptable: "ksiegow excel eksport raport pdf", cout: "koszt wyda zapla cena budzet pieniadz", litres: "litr kwh", conso: "zuzyci zuzyw spalani", tva: "=vat", qui: "=kto gdzie jezdzi uzywa", libres: "dostepn woln", panne: "awari zepsut problem napraw", echeances: "odnow termin przeglad ubezpiecz wygas wkrotce serwis", combien: "=ile razem", dernier: "ostatni zeszl poprzedni ubiegl", mois: "miesiac miesiec", annee: "=rok =roku roczn", donnees: "=dane danych prywatn poufn bezpiecz" },
  ro: { comment: "=cum adaug", vehicule: "vehicul masin camion auto duba", membre: "persoan sofer angajat echipa cineva membr invit", plein: "alimentar =plin bon", comptable: "contab excel export bilant pdf", cout: "cost chelt plat pret buget bani", litres: "litr kwh", conso: "consum", tva: "=tva", qui: "=cine unde conduce folos", libres: "disponib liber", panne: "defect pana stricat problem repar", echeances: "reinnoi scaden itp asigurar intretin revizi expir curand", combien: "=cat =cati total", dernier: "trecut ultim anterior", mois: "=luna luni", annee: "=an anul anual", donnees: "=date datele privat confiden sigur" },
  hr: { comment: "kako doda", vehicule: "vozil auto kamion kombi", membre: "osob vozac zaposlen radnik tim netko clan pozv pozov", plein: "tocenj gorivo racun", comptable: "racunovod excel izvoz pregled pdf", cout: "kost trosk trosak potros placen cijen budzet novac", litres: "litr kwh", conso: "potrosnj", tva: "=pdv", qui: "=tko gdje vozi koristi", libres: "dostupn slobodn", panne: "kvar pokvaren problem popravak popravlja", echeances: "obnov rok tehnick osiguranj odrzavanj istek istjec uskoro", combien: "koliko ukupno", dernier: "prosl zadnj prethodn", mois: "mjesec", annee: "godin", donnees: "podac podat privatn povjerljiv sigurn" },
  sl: { comment: "kako doda", vehicule: "vozil avto tovornjak kombi", membre: "oseb voznik zaposlen delav ekip nekoga clan povabi", plein: "tocenj gorivo listek", comptable: "racunovod excel izvoz pregled pdf", cout: "stal strosk strosek porabili placa cen proracun denar", litres: "litr kwh", conso: "=poraba =porabe =porabi", tva: "=ddv", qui: "=kdo =kje vozi uporablja", libres: "razpolozlj =voljo prost na_voljo", panne: "okvar pokvarjen problem popravil", echeances: "obnov podaljsa rok tehnicn zavarovanj vzdrzevanj potece kmalu", combien: "koliko skupaj", dernier: "prejsnj zadnj pretekl", mois: "mesec", annee: "=leto =letu =leta letn letos", donnees: "podatk zasebn zaupn varn" },
  is: { comment: "hvernig bæta", vehicule: "okutæk bil farartæk vorubil", membre: "manneskj okumann okumað starfsm starfsf teymi einhver felag bjoð", plein: "afyllin kvittun tank", comptable: "bokara bokhald excel yfirlit pdf", cout: "kost eyd eyð borg verð kostnað peninga", litres: "litr kwh", conso: "eyðsla notkun", tva: "=vsk virðisauk", qui: "=hver hvar ekur notar", libres: "laus tiltæk", panne: "bila bilu vandamal viðgerð", echeances: "endurny skoðun trygging viðhald rennur bratt gildist", combien: "mikið mikil samtals", dernier: "siðast sidast fyrri", mois: "manuð", annee: "=ar =ari =arinu arið arleg", donnees: "gogn einka trunað orugg" },
};
// Mots composés ou collés : on cherche aussi à l'intérieur du mot.
const DEDANS = new Set(["de", "nl", "ar", "is"]);

const normes = new Map<string, Map<Groupe, { m: string; entier: boolean }[]>>();
function groupes(langue: string) {
  let g = normes.get(langue);
  if (!g) {
    g = new Map(Object.entries(MOTS[langue] ?? MOTS.fr).map(([k, v]) => [k as Groupe, v.split(" ").map((x) => ({ m: simple(x.replace("=", "")), entier: x.includes("=") }))]));
    normes.set(langue, g);
  }
  return g;
}

export interface Question {
  sujet: Sujet | null;
  annee: number;
  mois: number | null; // 1 à 12 ; null : toute l'année
  vehicules: string[]; // identifiants
  personne: string | null;
}

export function comprendre(texte: string, langue: string, locale: string, vehicules: { id: string; nom: string; plaque: string }[], personnes: string[], maintenant = new Date()): Question {
  const q = mots(texte);
  const g = groupes(langue);
  const touche = (w: string, x: { m: string; entier: boolean }) => (x.entier ? w === x.m || (langue === "ar" && w === `ال${x.m}`) : w.startsWith(x.m) || (DEDANS.has(langue) && x.m.length > 3 && w.includes(x.m)) || (langue === "ar" && w.includes(x.m)));

  // Le véhicule et la personne d'abord : leurs mots ne comptent plus ensuite.
  const tout = q.join("");
  const generique = (w: string) => g.get("vehicule")!.some((x) => touche(w, x));
  const points = vehicules.map((v) => {
    const plaque = mots(v.plaque).join("");
    if (plaque.length > 3 && tout.includes(plaque)) return 10;
    const morceau = q.some((w) => /\d/.test(w) && w.length >= 3 && !/^20\d\d$/.test(w) && plaque.includes(w)) ? 3 : 0;
    const entier = !mots(v.nom).every(generique) && ` ${q.join(" ")} `.includes(` ${mots(v.nom).join(" ")} `) ? 5 : 0; // « Renault T » plutôt que tous les Renault
    return morceau + entier + new Set(mots(v.nom).filter((w) => (w.length > 2 || /\d/.test(w)) && !generique(w) && q.includes(w))).size;
  });
  const mieux = Math.max(0, ...points);
  const trouves = mieux > 0 ? vehicules.filter((_, i) => points[i] === mieux) : [];
  const deVehicule = new Set(trouves.flatMap((v) => [...mots(v.nom), ...mots(v.plaque)]));
  const pts = personnes.map((p) => mots(p).filter((w) => w.length > 2 && q.includes(w) && !deVehicule.has(w)).length);
  const max = Math.max(0, ...pts);
  const personne = max > 0 ? personnes[pts.indexOf(max)] : null;
  const deNom = new Set([...deVehicule, ...mots(personne ?? "")]);
  const reste = q.filter((w) => !deNom.has(w));
  const a = (k: Groupe) => g.get(k)!.some((x) => reste.some((w) => touche(w, x)));

  // La période : un mois par son nom, « ce mois », « le mois dernier », une année. Sinon, l'année en cours.
  const cetteAnnee = maintenant.getFullYear();
  const ecrite = reste.find((w) => /^20\d\d$/.test(w));
  let annee = ecrite ? Number(ecrite) : cetteAnnee;
  let mois: number | null = null;
  const noms = Array.from({ length: 12 }, (_, i) => mots(new Date(2026, i, 15).toLocaleDateString(locale, { month: "long" }))[0] ?? "");
  let i = noms.findIndex((n) => n && reste.includes(n));
  if (i < 0) i = noms.findIndex((n) => n.length >= 5 && reste.some((w) => w.length >= n.length - 1 && w.slice(0, n.length > 5 ? 5 : 4) === n.slice(0, n.length > 5 ? 5 : 4)));
  if (i >= 0) {
    mois = i + 1;
    if (!ecrite && mois > maintenant.getMonth() + 1) annee--;
  } else if (a("mois")) {
    const d = new Date(cetteAnnee, maintenant.getMonth() - (a("dernier") ? 1 : 0), 15);
    annee = d.getFullYear();
    mois = d.getMonth() + 1;
  } else if (!ecrite && a("annee") && a("dernier")) annee--;

  const trouver = (): Sujet | null => {
    if (a("donnees")) return "donnees";
    if (a("comment")) {
      if (a("plein")) return "aide_plein";
      if (a("comptable")) return "aide_comptable";
      if (a("membre")) return "aide_equipe";
      if (a("panne")) return "aide_panne";
      if (a("vehicule")) return "aide_vehicule";
    }
    if (a("tva")) return "tva";
    if (a("conso")) return "conso";
    if (a("litres")) return "litres";
    if (a("cout")) return "cout";
    if (a("libres")) return "libres";
    if (a("panne")) return "panne";
    if (a("echeances")) return "echeances";
    if (a("comptable")) return "aide_comptable";
    if (a("combien") && (i >= 0 || a("mois") || a("annee"))) return "cout";
    if (a("qui") || trouves.length > 0 || personne) return "qui";
    return null;
  };
  return { sujet: trouver(), annee, mois, vehicules: trouves.map((v) => v.id), personne };
}
