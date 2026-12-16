# Carbu du Peuple, version 3

Application web (Next.js, Tailwind CSS) : le carburant le moins cher, les bornes électriques et un Espace Pro pour les flottes.

## Mettre à jour le site
1. Ouvrez https://github.com/boubtane69290/carbu-du-peuple/upload/main
2. Glissez le dossier `carbu-v3` entier dans la page, attendez la fin, puis **Commit changes**.
3. Sur vercel.com, ouvrez le projet, **Settings**, **Build and Deployment**, **Root Directory** : écrivez `carbu-v3`, puis **Save**.
4. Onglet **Deployments**, trois points à côté du premier, **Redeploy**.

## Ouvrir l'Espace Pro
Sans cette étape, l'Espace Pro affiche seulement une page de présentation. Le reste fonctionne.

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
