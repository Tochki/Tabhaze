# Remove the Tab VPN native host from Windows.
$AppName = "tabvpn"
$DataDir = Join-Path $env:LOCALAPPDATA "TabVPN"
$State = Join-Path $DataDir "state.json"

if (Test-Path $State) {
  try {
    $json = Get-Content $State -Raw | ConvertFrom-Json
    foreach ($pid in $json.pids) { Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue }
  } catch {}
}

Remove-Item -Path "HKCU:\Software\Mozilla\NativeMessagingHosts\$AppName" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $DataDir -ErrorAction SilentlyContinue
Write-Host "Tab VPN host удалён."
