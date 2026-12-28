# Workspace Rules: Scorpio Daily Expense Tracker

## Post-Build APK Distribution
- Whenever an Android APK is built in this workspace (for example via `.\gradlew.bat assembleDebug` or `scripts/build-and-install-android.ps1`), copy `android\app\build\outputs\apk\debug\app-debug.apk` to:
  `G:\My Drive\Radha Sharma\Scorpio-Daily-Expense-Tracker.apk`
- Before copying, verify that `G:\My Drive\Radha Sharma` is accessible; if the Google Drive mount is unavailable, inform the user instead of failing silently.
- Always include the build (`npm.cmd run build` / Android APK build) and post-build APK copy step (`G:\My Drive\Radha Sharma\Scorpio-Daily-Expense-Tracker.apk`) explicitly in any implementation plan.

## Feature Parity & Planning
- Whenever a feature or fix is requested for tracking entries, apply it consistently across all 5 groups: **Expenses**, **Bills**, **Health**, **Loans & EMIs**, and **FD & RD Tracker**.
- Always share an implementation plan before making changes, explicitly listing each feature and the exact files/locations where it will be updated.

## Excel Change Log & List-First Workflow
- Maintain `Scorpio-Change-Log.xlsx` with two sheets (**Current Working** and **Future Changes**) and columns: `Conversation ID`, `DateTime`, `Type` (`New Feature` | `Change` | `Bug`), `Impacted Area`, `Status` (`Completed` | `Pending` | `Deferred`), `Log Text`.
- Whenever any change, feature, or bug is requested or completed, update `Scorpio-Change-Log.xlsx`.
- Whenever the user says *"keep it in the list"*, only add it to `Scorpio-Change-Log.xlsx` without editing code until the user explicitly says *"work on it"*, and always ask whether it belongs in **Current Working** or **Future Changes**.

## Feature Delivery & Planning Workflow
- **Always Share a Plan First**: Before implementing any new feature, share a concise plan that explicitly states:
  1. The feature(s) being added or changed.
  2. The exact files/components where each update will be made.
- **Always Update Web App & Android APK for Any Changes**: Whenever any code change is made, always update both the Web App and Android APK (and Git):
  1. **Web App**: Run `npm.cmd run build` to update `dist/`.
  2. **Android APK**: Run `npx.cmd cap sync android`, `.\gradlew.bat assembleDebug`, and copy `android\app\build\outputs\apk\debug\app-debug.apk` to `G:\My Drive\Radha Sharma\Scorpio-Daily-Expense-Tracker.apk` (and install on connected emulator/device if available).
  3. **Git**: Stage, commit, and push the changes to the remote repository (`git add -A`, `git commit`, `git push`).

## Debug Snapshot Sync
- Whenever the user uploads a screenshot to `G:\My Drive\Radha Sharma\Debug Snapshot`, **move** it (`Move-Item`) to `d:\Scorpio Daily Expense Tracker\Debug Snapshot\` (creating the folder if needed) before inspecting it.
- Verify the file's real image format from its header bytes (`.png`, `.jpg`, `.webp`) and ensure it has the proper extension.
- Rename each moved snapshot to `<module-name>-YYYYMMDD-HHmmss.<ext>` (e.g., `dashboard-20261228-175146.png`) based on the app module/screen shown in the screenshot, so files identify the module and sort chronologically.
