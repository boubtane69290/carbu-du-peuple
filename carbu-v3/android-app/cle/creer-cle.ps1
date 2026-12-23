# Crée la clé de signature Android de FULLX sur VOTRE ordinateur et vous guide pour la donner à GitHub.
# La clé et le mot de passe ne quittent jamais votre ordinateur, sauf vers les secrets GitHub que vous collez vous-même.
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Trouver-Keytool {
  $c = Get-Command keytool -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  $chemins = @(
    "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe",
    "$env:ProgramFiles\Eclipse Adoptium\*\bin\keytool.exe",
    "$env:ProgramFiles\Java\*\bin\keytool.exe",
    "$env:ProgramFiles\Microsoft\jdk*\bin\keytool.exe"
  )
  foreach ($m in $chemins) {
    $f = Get-ChildItem $m -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($f) { return $f.FullName }
  }
  return $null
}

Write-Host ""
Write-Host "=== Clé de signature Android de FULLX ===" -ForegroundColor Cyan
$dossier = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "FULLX-cle-android"
$fichier = Join-Path $dossier "fullx.jks"
if (Test-Path $fichier) {
  Write-Host "Une clé existe déjà : $fichier" -ForegroundColor Yellow
  Write-Host "Je ne la remplace pas. Si vous voulez la redonner à GitHub, relancez avec -Envoyer." -ForegroundColor Yellow
  if ($args -notcontains "-Envoyer") { Read-Host "Appuyez sur Entrée pour fermer"; exit }
} else {
  $kt = Trouver-Keytool
  if (-not $kt) {
    Write-Host "Java n'est pas installé. Je l'installe (gratuit, Eclipse Temurin)..." -ForegroundColor Yellow
    winget install --id EclipseAdoptium.Temurin.21.JDK -e --accept-source-agreements --accept-package-agreements
    $kt = Trouver-Keytool
    if (-not $kt) { Write-Host "Java n'a pas pu être installé. Installez Android Studio puis relancez ce fichier." -ForegroundColor Red; Read-Host "Entrée pour fermer"; exit 1 }
  }

  do {
    $s1 = Read-Host "Choisissez un mot de passe (8 caractères minimum)" -AsSecureString
    $s2 = Read-Host "Retapez-le" -AsSecureString
    $p1 = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s1))
    $p2 = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s2))
    if ($p1 -ne $p2) { Write-Host "Les deux ne sont pas pareils. Recommencez." -ForegroundColor Red }
    elseif ($p1.Length -lt 8) { Write-Host "Trop court. Recommencez." -ForegroundColor Red }
  } until ($p1 -eq $p2 -and $p1.Length -ge 8)

  New-Item -ItemType Directory -Force $dossier | Out-Null
  & $kt -genkeypair -keystore $fichier -storetype PKCS12 -alias fullx -keyalg RSA -keysize 2048 -validity 10000 `
    -storepass $p1 -keypass $p1 -dname "CN=FULLX, O=FULLX, C=FR" | Out-Null
  if (-not (Test-Path $fichier)) { Write-Host "La clé n'a pas été créée." -ForegroundColor Red; Read-Host "Entrée pour fermer"; exit 1 }
  Write-Host ""
  Write-Host "Clé créée : $fichier" -ForegroundColor Green
  Write-Host "GARDEZ ce fichier et ce mot de passe (copie sur une clé USB par exemple). Ne les envoyez à personne." -ForegroundColor Green
}

if (-not $p1) {
  $s1 = Read-Host "Mot de passe de la clé" -AsSecureString
  $p1 = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s1))
}

# Les 4 secrets à coller dans GitHub, un par un.
$secrets = @(
  @{ nom = "ANDROID_KEYSTORE_BASE64"; valeur = [Convert]::ToBase64String([IO.File]::ReadAllBytes($fichier)) },
  @{ nom = "ANDROID_KEYSTORE_PASSWORD"; valeur = $p1 },
  @{ nom = "ANDROID_KEY_ALIAS"; valeur = "fullx" },
  @{ nom = "ANDROID_KEY_PASSWORD"; valeur = $p1 }
)
$page = "https://github.com/boubtane69290/carbu-du-peuple/settings/secrets/actions/new"
Write-Host ""
Write-Host "Maintenant, 4 secrets à ajouter dans GitHub. Pour chacun :" -ForegroundColor Cyan
Write-Host "  la page GitHub s'ouvre, le NOM et la VALEUR sont mis tour à tour dans le presse-papiers (Ctrl+V)."
$n = 0
foreach ($s in $secrets) {
  $n++
  Start-Process $page
  Set-Clipboard -Value $s.nom
  Write-Host ""
  Write-Host "Secret $n sur 4" -ForegroundColor Cyan
  Read-Host "  1) Dans « Name », faites Ctrl+V (c'est $($s.nom)), puis Entrée ici"
  Set-Clipboard -Value $s.valeur
  Read-Host "  2) Dans « Secret », faites Ctrl+V, cliquez « Add secret », puis Entrée ici"
}
Set-Clipboard -Value " "
$p1 = $null
Write-Host ""
Write-Host "C'est fini. Dites-le à Claude : il lancera la construction du fichier pour Google Play." -ForegroundColor Green
Read-Host "Appuyez sur Entrée pour fermer"
