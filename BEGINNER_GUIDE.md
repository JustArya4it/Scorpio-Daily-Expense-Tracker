# 🦂 Scorpio Daily Expense Tracker — Beginner's Setup Guide

Welcome! This step-by-step guide is written in plain, simple English so you can set up and run your **Scorpio Daily Expense Tracker** web app on GitHub Pages and install the Android `.apk` on your phone without needing any coding background or Android Studio installed.

---

## 📋 Quick Reference Details

| Item | Value |
| :--- | :--- |
| **App Name** | Scorpio Daily Expense Tracker |
| **Android Package Name** | `com.justarya4it.scorpiodailyexpensetracker` |
| **Permanent Keystore SHA-1** | `11:FE:68:01:CC:03:61:AD:E5:7B:78:31:3E:F7:E2:57:75:55:D9:E5` |
| **Permanent Keystore SHA-256** | `02:1F:A4:81:7D:B1:EF:88:2C:E8:60:18:90:1E:58:DC:58:77:02:FB:3A:BB:AA:58:9F:59:2E:09:03:AC:B7:C2` |
| **GitHub Repository** | `https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker` |
| **Live GitHub Pages URL** | `https://justarya4it.github.io/Scorpio-Daily-Expense-Tracker/` |

---

## 1️⃣ Enable GitHub Pages in Your Repository

To host the web version for free directly from GitHub:

1. Open your repository on GitHub: [https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker](https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker).
2. Click on the **Settings** tab (the gear icon on the top right of the repo).
3. In the left navigation menu under "Code and automation", click on **Pages**.
4. Under **Build and deployment** > **Source**, change the dropdown from *Deploy from a branch* to **GitHub Actions**.
5. That's it! Every time code is pushed, the `Deploy Web App to GitHub Pages` workflow will automatically build and publish your site to:
   👉 **`https://justarya4it.github.io/Scorpio-Daily-Expense-Tracker/`**

---

## 2️⃣ Set Up Google Cloud OAuth Client ID (For Gmail Login & Google Drive)

This allows you and any Gmail user to sign in and safely sync financial receipts and data directly to their own personal Google Drive.

### Step 2.1: Create or Open a Google Cloud Project
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Log in with your Google account.
3. In the top project selector dropdown, click **New Project**.
4. Name the project **Scorpio Expense Tracker** and click **Create**.
5. Make sure the newly created project is selected in the top bar.

### Step 2.2: Enable the Google Drive API
1. In the search bar at the top, type `Google Drive API`.
2. Click on **Google Drive API** from the results.
3. Click the blue **Enable** button.

### Step 2.3: Configure the OAuth Consent Screen
1. In the left sidebar, go to **APIs & Services** > **OAuth consent screen**.
2. Select **External** (so any Gmail user can sign in) and click **Create**.
3. Fill in the required fields:
   - **App name:** `Scorpio Daily Expense Tracker`
   - **User support email:** Select your Gmail address
   - **Developer contact information:** Enter your email address
4. Click **Save and Continue**.
5. On the **Scopes** page, click **Add or Remove Scopes**:
   - Check `.../auth/userinfo.email`
   - Check `.../auth/userinfo.profile`
   - Check `https://www.googleapis.com/auth/drive.file` (View and manage Google Drive files created by this app)
   - Click **Update**, then **Save and Continue**.
6. On the **Summary** page, click **Back to Dashboard**.
7. Under **Publishing status**, click **Publish App** and confirm. (This moves the app from *Testing* to *In production*, allowing any user with a Gmail account to log in without needing to add them as test users).

### Step 2.4: Create the Web OAuth Client ID
1. In the left sidebar, click **Credentials**.
2. At the top, click **+ CREATE CREDENTIALS** > **OAuth client ID**.
3. Under **Application type**, choose **Web application**.
4. Name it: `Scorpio Web Client`.
5. Under **Authorized JavaScript origins**, click **+ ADD URI** and add:
   - `https://justarya4it.github.io`
   - `http://localhost:5173` (for local preview)
6. Click **Create**.
7. A dialog will show your **Client ID** (it looks like `123456789-abcdef.apps.googleusercontent.com`).
8. Copy this Client ID string.

### Step 2.5: Create the Android OAuth Client ID
1. Click **+ CREATE CREDENTIALS** > **OAuth client ID** again.
2. Under **Application type**, choose **Android**.
3. Name it: `Scorpio Android Client`.
4. Enter the Package name:
   ```text
   com.justarya4it.scorpiodailyexpensetracker
   ```
5. Enter the SHA-1 certificate fingerprint:
   ```text
   11:FE:68:01:CC:03:61:AD:E5:7B:78:31:3E:F7:E2:57:75:55:D9:E5
   ```
   *(This exact permanent fingerprint is pre-configured into `android/app/debug.keystore` in the repository, so every cloud `.apk` built by GitHub Actions will match this fingerprint automatically!)*
6. Click **Create**.

---

## 3️⃣ Add the Secret to GitHub Repository

Now save your Web Client ID into GitHub Secrets so the automatic cloud builders can inject it:

1. Open your repo on GitHub: [https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker](https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker).
2. Go to **Settings** > **Secrets and variables** (in the left menu) > **Actions**.
3. Click the green button **New repository secret**.
4. Fill in:
   - **Name:** `VITE_GOOGLE_WEB_CLIENT_ID`
   - **Secret:** Paste your Web Client ID from Step 2.4 (e.g., `xxxxxx.apps.googleusercontent.com`)
5. Click **Add secret**.

---

## 4️⃣ How to Download the Android APK

You do NOT need Android Studio on your computer! GitHub compiles the `.apk` in the cloud:

1. Open the **Actions** tab on your GitHub repository:
   [https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/actions](https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/actions)
2. In the list of workflows on the left, click **Build Android APK**.
3. Click on the latest workflow run (green checkmark).
4. Scroll down to the **Artifacts** section at the bottom.
5. Click on **Scorpio-Daily-Expense-Tracker**.
6. A zip file will download. Unzip it to get **`Scorpio-Daily-Expense-Tracker.apk`**.

### Installing on your Android phone:
1. Transfer the `.apk` file to your phone via USB cable, Google Drive, WhatsApp, or email it to yourself.
2. Tap on `Scorpio-Daily-Expense-Tracker.apk` on your phone.
3. If prompted with *"For your security, your phone is not allowed to install unknown apps from this source"*, tap **Settings** and toggle **Allow from this source**.
4. Tap **Install**.
5. Open **Scorpio Daily Expense Tracker**!

---

## 5️⃣ App Features & How to Use

### 📱 1. Guest Mode vs. Gmail Sign-In
* When you launch the app, you can start tracking immediately in **Guest Mode** completely offline.
* When you're ready, tap **Sign in with Gmail** to link your account.
* If you have existing data saved in Guest Mode, the app will automatically display an **"Import Guest Records?"** popup so none of your entries are lost!

### 💰 2. Daily Expenses & Health Tracker
* Log spending in ₹ across Food, Travel, Groceries, Shopping, Health, and more.
* Filter medical and pharmacy bills in the dedicated **Health Tracker** tab.
* Click **Export Excel** or **CSV** to download your medical records for insurance reimbursement or income tax (Section 80D) claims.

### 💳 3. Bills & Credit Cards
* Track upcoming bill dues, statement cycles, total due, and minimum due.
* Tap **Mark as Paid** to log payment dates, payment modes, and store confirmation screenshots.
* Color-coded alerts show upcoming dues (amber) and overdue bills (red).

### 🏦 4. Loans & EMIs
* Track home, car, or personal loans.
* Auto-calculate monthly EMI from principal, interest rate, and tenure.
* Log monthly EMI payments to automatically reduce the remaining principal balance.

### 📈 5. FD & RD Tracker
* Monitor Fixed Deposits and Recurring Deposits.
* Calculate estimated maturity values and toggle auto-renewal alerts.
* Store deposit certificates.

### 📸 6. Multi-Image Receipts & Offline OCR
* Attach multiple photos per entry using your camera or gallery.
* Images are automatically compressed to ~150KB to keep your device storage light.
* Tap **OCR Text** on any receipt to run instant offline character recognition using `Tesseract.js`!
* Auto-detects invoice amounts and dates with one-tap auto-fill buttons.
* Search across all stored receipts in the **Receipt Vault** using words printed on the receipt!

### ☁️ 7. Google Drive Two-Way Sync
* Tap **Sync Now** to backup your financial ledger to `ScorpioExpenseTracker_Data/finance_data.json` on your private Google Drive.
* If you switch phones or open the web app on another browser, signing in with your Gmail restores your complete records automatically.
