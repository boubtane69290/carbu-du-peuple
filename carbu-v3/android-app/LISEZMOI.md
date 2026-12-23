# FULLX pour Android (Google Play)

Ce dossier contient l'application Android de FULLX, faite avec Capacitor.
C'est une coquille légère : elle ouvre le site en ligne (https://carbu-du-peuple.vercel.app).
Chaque mise à jour du site arrive donc dans l'application sans repasser par Google Play.

## Construire le fichier .aab

Le fichier est construit par GitHub, pas sur un ordinateur :
GitHub > onglet **Actions** > **Android (Google Play)** > **Run workflow**.
À la fin, le fichier `fullx.aab` se télécharge en bas de la page du travail (partie « Artifacts »).

La signature utilise 4 secrets GitHub (Settings > Secrets and variables > Actions) :
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
Sans ces secrets, le fichier est construit mais pas signé : Google Play le refusera.

La clé de signature reste chez le propriétaire. Elle n'est jamais dans ce dépôt.

## Réglages

- Identifiant : `fr.fullx.app` (ne jamais le changer après la première publication).
- Android 8 (API 26) au minimum ; cible API 37.
- Autorisations : internet, appareil photo (photos de tickets et de chantier), position (stations autour de moi, à la demande).
- Hors connexion : une petite page explique qu'il faut du réseau (`www/index.html`).
