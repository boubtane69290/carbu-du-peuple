# Dossier Google Play et App Store

À utiliser quand le site est en ligne et testé. Remplacez `ADRESSE` par l'adresse de votre site.

## Textes à copier

**Nom** (30 caractères maximum) : FULLX : prix essence

**Sous-titre Apple** (30 maximum) : Gazole moins cher près de vous

**Description courte Google** (80 maximum) : Le carburant le moins cher autour de vous, avec l'économie réelle, détour déduit

**Description longue**

Trouvez où faire le plein sans perdre votre gain en route.

FULLX compare les prix des stations autour de vous et calcule ce que vous gagnez vraiment sur un plein, une fois retiré le carburant brûlé pour le détour.

- Gazole, SP95, SP95-E10, E85, SP98 et GPL
- Stations les moins chères sur votre trajet
- Recherche par position, ville ou code postal
- Économie calculée selon votre réservoir et votre consommation
- Itinéraire avec Waze ou Google Maps
- Nom de l'enseigne de chaque station
- Stations favorites
- Carnet de pleins avec dépenses et consommation moyenne
- Sans compte pour la recherche

Source des prix : https://www.prix-carburants.gouv.fr/ (données publiques, Licence Ouverte 2.0). Autres pays : MITECO (Espagne), MIMIT (Italie), E-Control (Autriche), Tankerkönig (Allemagne), Régie de l'énergie du Québec, CNE (Mexique). Moyennes : Commission européenne, par fuel-prices.eu, et EIA (États-Unis). Lieux : TomTom, OpenStreetMap. Noms d'enseignes : Chiffrex, d'après OpenStreetMap (ODbL). FULLX est une application indépendante. Elle n'est ni éditée ni approuvée par l'administration française. Le prix affiché à la pompe fait foi.

**Mots-clés Apple** (100 maximum) : essence,gasoil,diesel,station,sp95,e10,e85,sp98,gpl,pompe,plein,économie,route,voiture

**Catégorie** : Cartes et navigation (Google), Navigation ou Utilitaires (Apple)

**Politique de confidentialité** : ADRESSE/confidentialite

**Assistance** : ADRESSE/mentions-legales

## Réponses aux questionnaires

| Question | Réponse |
|---|---|
| Position collectée ? | Oui, **précise** (arrondie à 100 m, ce qui reste « précis » pour Google et Apple), avec accord, jamais en arrière-plan |
| Pourquoi ? | Fonctionnement de l'application uniquement |
| Liée à l'identité, ou utilisée pour le suivi ? | Non |
| Données chiffrées pendant l'envoi ? | Oui (https) |
| Suppression des données ? | Oui : onglet Infos, « Effacer mes données ». Espace Pro : dernier onglet, « Supprimer mon compte » |
| Contenu créé par les utilisateurs ? | Oui, si les signalements sont ouverts : choix fermés et prix seulement, aucun texte, aucune photo, anonymes. Retrait sur demande par email |
| Identifiant de l'appareil ? | Un numéro au hasard, gardé sous forme d'empreinte, contre les abus |
| Compte obligatoire ? | Non pour la recherche, oui pour l'Espace Pro |
| Espace Pro ouvert ? | Si oui, déclarez aussi : nom, email, téléphone, messages, dépenses de carburant |
| Contient des publicités ? | **Oui**, dès qu'une bannière est active |
| Information gouvernementale ? | L'application utilise des données publiques, avec source et mention d'indépendance ; elle ne représente pas l'État |
| Public visé | 18 ans et plus (conducteurs) |

Texte de la demande de position (iPhone) : « Votre position sert à trouver les stations les moins chères autour de vous. »

## Avant d'envoyer l'application
- [ ] `data/config.json` contient votre nom et votre email
- [ ] La bannière « Votre publicité ici » est cachée (`"actif": false`) : Apple refuse les contenus provisoires
- [ ] Les prix correspondent à ceux de prix-carburants.gouv.fr pour 3 stations
- [ ] Aucune application ni marque ne porte déjà le même nom (Google Play, App Store, data.inpi.fr)
- [ ] Captures d'écran prises sur un vrai téléphone, avec de vrais prix

## Reste à fabriquer
Les paquets Android et iPhone. Ils ont besoin de l'adresse définitive du site et de vos comptes Google et Apple.
Pour l'iPhone, prévoir une vraie fonction de téléphone en plus, comme l'alerte de baisse de prix : Apple refuse les simples sites emballés.

Icône en 1024 x 1024 : `public/icons/app-store-1024.png`
