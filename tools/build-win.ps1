# Сборка Windows-версии «Последний репортаж» (без установки чего-либо).
# Требуется только встроенный в Windows .NET Framework 4.x (csc.exe).
# Результат: dist\Posledniy-Reportazh-v<версия>-Windows.zip (распаковал → запустил exe).
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File tools\build-win.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$version = (Get-Content (Join-Path $root 'VERSION') -Raw -Encoding utf8).Trim()
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null

$stage = Join-Path $dist 'win-stage'
$appDir = Join-Path $stage 'Последний репортаж'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $appDir | Out-Null

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path $csc)) { $csc = 'C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe' }
if (!(Test-Path $csc)) { throw 'Не найден csc.exe (.NET Framework 4.x).' }

$launcher = Join-Path $root 'tools\launcher'
$exe = Join-Path $appDir 'Последний репортаж.exe'
$compileArgs = @(
  '/nologo', '/target:winexe', '/platform:anycpu', '/optimize+', '/codepage:65001',
  "/out:$exe",
  "/win32icon:$(Join-Path $launcher 'app.ico')",
  "/win32manifest:$(Join-Path $launcher 'app.manifest')",
  '/reference:System.dll', '/reference:System.Core.dll',
  '/reference:System.Drawing.dll', '/reference:System.Windows.Forms.dll',
  (Join-Path $launcher 'Program.cs'),
  (Join-Path $launcher 'AssemblyInfo.cs')
)
& $csc @compileArgs
if ($LASTEXITCODE -ne 0 -or !(Test-Path $exe)) { throw "csc завершился с ошибкой ($LASTEXITCODE)." }

# Файлы игры — в www рядом с exe.
$www = Join-Path $appDir 'www'
New-Item -ItemType Directory -Force -Path $www | Out-Null
foreach ($item in @('index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons')) {
  Copy-Item -Recurse -Force (Join-Path $root $item) (Join-Path $www $item)
}

$readme = @"
«ПОСЛЕДНИЙ РЕПОРТАЖ» — катакомбы (версия $version, Windows)

Как играть:
  1. Распакуйте архив целиком в любую папку (например, на рабочий стол).
  2. Запустите «Последний репортаж.exe».
  3. Игра откроется в отдельном окне без адресной строки и вкладок.
     Ничего устанавливать и настраивать не нужно; интернет не требуется.

Папку www и exe не разлучайте — exe запускает игру из неё.

Если Windows покажет синее окно «Система защитила ваш компьютер»
(SmartScreen, так бывает у любых новых программ без платной подписи):
  нажмите «Подробнее» → «Выполнить всё равно».

Управление на ПК:
  W A S D — движение, мышь — осмотреться (кликните по окну),
  Shift — бег, Ctrl/C — присесть, F — фонарь, R — камкордер (ночной режим),
  E — действие, I/TAB — рюкзак, V — вид (1-е / 3-е лицо), ESC — пауза.
  Наушники обязательны: свет и шум выдают вас.

Выход из игры — закрыть окно игры (значок в трее тоже исчезнет).
Если Edge/Chrome не найдены, игра откроется в браузере по умолчанию —
выход из лаунчера через его значок в трее.

Веб-версия (PWA) и APK для Android:
  https://jarkwhiskey.github.io/posledniy-reportazh/
  https://github.com/Jarkwhiskey/posledniy-reportazh/releases
"@
Set-Content -Path (Join-Path $appDir 'README.txt') -Value $readme -Encoding utf8

$zip = Join-Path $dist "Posledniy-Reportazh-v$version-Windows.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path $appDir -DestinationPath $zip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stage
$hash = (Get-FileHash -Algorithm SHA256 $zip).Hash
Set-Content -Path (Join-Path $dist "Posledniy-Reportazh-v$version-Windows.sha256") -Value "$hash  Posledniy-Reportazh-v$version-Windows.zip" -Encoding ascii
Write-Host "Built: $zip ($([math]::Round((Get-Item $zip).Length / 1KB)) KB)"
Write-Host "SHA256: $hash"
