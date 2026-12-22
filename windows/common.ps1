# Fonctions communes aux scripts d'installation Windows d'Octopus (PowerShell 5.1 ou plus récent).

# Chemin avec la casse exacte du disque (C:\Octopus et non C:\octopus).
# Windows ignore la casse, mais pas la compilation : avec « cd C:\octopus », webpack voit deux chemins
# différents pour les mêmes fichiers, charge React deux fois et échoue
# (« Cannot read properties of null (reading 'useContext') »).
function Get-CanonicalPath([string]$Path) {
    $full = [System.IO.Path]::GetFullPath($Path).TrimEnd('\')
    $drive = [System.IO.Path]::GetPathRoot($full)
    $result = $drive.ToUpperInvariant()
    foreach ($part in $full.Substring($drive.Length).Split([char[]]@('\', '/'), [System.StringSplitOptions]::RemoveEmptyEntries)) {
        $match = Get-ChildItem -LiteralPath $result -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -ieq $part } | Select-Object -First 1
        if (-not $match) { return $full }
        $result = Join-Path $result $match.Name
    }
    return $result
}

$Root = Get-CanonicalPath (Split-Path -Parent $PSScriptRoot)
$ConfigFile = Join-Path $PSScriptRoot "octopus.env"
$AppDir = Join-Path $Root ".next\standalone"
$LogDir = Join-Path $Root "logs"
$TaskName = "Octopus"
$BackupTaskName = "Octopus - sauvegarde"

function Write-Step([string]$Text) { Write-Host ""; Write-Host "==> $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text) { Write-Host "    OK : $Text" -ForegroundColor Green }
function Write-Warn([string]$Text) { Write-Host "    ATTENTION : $Text" -ForegroundColor Yellow }

# Lance un programme externe et arrête le script s'il échoue.
function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments, [string]$What)
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Échec : $What (code $LASTEXITCODE)." }
}

function New-RandomPassword([int]$Length = 24) {
    $chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    $bytes = New-Object byte[] $Length
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

function ConvertTo-PlainText([System.Security.SecureString]$Secure) {
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

# Dossier bin de PostgreSQL (la version la plus récente installée).
function Find-PgBin {
    $candidates = @()
    foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
        if ($base -and (Test-Path (Join-Path $base "PostgreSQL"))) {
            $candidates += Get-ChildItem (Join-Path $base "PostgreSQL") -Directory |
                Where-Object { Test-Path (Join-Path $_.FullName "bin\psql.exe") }
        }
    }
    if ($candidates.Count -eq 0) { return $null }
    $best = $candidates | Sort-Object { [double]($_.Name -replace "[^0-9.]", "") } -Descending | Select-Object -First 1
    return (Join-Path $best.FullName "bin")
}

# Lit windows\octopus.env (CLE=valeur) et place les valeurs dans l'environnement du processus.
function Import-OctopusConfig {
    if (-not (Test-Path $ConfigFile)) { throw "Fichier de configuration introuvable : $ConfigFile. Lancez d'abord install.ps1." }
    foreach ($line in Get-Content -Path $ConfigFile -Encoding UTF8) {
        $l = $line.Trim()
        if ($l -eq "" -or $l.StartsWith("#")) { continue }
        $i = $l.IndexOf("=")
        if ($i -lt 1) { continue }
        Set-Item -Path ("env:" + $l.Substring(0, $i).Trim()) -Value $l.Substring($i + 1).Trim()
    }
}

function Get-ConfigValue([string]$Key) {
    if (-not (Test-Path $ConfigFile)) { return $null }
    foreach ($line in Get-Content -Path $ConfigFile -Encoding UTF8) {
        if ($line -match "^\s*$([regex]::Escape($Key))\s*=(.*)$") { return $Matches[1].Trim() }
    }
    return $null
}

# Décompose DATABASE_URL (postgres://utilisateur:motdepasse@hote:port/base).
function Get-DbParts {
    if ($env:DATABASE_URL -notmatch "^postgres(?:ql)?://([^:]+):([^@]+)@([^:/]+):(\d+)/([^?]+)") { throw "DATABASE_URL invalide dans $ConfigFile." }
    return @{ User = $Matches[1]; Password = [uri]::UnescapeDataString($Matches[2]); Host = $Matches[3]; Port = $Matches[4]; Name = $Matches[5] }
}

# Arrête Octopus : la tâche planifiée et le processus Node qu'elle a lancé (PID noté par run.ps1).
function Stop-Octopus {
    if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
        Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    }
    $pidFile = Join-Path $LogDir "octopus.pid"
    if (Test-Path $pidFile) {
        $nodePid = [int](Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
        $proc = Get-Process -Id $nodePid -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -eq "node") { Stop-Process -Id $nodePid -Force -ErrorAction SilentlyContinue }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 2
}

function Start-Octopus { Start-ScheduledTask -TaskName $TaskName }

# Attend que /api/health réponde (base de données jointe).
function Wait-Healthy([int]$Port, [int]$Seconds = 90) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri "http://localhost:$Port/api/health"
            if ($r.StatusCode -eq 200) { return $true }
        } catch { Start-Sleep -Seconds 3 }
    }
    return $false
}

# Compilation : dépendances, build Next.js en mode autonome, copie des fichiers statiques.
# Supprime les fichiers de code retirés d'une version à l'autre : décompresser une mise à jour par-dessus
# l'ancien dossier ajoute et remplace des fichiers, mais n'efface jamais ceux qui ont disparu.
# windows\fichiers.txt (fourni dans chaque archive) liste tous les fichiers de la version ; dans les dossiers
# de code ci-dessous, tout fichier absent de cette liste est supprimé. Les réglages, journaux, sauvegardes,
# node_modules et .next ne sont jamais touchés.
function Remove-ObsoleteFiles {
    $manifest = Join-Path $Root "windows\fichiers.txt"
    if (-not (Test-Path -LiteralPath $manifest)) { return }
    $known = New-Object 'System.Collections.Generic.HashSet[string]' ([System.StringComparer]::OrdinalIgnoreCase)
    foreach ($line in [System.IO.File]::ReadAllLines($manifest)) {
        $l = $line.Trim()
        if ($l) { [void]$known.Add($l.Replace('/', [System.IO.Path]::DirectorySeparatorChar)) }
    }
    $removed = 0
    foreach ($dir in @("app", "components", "lib", "db", "scripts", "tests", "public")) {
        $base = Join-Path $Root $dir
        if (-not (Test-Path -LiteralPath $base)) { continue }
        foreach ($f in Get-ChildItem -LiteralPath $base -Recurse -File -Force) {
            $rel = $f.FullName.Substring($Root.Length).TrimStart([System.IO.Path]::DirectorySeparatorChar)
            if (-not $known.Contains($rel)) {
                Remove-Item -LiteralPath $f.FullName -Force
                $removed++
            }
        }
        # Dossiers devenus vides (du plus profond au plus haut).
        Get-ChildItem -LiteralPath $base -Recurse -Directory -Force | Sort-Object { $_.FullName.Length } -Descending | ForEach-Object {
            if (-not (Get-ChildItem -LiteralPath $_.FullName -Force)) { Remove-Item -LiteralPath $_.FullName -Force }
        }
    }
    if ($removed -gt 0) { Write-Ok "$removed fichier(s) d'une version précédente supprimé(s)" }
}

function Build-Octopus {
    Push-Location -LiteralPath $Root
    $savedCwd = [System.Environment]::CurrentDirectory
    [System.Environment]::CurrentDirectory = $Root
    # NODE_ENV=production (lu dans octopus.env) ferait ignorer à npm les outils de compilation
    # (Tailwind, TypeScript…) : on le retire le temps de l'installation et de la compilation.
    $savedNodeEnv = $env:NODE_ENV
    Remove-Item env:NODE_ENV -ErrorAction SilentlyContinue
    Remove-Item env:npm_config_production -ErrorAction SilentlyContinue
    Remove-Item env:npm_config_omit -ErrorAction SilentlyContinue
    try {
        Remove-ObsoleteFiles
        $env:NEXT_TELEMETRY_DISABLED = "1"
        $env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1"
        Invoke-Checked "npm.cmd" @("ci", "--include=dev", "--include=optional", "--no-audit", "--no-fund") "installation des dépendances (npm ci)"
        if (-not (Test-Path (Join-Path $Root "node_modules\@tailwindcss\postcss\package.json"))) {
            $omit = "$(& npm.cmd config get omit)".Trim()
            throw "Les outils de compilation n'ont pas été installés (node_modules\@tailwindcss\postcss absent). Réglage npm « omit » actuel : [$omit]. Corrigez avec : npm config delete omit ; npm config delete production ; puis relancez ce script."
        }
        Write-Ok "Dépendances installées"
        # Compilation toujours repartie de zéro : un ancien dossier .next (autre casse, version précédente) peut la perturber.
        $nextDir = Join-Path $Root ".next"
        if (Test-Path $nextDir) { Remove-Item -Recurse -Force $nextDir }
        # Sous Windows, Turbopack (compilateur par défaut de Next.js 16) ne trouve pas toujours les modules PostCSS :
        # on compile avec webpack, plus lent mais fiable.
        Invoke-Checked "npm.cmd" @("run", "build:webpack") "compilation d'Octopus (npm run build:webpack)"
        $staticDest = Join-Path $AppDir ".next\static"
        if (Test-Path $staticDest) { Remove-Item -Recurse -Force $staticDest }
        Copy-Item -Recurse -Force (Join-Path $Root ".next\static") $staticDest
        $publicDest = Join-Path $AppDir "public"
        if (Test-Path $publicDest) { Remove-Item -Recurse -Force $publicDest }
        Copy-Item -Recurse -Force (Join-Path $Root "public") $publicDest
    } finally {
        if ($savedNodeEnv) { $env:NODE_ENV = $savedNodeEnv }
        [System.Environment]::CurrentDirectory = $savedCwd
        Pop-Location
    }
}

function Invoke-Migrations {
    Push-Location $Root
    try { Invoke-Checked $env:NODE_EXE @((Join-Path $Root "scripts\migrate.mjs")) "mise à jour de la base de données" }
    finally { Pop-Location }
}
