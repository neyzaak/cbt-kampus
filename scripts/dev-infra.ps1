# ============================================================================
# dev-infra.ps1 — infra dev PORTABEL (PostgreSQL + Redis) tanpa Docker & tanpa
# hak admin. Dipakai di mesin yang belum bisa menjalankan `docker compose up`.
#
# Binernya di %LOCALAPPDATA%\cbt-infra (bukan service Windows, jadi TIDAK
# hidup sendiri setelah reboot — jalankan `start` lagi).
#
#   pwsh -File scripts/dev-infra.ps1 start    # nyalakan PG + Redis
#   pwsh -File scripts/dev-infra.ps1 stop     # matikan
#   pwsh -File scripts/dev-infra.ps1 status   # cek port
#
# Setelah `start`, jalankan sekali saja:
#   pnpm --filter @cbt/db db:push   # push schema (belum ada folder migrations/)
#   pnpm seed                       # buat akun demo + course CS-201
# ============================================================================
param([ValidateSet('start', 'stop', 'status')][string]$Action = 'start')

$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'cbt-infra'
$pgBin = Join-Path $root 'pgsql\bin'
$pgData = Join-Path $root 'pgdata'
$pgLog = Join-Path $root 'logs\postgres.log'
$redisExe = Join-Path $root 'redis\redis-server.exe'
$redisData = Join-Path $root 'logs\redis'
$port = 5432
$redisPort = 6379

function Test-Port([int]$p) {
  (Test-NetConnection -ComputerName 127.0.0.1 -Port $p -WarningAction SilentlyContinue).TcpTestSucceeded
}

function Start-Postgres {
  if (Test-Port $port) { "PostgreSQL sudah jalan (port $port)"; return }
  New-Item -ItemType Directory -Force -Path (Split-Path $pgLog) | Out-Null
  & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -l $pgLog -o "-p $port" -w start | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "pg_ctl gagal start — lihat $pgLog" }
  "PostgreSQL jalan (port $port)"
}

function Start-Redis {
  if (Test-Port $redisPort) { "Redis sudah jalan (port $redisPort)"; return }
  New-Item -ItemType Directory -Force -Path $redisData | Out-Null
  Start-Process -FilePath $redisExe -WindowStyle Hidden -ArgumentList @(
    '--port', "$redisPort",
    '--dir', $redisData,
    '--appendonly', 'yes',
    '--appendfsync', 'everysec'
  )
  Start-Sleep -Seconds 2
  if (-not (Test-Port $redisPort)) { throw "Redis gagal start — cek proses redis-server.exe" }
  "Redis jalan (port $redisPort)"
}

switch ($Action) {
  'start' { Start-Postgres; Start-Redis }
  'stop' {
    if (Test-Port $port) {
      & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -m fast -w stop | Out-Null
      "PostgreSQL dihentikan"
    }
    Get-Process redis-server -ErrorAction SilentlyContinue | Stop-Process -Force
    "Redis dihentikan"
  }
  'status' {
    "PostgreSQL ($port): {0}" -f $(if (Test-Port $port) { 'jalan' } else { 'mati' })
    "Redis ($redisPort): {0}" -f $(if (Test-Port $redisPort) { 'jalan' } else { 'mati' })
  }
}
