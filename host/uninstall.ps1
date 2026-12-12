# Remove the Tabhaze native host from Windows.
$AppName = "tabhaze"
$DataDir = Join-Path $env:LOCALAPPDATA "Tabhaze"
$State = Join-Path $DataDir "state.json"

if (Test-Path $State) {
  try {
    $json = Get-Content $State -Raw | ConvertFrom-Json
    foreach ($pid in $json.pids) { Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue }
  } catch {}
}

Remove-Item -Path "HKCU:\Software\Mozilla\NativeMessagingHosts\$AppName" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $DataDir -ErrorAction SilentlyContinue
Write-Host "Tabhaze host удалён."
