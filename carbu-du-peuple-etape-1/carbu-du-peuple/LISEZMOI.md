# Carbu du Peuple

Application web (Next.js, Tailwind CSS) : le carburant le moins cher autour de vous, avec les prix officiels.

## Mettre en ligne
1. Sur github.com : bouton **+**, puis **New repository**. Nom : `carbu-du-peuple`. Cochez **Private**, puis **Create repository**.
2. Cliquez sur **uploading an existing file**.
3. Ouvrez le dossier `carbu-du-peuple` sur votre ordinateur, sélectionnez **tout son contenu** et glissez-le dans la page. Puis **Commit changes**.
4. Sur vercel.com : **Add New**, **Project**, choisissez `carbu-du-peuple`, **Import**, puis **Deploy**. Ne changez aucun réglage.

## Ce que vous pouvez modifier
Sur GitHub, ouvrez le fichier, cliquez sur le crayon, modifiez entre les guillemets, puis **Commit changes**. Le site se met à jour tout seul.

- `data/config.json` : nom de l'application, votre nom (`editeur`), votre adresse `email`.
  Si vous changez le nom, changez-le aussi dans `public/manifest.json`.
- `data/annonces.json` : les publicités.
  - `actif` : `true` pour afficher, `false` pour cacher.
  - `titre`, `texte`, `lien` : ce que voit l'utilisateur et la page ouverte (commencez par `https://`).
  - `image` : image carrée à déposer dans `public/annonces/`, par exemple `/annonces/garage.jpg`.
  - `toutesLes` : 4 = une publicité toutes les 4 stations.

## Mettre à jour un site déjà en ligne
Sur GitHub, ouvrez `carbu-du-peuple`, cliquez sur **Add file**, **Upload files**, glissez tout le contenu du nouveau dossier, puis **Commit changes**.

## Pour un développeur
`npm install`, `npm run dev`. API : `/api/stations?lat=&lng=` ou `?cp=` ou `?ids=`, avec `carburant`, `rayon`, `limite`.
`next.config.ts` ignore les erreurs de typage à la compilation ; à retirer une fois le projet installé et vérifié.
