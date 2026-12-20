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
foreach ($vendor in @("Google\Chrome", "Chromium", "Microsoft\Edge", "BraveSoftware\Brave-Browser")) {
  Remove-Item -Path "HKCU:\Software\$vendor\NativeMessagingHosts\$AppName" -Recurse -Force -ErrorAction SilentlyContinue
}
Remove-Item -Path (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup\tabhaze.cmd") -Force -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force $DataDir -ErrorAction SilentlyContinue
Write-Host "Tabhaze host удалён."
