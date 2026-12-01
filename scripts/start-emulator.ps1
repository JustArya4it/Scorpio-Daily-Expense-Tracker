$ErrorActionPreference = "Stop"

$sdkDir = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }
$adb = Join-Path $sdkDir "platform-tools\adb.exe"
$emulator = Join-Path $sdkDir "emulator\emulator.exe"
$avdName = "Scorpio_Pixel10_API37_2"

if (!(Test-Path $emulator)) {
  Write-Host "Android Emulator not found at: $emulator" -ForegroundColor Red
  Read-Host "Press Enter to exit"
  exit 1
}

# Check if an emulator is already running
if (Test-Path $adb) {
  $devices = & $adb devices | Select-String "emulator-"
  if ($devices) {
    Write-Host "Emulator is already running:" -ForegroundColor Green
    $devices | ForEach-Object { Write-Host "  $_" }
    Start-Sleep -Seconds 2
    exit 0
  }
}

Write-Host "Starting Android Emulator ($avdName)..." -ForegroundColor Cyan
Start-Process -FilePath $emulator -ArgumentList "-avd", $avdName -WindowStyle Hidden
