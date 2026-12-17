# FULLX, version 9

Application web (Next.js, Tailwind CSS) : le carburant le moins cher, les bornes électriques et un Espace Pro pour les flottes.

## Mettre à jour le site
GitHub accepte 100 fichiers à la fois. La version est donc livrée en deux dossiers.
1. Ouvrez https://github.com/boubtane69290/carbu-du-peuple/upload/main
2. Glissez le dossier `carbu-v3` qui est dans `ENVOI-1`, attendez la fin, puis **Commit changes**. Le site ne change pas encore.
3. Ouvrez de nouveau la même adresse et faites pareil avec le dossier `carbu-v3` qui est dans `ENVOI-2`.
4. Le site se met à jour tout seul en 2 minutes environ.

## Ouvrir l'Espace Pro et les signalements des conducteurs
Une seule installation ouvre les deux. Sans elle, l'Espace Pro affiche une page de présentation, et le bouton **Signaler** ouvre un email. Le reste fonctionne.

1. Sur https://supabase.com, créez un compte puis un projet. Région : Europe (Paris si elle est proposée). Gardez le mot de passe de la base pour vous.
2. Sur GitHub, ouvrez `carbu-v3/supabase/base-de-donnees.sql` et cliquez sur **Copy raw file**.
3. Dans Supabase, **SQL Editor** : collez, puis **Run**. Le message attendu est « Success ».
4. **Authentication**, **URL Configuration** : Site URL = `https://carbu-du-peuple.vercel.app/pro`. Ajoutez la même adresse dans Redirect URLs.
5. **Authentication**, **Sign In / Providers**, **Email** : désactivez **Confirm email**, pour les essais seulement.
6. Dans les réglages des clés (**API Keys**), copiez l'adresse du projet et la clé **publishable**. Ne copiez jamais la clé **secret**.
7. Dans Vercel, **Settings**, **Environment Variables**, ajoutez deux lignes :
   - `NEXT_PUBLIC_SUPABASE_URL` : l'adresse du projet
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` : la clé publishable
8. **Deployments**, **Redeploy**.

Avant d'ouvrir à de vraies entreprises : brancher un service d'envoi d'emails dans Supabase puis réactiver **Confirm email**, prendre
les offres payantes de Vercel et de Supabase, et faire relire les conditions et le contrat de sous-traitance des données par un juriste.

## Activer les trajets dans le monde entier (TomTom)
Sans cette clé, les trajets marchent en France. Ailleurs, l'application propose Google Maps. Les stations et les bornes des autres
pays viennent alors d'un serveur gratuit d'OpenStreetMap, qui tombe parfois en panne.
1. Créez un compte gratuit sur https://developer.tomtom.com, à votre nom.
2. Copiez la clé (API Key) de votre compte. Ne la montrez à personne.
3. Dans Vercel, **Settings**, **Environment Variables** : nom `TOMTOM_CLE`, valeur : la clé.
4. **Deployments**, **Redeploy**.

La clé gratuite est limitée à un nombre de demandes par jour. Au-delà, l'application repasse sur Google Maps.

## Activer l'Allemagne
1. Demandez une clé gratuite, à votre nom, sur https://onboarding.tankerkoenig.de
2. Dans Vercel, **Settings**, **Environment Variables** : nom `TANKERKOENIG_CLE`, valeur : la clé reçue. Ne la montrez à personne.
3. **Deployments**, **Redeploy**.

## Nouveautés de la version 9
- **Accueil :** trois grands boutons. Le reste est dans « Toutes les options ».
- **Rappels constructeurs :** base officielle RappelConso, lue par `/api/rappels`. Marques : `lib/marques.ts`. Une fiche trouvée n'est jamais une preuve : seul le constructeur confirme, avec le numéro VIN.
- **Pages par ville :** `/prix-carburant/lyon`, et ainsi de suite. Liste des villes : `lib/villes.ts`. Les prix sont relus au plus une fois par heure. Google met plusieurs semaines à afficher de nouvelles pages. Pour l'aider : https://search.google.com/search-console, puis donnez l'adresse `/sitemap.xml`.
- **Vous avez économisé :** (prix moyen des stations trouvées - prix payé) x litres - détour. Seuls les pleins notés depuis une station comptent, et un mauvais plein est retiré du total. Calcul : `lib/economies.ts`.
- **Où est garée ma voiture :** gardé sur le téléphone seulement.
- Si l'adresse du site change, changez `site` dans `data/config.json`.

## Nouveautés de la version 8
- **Ma voiture :** consommation estimée, entretien, garages proches. Grille et intervalles : `lib/auto.ts`.
- **Urgence :** numéros par pays dans `lib/urgences.ts`. N'en ajoutez pas sans source officielle. Sans numéro vérifié, l'application propose le 112 et le dit.
- **Simulateur Pro :** hypothèses dans `lib/economies-pro.ts`. Tant que les comptes Pro sont fermés, le bouton « Tester » ouvre un email.

## Nouveautés de la version 7
- **Ruptures :** l'application lit maintenant le fichier de l'État qui contient les ruptures. Elle les affiche, avec la part des stations touchées par département. Une rupture déclarée depuis plus de 60 jours est ignorée : le carburant n'est plus vendu.
- **Signalements :** rupture, station fermée, prix, AdBlue, carte acceptée. Sans compte ni texte libre. Une voix par téléphone, 20 envois par heure au plus. À partir de 2 avis d'accord, la station passe en bas de la liste.
  Pour effacer les signalements d'une station, dans Supabase, **SQL Editor** : `delete from carbu.signalements where station = 'NUMERO';`
- **Ouvert maintenant :** France, Espagne, Autriche, Allemagne. Environ la moitié des stations françaises sans automate ne donnent pas leurs horaires.
- **AdBlue et cartes pro :** l'État ne les publie pas. Elles viennent d'OpenStreetMap et manquent pour beaucoup de stations.
- **Frontière :** à moins de 40 km de l'Espagne, de l'Italie, de la Belgique, du Luxembourg, de la Suisse ou de l'Allemagne. Prix par station en Espagne et en Italie, prix maximum officiel en Belgique, moyenne de la semaine ailleurs.
- **Meilleur jour :** calculé sur 28 jours, dans « Prix sur 30 jours ». Il ne s'affiche que si la différence est nette chaque semaine.
- **Lecture des tickets :** faite sur le téléphone, gratuite. Les chiffres sont toujours à vérifier.
- **Dépenses, budget et sauvegarde :** tout reste sur le téléphone.

## Gagner de l'argent plus tard
Avant la première publicité, commission ou facture, prenez l'offre payante de Vercel : l'offre gratuite interdit l'usage commercial.
- **Abonnement Espace Pro :** commencez par quelques entreprises en essai gratuit.
- **Partenaires (cartes carburant, assurance) :** mettez leur lien dans `data/annonces.json`. Il s'affiche avec la mention « Sponsorisé ».
- **Google AdSense :** il faut ajouter une demande d'accord pour les cookies et modifier la page de confidentialité.

## Options de la version 6
- **Carte :** fonds de l'IGN en France, d'OpenStreetMap ailleurs. Sans clé. Si l'application a beaucoup de visiteurs à l'étranger, il faudra un fournisseur de cartes.
- **Alerte prix :** elle porte sur les stations favorites. Elle s'affiche à l'ouverture. Application fermée, elle ne marche que sur Android avec Chrome, une fois FULLX installée, et c'est Chrome qui choisit quand vérifier.
- **Prix sur 30 jours et services des stations :** France seulement.
- **Photo des tickets :** Espace Pro. Si la base est déjà installée, exécutez de nouveau `supabase/base-de-donnees.sql` dans Supabase. Rien n'est effacé.

## Langues et pays
- Textes : `lib/textes/`. À gauche le français, à droite la traduction.
- Prix de chaque station : France, Espagne, Italie, Autriche, Allemagne (avec la clé), Québec, Mexique.
- Prix moyen de la semaine : les autres pays de l'Union européenne, la Suisse, le Royaume-Uni, la Norvège, les États-Unis.
- Autres pays : stations et bornes proches, sans prix. L'application le dit clairement.
- Pays : `lib/pays.ts` et `lib/etranger.ts`. Monde : `lib/monde.ts`. Tendance : `lib/tendance.ts`.

## Ce que vous pouvez modifier
Sur GitHub, ouvrez le fichier, cliquez sur le crayon, modifiez entre les guillemets, puis **Commit changes**. Le site se met à jour tout seul.

- `data/config.json` : nom de l'application, votre nom (`editeur`), votre adresse `email`.
  Si vous changez le nom, changez-le aussi dans `public/manifest.json`.
- `data/annonces.json` : les publicités.
  - `actif` : `true` pour afficher, `false` pour cacher.
  - `titre`, `texte`, `lien` : ce que voit l'utilisateur et la page ouverte (commencez par `https://`).
  - `image` : image carrée à déposer dans `public/annonces/`, par exemple `/annonces/garage.jpg`.
  - `toutesLes` : 4 = une publicité toutes les 4 stations.

## Pour un développeur
`npm install`, `npm run dev`. API : `/api/stations?lat=&lng=` ou `?cp=` ou `?ids=`, avec `carburant`, `rayon`, `limite`. `/api/trajet` et `/api/bornes` : exemples en tête de fichier.
Toutes les règles de l'Espace Pro sont dans `supabase/base-de-donnees.sql`.
`next.config.ts` ignore les erreurs de typage à la compilation ; à retirer une fois le projet installé et vérifié.
