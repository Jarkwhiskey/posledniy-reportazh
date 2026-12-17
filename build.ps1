# Сборка релизного архива игры (статическая сборка, без сборщика).
# Запуск:  powershell -ExecutionPolicy Bypass -File build.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$version = '1.0.0'
$name = 'posledniy-reportazh'
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null
$stage = Join-Path $dist $name
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $stage | Out-Null
foreach ($item in 'index.html', 'play.bat', 'README.md', 'css', 'js') {
  Copy-Item -Recurse -Force (Join-Path $root $item) (Join-Path $stage $item)
}
$zip = Join-Path $dist "$name-v$version.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage
$hash = (Get-FileHash -Algorithm SHA256 $zip).Hash
Set-Content -Path (Join-Path $dist "$name-v$version.sha256") -Value "$hash  $name-v$version.zip" -Encoding ascii
$kb = [math]::Round((Get-Item $zip).Length / 1KB)
Write-Host "Собрано: $zip ($kb КБ)"
Write-Host "SHA256:  $hash"
