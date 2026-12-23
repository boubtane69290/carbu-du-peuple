# Crée la clé de signature Android de FULLX sur VOTRE ordinateur, la donne à GitHub et lance la construction.
# Vous n'avez rien à taper : seulement accepter la connexion à GitHub dans le navigateur.
# La clé et son mot de passe restent sur votre ordinateur et dans les secrets GitHub, nulle part ailleurs.
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$depot = "boubtane69290/carbu-du-peuple"

function Fin($texte, $couleur = "Red") { Write-Host ""; Write-Host $texte -ForegroundColor $couleur; Read-Host "Appuyez sur Entrée pour fermer"; exit }

function Trouver($nom, $chemins) {
  $c = Get-Command $nom -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($m in $chemins) {
    $f = Get-ChildItem $m -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($f) { return $f.FullName }
  }
  return $null
}
$cheminsJava = @("$env:ProgramFiles\Eclipse Adoptium\*\bin\keytool.exe", "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe",
  "$env:ProgramFiles\Java\*\bin\keytool.exe", "$env:ProgramFiles\Microsoft\jdk*\bin\keytool.exe")
$cheminsGh = @("$env:ProgramFiles\GitHub CLI\gh.exe", "$env:LOCALAPPDATA\Programs\GitHub CLI\gh.exe")

function Installer($id, $nom, $chemins) {
  $x = Trouver $nom $chemins
  if ($x) { return $x }
  Write-Host "Installation de $id (gratuit)..." -ForegroundColor Yellow
  winget install --id $id -e --silent --accept-source-agreements --accept-package-agreements | Out-Null
  $x = Trouver $nom $chemins
  if (-not $x) { Fin "Je n'ai pas pu installer $id. Redémarrez le PC et relancez ce fichier." }
  return $x
}

Write-Host ""
Write-Host "=== FULLX : clé Android et construction pour Google Play ===" -ForegroundColor Cyan
$kt = Installer "EclipseAdoptium.Temurin.21.JDK" "keytool" $cheminsJava
$gh = Installer "GitHub.cli" "gh" $cheminsGh

# 1. La clé, créée une seule fois, avec un mot de passe tiré au hasard et noté à côté.
$dossier = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "FULLX-cle-android"
$fichier = Join-Path $dossier "fullx.jks"
$noteMdp = Join-Path $dossier "mot-de-passe.txt"
if (Test-Path $fichier) {
  if (-not (Test-Path $noteMdp)) { Fin "Une clé existe déjà sans son mot de passe noté. Prévenez Claude." }
  $mdp = (Get-Content $noteMdp -First 1).Trim()
  Write-Host "Clé déjà créée : je la réutilise." -ForegroundColor Green
} else {
  $o = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($o)
  $mdp = ([Convert]::ToBase64String($o) -replace '[^A-Za-z0-9]', '')
  New-Item -ItemType Directory -Force $dossier | Out-Null
  & $kt -genkeypair -keystore $fichier -storetype PKCS12 -alias fullx -keyalg RSA -keysize 2048 -validity 10000 `
    -storepass $mdp -keypass $mdp -dname "CN=FULLX, O=FULLX, C=FR" 2>$null | Out-Null
  if (-not (Test-Path $fichier)) { Fin "La clé n'a pas été créée." }
  Set-Content -Path $noteMdp -Value $mdp -Encoding ASCII
  Add-Content -Path $noteMdp -Value "Mot de passe de fullx.jks (alias : fullx). Gardez ce dossier, ne l'envoyez a personne." -Encoding ASCII
  Write-Host "Clé créée dans : $dossier" -ForegroundColor Green
}

# 2. Connexion à GitHub (une fois) : le navigateur s'ouvre, vous acceptez.
& $gh auth status 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "Connexion à GitHub : un code va s'afficher. Appuyez sur Entrée, le navigateur s'ouvre," -ForegroundColor Cyan
  Write-Host "collez le code (Ctrl+V), puis cliquez « Authorize github »." -ForegroundColor Cyan
  & $gh auth login --hostname github.com --git-protocol https --web --clipboard
  if ($LASTEXITCODE -ne 0) { Fin "La connexion à GitHub n'a pas abouti. Relancez ce fichier." }
}

# 3. Les 4 secrets, envoyés directement (chiffrés par GitHub).
$base64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($fichier))
$secrets = [ordered]@{ ANDROID_KEYSTORE_BASE64 = $base64; ANDROID_KEYSTORE_PASSWORD = $mdp; ANDROID_KEY_ALIAS = "fullx"; ANDROID_KEY_PASSWORD = $mdp }
foreach ($nom in $secrets.Keys) {
  & $gh secret set $nom -R $depot --body $secrets[$nom] | Out-Null
  if ($LASTEXITCODE -ne 0) { Fin "GitHub a refusé le secret $nom. Vérifiez que vous êtes connecté avec le compte boubtane69290." }
}
Write-Host "Les 4 secrets sont sur GitHub." -ForegroundColor Green
$mdp = $null; $base64 = $null

# 4. La construction du fichier pour Google Play.
& $gh workflow run android.yml -R $depot -f version=1.0
if ($LASTEXITCODE -ne 0) { Fin "La construction n'a pas pu être lancée. Dites-le à Claude, il la lancera." "Yellow" }
Fin "C'est fini. Dites « c'est fait » à Claude : il vérifie le fichier et vous dit où le télécharger." "Green"
