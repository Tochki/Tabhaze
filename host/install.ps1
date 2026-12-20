# Обёртка: вся установка живёт в install.py, чтобы Windows/Linux/macOS не расходились.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Installer = Join-Path $Root "install.py"

$python = Get-Command python -ErrorAction SilentlyContinue
if ($python) {
  & $python.Source $Installer @args
  exit $LASTEXITCODE
}

$py = Get-Command py -ErrorAction SilentlyContinue
if ($py) {
  & $py.Source -3 $Installer @args
  exit $LASTEXITCODE
}

throw "Python 3.10+ не найден. Установите с python.org с галочкой Add to PATH."
