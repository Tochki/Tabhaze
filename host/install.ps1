# Tabhaze native host installer for Windows (no admin rights required).
$ErrorActionPreference = "Stop"

$AppName = "tabhaze"
$ExtId = "tabhaze@tabhaze.local"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DataDir = Join-Path $env:LOCALAPPDATA "Tabhaze"
$HostDir = Join-Path $DataDir "host"

Write-Host "==> Каталог: $DataDir" -ForegroundColor Green
New-Item -ItemType Directory -Force -Path $HostDir | Out-Null

$python = (Get-Command python -ErrorAction SilentlyContinue)
if (-not $python) { throw "Не найден python. Установите Python 3.10+ с python.org (галочка Add to PATH)." }

$arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64-v8a" } else { "64" }
$asset = "Xray-windows-$arch.zip"
$xrayExe = Join-Path $DataDir "xray.exe"

if (-not (Test-Path $xrayExe) -or $env:TABHAZE_FORCE_XRAY -eq "1") {
  $zip = Join-Path $env:TEMP "tabhaze-xray.zip"
  Write-Host "==> Скачиваю $asset…" -ForegroundColor Green
  Invoke-WebRequest -Uri "https://github.com/XTLS/Xray-core/releases/latest/download/$asset" -OutFile $zip
  $unpack = Join-Path $env:TEMP "tabhaze-xray"
  if (Test-Path $unpack) { Remove-Item -Recurse -Force $unpack }
  Expand-Archive -Path $zip -DestinationPath $unpack
  $found = Get-ChildItem -Path $unpack -Recurse -Filter "xray.exe" | Select-Object -First 1
  if (-not $found) { throw "xray.exe не найден в архиве" }
  Copy-Item $found.FullName $xrayExe -Force
  Remove-Item -Recurse -Force $unpack, $zip
  Write-Host "==> Xray установлен" -ForegroundColor Green
} else {
  Write-Host "==> Xray уже установлен" -ForegroundColor Green
}

Write-Host "==> Копирую native host…" -ForegroundColor Green
Copy-Item (Join-Path $ScriptDir "links.py") $HostDir -Force
Copy-Item (Join-Path $ScriptDir "core.py") $HostDir -Force
Copy-Item (Join-Path $ScriptDir "hostenv.py") $HostDir -Force
Copy-Item (Join-Path $ScriptDir "tabhaze_host.py") $HostDir -Force

$launcher = Join-Path $DataDir "tabhaze-host.bat"
$bat = "@echo off`r`npython -u `"$HostDir\tabhaze_host.py`" %*`r`n"
[System.IO.File]::WriteAllText($launcher, $bat, [System.Text.Encoding]::ASCII)

$manifest = Join-Path $DataDir "tabhaze.json"
$manifestJson = @{
  name = $AppName
  description = "Tabhaze native host (Xray-core)"
  path = $launcher
  type = "stdio"
  allowed_extensions = @($ExtId)
} | ConvertTo-Json
[System.IO.File]::WriteAllText($manifest, $manifestJson, [System.Text.Encoding]::UTF8)

$regPath = "HKCU:\Software\Mozilla\NativeMessagingHosts\$AppName"
New-Item -Path $regPath -Force | Out-Null
Set-Item -Path $regPath -Value $manifest

Write-Host "==> Готово." -ForegroundColor Green
Write-Host ""
Write-Host "Дальше:"
Write-Host "  1. Firefox -> about:debugging#/runtime/this-firefox"
Write-Host "  2. «Загрузить временное дополнение…» -> extension\manifest.json"
Write-Host "  3. Иконка Tabhaze -> «Настройки» -> вставьте ссылку на подписку"
