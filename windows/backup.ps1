# Sauvegarde de la base Octopus (pg_dump, format compressé). Lancée chaque nuit à 2 h par la tâche
# « Octopus - sauvegarde ». Lancement manuel possible : clic droit > Exécuter avec PowerShell (en administrateur).

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Import-OctopusConfig
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$journal = Join-Path $LogDir "sauvegardes.log"
$debut = Get-Date

# Trace le résultat dans la base (écran « Tâches planifiées » d'Octopus). Un échec de trace n'empêche jamais la sauvegarde.
function Write-BackupTrace([bool]$Ok, [string]$Summary, $Db) {
    if (-not $Db) { return }
    try {
        $details = (@{ source = "tâche Windows"; summary = $Summary } | ConvertTo-Json -Compress).Replace("'", "''")
        $start = $debut.ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        $okSql = if ($Ok) { "true" } else { "false" }
        $sql = "insert into job_runs (job, started_at, finished_at, ok, details) values ('backup', '$start', now(), $okSql, '$details'::jsonb);"
        $tmp = Join-Path $env:TEMP ("octopus_trace_{0}.sql" -f [guid]::NewGuid())
        [System.IO.File]::WriteAllText($tmp, $sql, (New-Object System.Text.UTF8Encoding $false))
        $env:PGPASSWORD = $Db.Password
        $env:PGCLIENTENCODING = "UTF8"
        & (Join-Path $env:PG_BIN "psql.exe") -h $Db.Host -p $Db.Port -U $Db.User -d $Db.Name -q -v ON_ERROR_STOP=1 -f $tmp | Out-Null
        Remove-Item $tmp -Force -ErrorAction SilentlyContinue
    } catch {
        Add-Content -Path $journal -Value "$(Get-Date -Format s) (trace en base impossible : $($_.Exception.Message))"
    }
}

$db = $null
try {
    $db = Get-DbParts
    $dir = $env:BACKUP_DIR
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $file = Join-Path $dir ("octopus_{0}.dump" -f (Get-Date -Format "yyyy-MM-dd_HHmm"))
    $env:PGPASSWORD = $db.Password
    Invoke-Checked (Join-Path $env:PG_BIN "pg_dump.exe") @("-h", $db.Host, "-p", $db.Port, "-U", $db.User, "-Fc", "-f", $file, $db.Name) "sauvegarde pg_dump"
    $size = [math]::Round((Get-Item $file).Length / 1MB, 1)

    # Conservation : on supprime les sauvegardes et les journaux plus anciens que BACKUP_KEEP_DAYS jours.
    $keep = 30
    if ($env:BACKUP_KEEP_DAYS) { $keep = [int]$env:BACKUP_KEEP_DAYS }
    $limit = (Get-Date).AddDays(-$keep)
    Get-ChildItem -Path $dir -Filter "octopus_*.dump" | Where-Object { $_.LastWriteTime -lt $limit } | Remove-Item -Force
    Get-ChildItem -Path $LogDir -Filter "octopus_*.log" | Where-Object { $_.LastWriteTime -lt $limit } | Remove-Item -Force

    Add-Content -Path $journal -Value "$(Get-Date -Format s) OK $file ($size Mo)"
    Write-BackupTrace $true ("Sauvegarde réussie : {0} ({1} Mo)." -f (Split-Path $file -Leaf), $size) $db
    Write-Host "Sauvegarde terminée : $file ($size Mo)"
} catch {
    Add-Content -Path $journal -Value "$(Get-Date -Format s) ÉCHEC $($_.Exception.Message)"
    Write-BackupTrace $false ("Échec de la sauvegarde : {0}" -f $_.Exception.Message) $db
    Write-Error $_
    exit 1
} finally {
    Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue
    Remove-Item env:PGCLIENTENCODING -ErrorAction SilentlyContinue
}
