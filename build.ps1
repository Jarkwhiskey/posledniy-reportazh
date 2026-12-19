# Builds the release zip (static build, no bundler).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File build.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$version = (Get-Content (Join-Path $root 'VERSION') -Raw -Encoding utf8).Trim()
$name = 'posledniy-reportazh'
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$stage = Join-Path $dist $name
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $stage | Out-Null
$items = @(
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'play.bat',
  'README.md',
  'css',
  'js',
  'icons'
)
foreach ($item in $items) {
  Copy-Item -Recurse -Force (Join-Path $root $item) (Join-Path $stage $item)
}
$zip = Join-Path $dist "$name-v$version.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage
$hash = (Get-FileHash -Algorithm SHA256 $zip).Hash
Set-Content -Path (Join-Path $dist "$name-v$version.sha256") -Value "$hash  $name-v$version.zip" -Encoding ascii
$kb = [math]::Round((Get-Item $zip).Length / 1KB)
Write-Host "Built: $zip ($kb KB)"
Write-Host "SHA256: $hash"
