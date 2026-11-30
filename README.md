# 🦂 Scorpio Daily Expense Tracker

<p align="center">
  <img src="docs/assets/banner.png" alt="Scorpio Daily Expense Tracker" width="100%" />
</p>

[![Deploy Web App to GitHub Pages](https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/actions/workflows/deploy-web.yml/badge.svg)](https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/actions/workflows/deploy-web.yml)
[![Build Android APK](https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/actions/workflows/build-apk.yml/badge.svg)](https://github.com/JustArya4it/Scorpio-Daily-Expense-Tracker/actions/workflows/build-apk.yml)

🌐 **Live Web Application:** [https://justarya4it.github.io/Scorpio-Daily-Expense-Tracker/](https://justarya4it.github.io/Scorpio-Daily-Expense-Tracker/)  
📖 **Beginner's Step-by-Step Setup Guide:** [BEGINNER_GUIDE.md](./BEGINNER_GUIDE.md)

---

An offline-first, multi-user **Personal Finance, Obligations & Receipt Vault** built for both **Web** and **Android (APK)**. Track your daily expenses, utility bills, credit cards, loan EMIs, Fixed/Recurring Deposits (FD/RD), and health expenses—complete with multi-photo receipt storage, offline OCR text extraction, and automatic two-way Google Drive backup.

## ✨ Key Features

* **Adaptive System Light/Dark Theme & Plus Jakarta Sans:** Seamlessly adapts to your phone or OS system theme (System Default, Light, or Dark mode) with premium Plus Jakarta Sans typography and `tabular-nums` alignment for all currency (₹) figures, interest rates, and financial metrics.
* **Offline-First Local Storage:** Works 100% offline with zero lag using IndexedDB (`Dexie.js`), saving all entries and compressed receipt images directly on your phone or browser.
* **Multi-User Gmail Login & Personal Google Drive Sync:** Any user can sign in with their own Gmail ID to sync records and receipt images privately to their own Google Drive (`ScorpioExpenseTracker_Data`). Also supports instant Guest Mode without login.
* **Complete Financial Tracking (₹):**
  * **Daily Expenses & Health:** Log everyday spending and medical/pharmacy/lab bills with dedicated Health filtering and CSV/Excel export for insurance and tax claims.
  * **Bills & Credit Cards:** Track statement dates, due dates, minimum/total dues, and payment statuses (`Pending`, `Paid`, `Overdue`).
  * **Loans & EMIs:** Monitor principal, interest rates, tenure, remaining balance, and EMI payment proofs.
  * **FD & RD Tracker:** Keep track of deposit amounts, interest rates, start dates, maturity dates, and certificate photos.
* **Multi-Image Receipts + Offline OCR:** Attach multiple photos per transaction via camera or gallery, extract text offline using `Tesseract.js`, copy text with one tap, auto-fill amounts/dates, and search across receipts by printed text.
* **Cloud-Built Android APK & Live Web App:** Automated GitHub Actions workflows deploy the web app to GitHub Pages and build ready-to-install Android `.apk` releases in the cloud.

---

## 🚀 Quick Setup Instructions

For the complete click-by-click beginner walkthrough with screenshots and FAQs, please see **[BEGINNER_GUIDE.md](./BEGINNER_GUIDE.md)**.

### Android Package & Keystore Details
* **Package Name:** `com.justarya4it.scorpiodailyexpensetracker`
* **Fixed Keystore Path:** `android/app/debug.keystore`
* **Permanent SHA-1 Fingerprint:** `11:FE:68:01:CC:03:61:AD:E5:7B:78:31:3E:F7:E2:57:75:55:D9:E5`
* **Permanent SHA-256 Fingerprint:** `02:1F:A4:81:7D:B1:EF:88:2C:E8:60:18:90:1E:58:DC:58:77:02:FB:3A:BB:AA:58:9F:59:2E:09:03:AC:B7:C2`

---

## 🛠 Tech Stack

* **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons
* **Database:** Dexie.js (IndexedDB partitioned per Gmail user `ScorpioFinanceDB_${email}`)
* **Image Processing:** `browser-image-compression` (smart client-side compression)
* **OCR Engine:** `tesseract.js` (100% on-device text & number recognition)
* **Mobile Runtime:** Capacitor 7 (`@capacitor/core`, `@capacitor/android`, `@capgo/capacitor-social-login`)
* **Cloud Sync:** Direct Google Drive v3 REST API (no intermediate server)
* **CI/CD:** GitHub Actions (Pages deployment + cloud Android `.apk` compiler)
