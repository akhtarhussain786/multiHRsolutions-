$ErrorActionPreference = "Stop"

$mongoDataDir = Join-Path $PSScriptRoot ".data\mongodb"
if (-not (Test-Path $mongoDataDir)) {
  New-Item -ItemType Directory -Path $mongoDataDir -Force | Out-Null
}

$mongodExe = "C:\Program Files\MongoDB\mongodb-win32-x86_64-windows-8.0.4\bin\mongod.exe"
$portOpen = $false
try {
  $client = New-Object System.Net.Sockets.TcpClient("127.0.0.1", 27017)
  $client.Close()
  $portOpen = $true
} catch {}

if (-not $portOpen) {
  Write-Host "Starting local MongoDB on port 27017..."
  Start-Process -FilePath $mongodExe -ArgumentList "--dbpath `"$mongoDataDir`" --port 27017 --bind_ip 127.0.0.1" -WindowStyle Minimized
  Start-Sleep -Seconds 3
}

Write-Host "Seeding database (idempotent)..."
npm run seed

Write-Host "Starting Multi-Company HR Production Server on http://localhost:5102 ..."
npm start
