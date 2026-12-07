# Workspace Rules: Scorpio Daily Expense Tracker

## Post-Build APK Distribution
- Whenever an Android APK is built in this workspace (for example via `.\gradlew.bat assembleDebug` or `scripts/build-and-install-android.ps1`), copy `android\app\build\outputs\apk\debug\app-debug.apk` to:
  `G:\My Drive\Radha Sharma\Scorpio-Daily-Expense-Tracker.apk`
- Before copying, verify that `G:\My Drive\Radha Sharma` is accessible; if the Google Drive mount is unavailable, inform the user instead of failing silently.
- Always include the build (`npm.cmd run build` / Android APK build) and post-build APK copy step (`G:\My Drive\Radha Sharma\Scorpio-Daily-Expense-Tracker.apk`) explicitly in any implementation plan.
