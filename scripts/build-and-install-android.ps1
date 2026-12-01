$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

# Ensure JDK 21 & Android SDK are on PATH even in fresh/elevated shells
$jdkDir = "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot"
$sdkDir = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA\Android\Sdk" }
if (Test-Path $jdkDir) { $env:JAVA_HOME = $jdkDir }
$env:ANDROID_HOME = $sdkDir
$env:ANDROID_SDK_ROOT = $sdkDir
$env:PATH = "$jdkDir\bin;$sdkDir\platform-tools;$sdkDir\emulator;$sdkDir\cmdline-tools\latest\bin;$env:PATH"

$adb = Join-Path $sdkDir "platform-tools\adb.exe"
$emulator = Join-Path $sdkDir "emulator\emulator.exe"
$avdName = "Scorpio_Pixel10_API37_2"

Write-Host "==================================================" -ForegroundColor Cyan
Write-Host " Scorpio Daily Expense Tracker - Build & Deploy   " -ForegroundColor Cyan
Write-Host "==================================================" -ForegroundColor Cyan

# Check .env.local for Google Web Client ID
$envLocalPath = Join-Path $projectRoot ".env.local"
$hasClientId = $false
if (Test-Path $envLocalPath) {
  $match = Select-String -Path $envLocalPath -Pattern "^VITE_GOOGLE_WEB_CLIENT_ID=(.+)$"
  if ($match -and $match.Matches[0].Groups[1].Value.Trim() -ne "") {
    $hasClientId = $true
  }
}
if ($hasClientId) {
  Write-Host "[OK] Google Web Client ID found in .env.local" -ForegroundColor Green
} else {
  Write-Host "[INFO] VITE_GOOGLE_WEB_CLIENT_ID is empty in .env.local (Guest mode works; add Client ID for Google Login)" -ForegroundColor Yellow
}

Write-Host "`n[1/4] Building web app (npm run build)..." -ForegroundColor Cyan
npm.cmd run build
if ($LASTEXITCODE -ne 0) { Write-Host "Web build failed!" -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }

Write-Host "`n[2/4] Syncing Capacitor Android (npx cap sync android)..." -ForegroundColor Cyan
npx.cmd cap sync android
if ($LASTEXITCODE -ne 0) { Write-Host "Capacitor sync failed!" -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }

Write-Host "`n[3/4] Building Android Debug APK (gradlew assembleDebug)..." -ForegroundColor Cyan
Push-Location (Join-Path $projectRoot "android")
.\gradlew.bat assembleDebug
$gradleExit = $LASTEXITCODE
Pop-Location
if ($gradleExit -ne 0) { Write-Host "Gradle APK build failed!" -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }

$apkPath = Join-Path $projectRoot "android\app\build\outputs\apk\debug\app-debug.apk"
$driveCopyDir = "G:\My Drive\Radha Sharma"
if (Test-Path $driveCopyDir) {
  $driveApkPath = Join-Path $driveCopyDir "Scorpio-Daily-Expense-Tracker.apk"
  Copy-Item -Path $apkPath -Destination $driveApkPath -Force
  Write-Host "[OK] Copied APK to $driveApkPath" -ForegroundColor Green
} else {
  Write-Host "[WARN] Google Drive folder not found at $driveCopyDir; skipped APK copy." -ForegroundColor Yellow
}

Write-Host "`n[4/4] Checking connected emulator / device..." -ForegroundColor Cyan
$attached = (& $adb devices) | Select-String "\s+device$"
if (-not $attached) {
  Write-Host "No running emulator/phone detected. Starting $avdName..." -ForegroundColor Yellow
  Start-Process -FilePath $emulator -ArgumentList "-avd", $avdName -WindowStyle Hidden
  Write-Host "Waiting for emulator to boot..." -ForegroundColor Yellow
  & $adb wait-for-device
  while ((& $adb shell getprop sys.boot_completed 2>$null).Trim() -ne "1") {
    Start-Sleep -Seconds 2
  }
  Start-Sleep -Seconds 2
}

Write-Host "Installing APK on device..." -ForegroundColor Cyan
& $adb install -r $apkPath
if ($LASTEXITCODE -ne 0) { Write-Host "APK install failed!" -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }

Write-Host "Launching Scorpio Daily Expense Tracker..." -ForegroundColor Green
& $adb shell monkey -p com.justarya4it.scorpiodailyexpensetracker -c android.intent.category.LAUNCHER 1 | Out-Null

Write-Host "`nDone! App installed and launched." -ForegroundColor Green
Read-Host "Press Enter to close"
