$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root 'backend'
$dbDir = Join-Path $backendDir 'data\db'

if (-not (Test-Path $dbDir)) {
  New-Item -ItemType Directory -Force -Path $dbDir | Out-Null
}

$mongoListening = (netstat -ano | Select-String ':27017\s+.*LISTENING')
if (-not $mongoListening) {
  Write-Host 'Starting MongoDB on 127.0.0.1:27017...' -ForegroundColor Yellow
  Start-Process -FilePath 'mongod' -ArgumentList "--dbpath `"$dbDir`" --port 27017 --bind_ip 127.0.0.1" -WindowStyle Minimized
  Start-Sleep -Seconds 2
} else {
  Write-Host 'MongoDB is already listening on port 27017.' -ForegroundColor Green
}

Write-Host 'Starting 3D Kovil Express + Socket.IO backend on port 5000...' -ForegroundColor Cyan
Set-Location $backendDir
node src/server.js
