# ============================================================================
# dev-infra.ps1 - infra dev PORTABEL (PostgreSQL + Redis) tanpa Docker dan
# tanpa hak admin. Dipakai di mesin yang belum bisa `docker compose up`.
#
# Binernya di %LOCALAPPDATA%\cbt-infra (bukan service Windows, jadi TIDAK
# hidup sendiri setelah reboot - jalankan `start` lagi).
#
#   powershell -File scripts/dev-infra.ps1 start    # nyalakan PG + Redis
#   powershell -File scripts/dev-infra.ps1 stop     # matikan
#   powershell -File scripts/dev-infra.ps1 status   # cek port
#
# Setelah `start`, jalankan sekali saja:
#   pnpm --filter @cbt/db db:push   # push schema (belum ada folder migrations/)
#   pnpm seed                       # buat akun demo + course CS-201
#
# Catatan: file ini sengaja ASCII murni. Windows PowerShell 5.1 membaca .ps1
# tanpa BOM sebagai ANSI, sehingga tanda seperti em-dash merusak parsing.
# ============================================================================
param([ValidateSet('start', 'stop', 'status')][string]$Action = 'start')

$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'cbt-infra'
$pgBin = Join-Path $root 'pgsql\bin'
$pgData = Join-Path $root 'pgdata'
$pgLog = Join-Path $root 'logs\postgres.log'
# Ekstrak zip menaruh binernya di subfolder berversi - cari, jangan hard-code.
$redisExe = (Get-ChildItem (Join-Path $root 'redis') -Recurse -Filter 'redis-server.exe' -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
$redisData = Join-Path $root 'logs\redis'
$port = 5432
$redisPort = 6379

function Test-Port([int]$p) {
  (Test-NetConnection -ComputerName 127.0.0.1 -Port $p -WarningAction SilentlyContinue).TcpTestSucceeded
}

function Start-Postgres {
  if (Test-Port $port) { "PostgreSQL sudah jalan (port $port)"; return }
  New-Item -ItemType Directory -Force -Path (Split-Path $pgLog) | Out-Null
  # JANGAN pakai `& pg_ctl ... | ...`: server mewarisi handle stdout pipe,
  # sehingga pipe tak pernah tutup dan perintah ini menggantung selamanya.
  # Start-Process + argumen ber-quote (jalur kita mengandung spasi) aman.
  $pgCtl = Join-Path $pgBin 'pg_ctl.exe'
  $pgArgs = @('-D', "`"$pgData`"", '-l', "`"$pgLog`"", '-o', "`"-p $port`"", '-w', 'start')
  # Tanpa -Wait: di PowerShell 5.1, `Start-Process -Wait` menunggu SELURUH
  # pohon proses - postgres jalan selamanya, jadi perintahnya menggantung.
  Start-Process -FilePath $pgCtl -ArgumentList $pgArgs -WindowStyle Hidden
  for ($i = 0; $i -lt 30 -and -not (Test-Port $port); $i++) { Start-Sleep -Seconds 1 }
  if (-not (Test-Port $port)) { throw "PostgreSQL gagal start - lihat $pgLog" }
  "PostgreSQL jalan (port $port)"
}

function Start-Redis {
  if (Test-Port $redisPort) { "Redis sudah jalan (port $redisPort)"; return }
  if (-not $redisExe) { throw "redis-server.exe tidak ditemukan di $root\redis" }
  New-Item -ItemType Directory -Force -Path $redisData | Out-Null
  # Jalur `--dir` HARUS relatif: MSYS mengurai argumen dan memecah jalur yang
  # berisi spasi (mis. "Le Sauveur") jadi dua argumen - config error fatal.
  Start-Process -FilePath $redisExe -WorkingDirectory $root -WindowStyle Hidden -ArgumentList @(
    '--port', "$redisPort",
    '--dir', 'logs\redis',
    '--appendonly', 'yes',
    '--appendfsync', 'everysec'
  )
  Start-Sleep -Seconds 2
  if (-not (Test-Port $redisPort)) { throw "Redis gagal start - cek proses redis-server.exe" }
  "Redis jalan (port $redisPort)"
}

switch ($Action) {
  'start' { Start-Postgres; Start-Redis }
  'stop' {
    if (Test-Port $port) {
      $pgArgs = @('-D', "`"$pgData`"", '-m', 'fast', '-w', 'stop')
      Start-Process -FilePath (Join-Path $pgBin 'pg_ctl.exe') -ArgumentList $pgArgs -WindowStyle Hidden
      for ($i = 0; $i -lt 20 -and (Test-Port $port); $i++) { Start-Sleep -Seconds 1 }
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
