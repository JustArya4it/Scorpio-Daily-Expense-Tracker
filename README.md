# 🦂 Scorpio Daily Expense Tracker

An offline-first, multi-user **Personal Finance, Obligations & Receipt Vault** built for both **Web** and **Android (APK)**. Track your daily expenses, utility bills, credit cards, loan EMIs, Fixed/Recurring Deposits (FD/RD), and health expenses—complete with multi-photo receipt storage, offline OCR text extraction, and automatic two-way Google Drive backup.

## ✨ Key Features

* **Offline-First Local Storage:** Works 100% offline with zero lag using IndexedDB (`Dexie.js`), saving all entries and compressed receipt images directly on your phone or browser.
* **Multi-User Gmail Login & Personal Google Drive Sync:** Any user can sign in with their own Gmail ID to sync records and receipt images privately to their own Google Drive (`PersonalFinanceVault_Data`). Also supports instant Guest Mode without login.
* **Complete Financial Tracking (₹):**
  * **Daily Expenses & Health:** Log everyday spending and medical/pharmacy/lab bills with dedicated Health filtering and CSV/Excel export for insurance and tax claims.
  * **Bills & Credit Cards:** Track statement dates, due dates, minimum/total dues, and payment statuses (`Pending`, `Paid`, `Overdue`).
  * **Loans & EMIs:** Monitor principal, interest rates, tenure, remaining balance, and EMI payment proofs.
  * **FD & RD Tracker:** Keep track of deposit amounts, interest rates, start dates, maturity dates, and certificate photos.
* **Multi-Image Receipts + Offline OCR:** Attach multiple photos per transaction via camera or gallery, extract text offline using `Tesseract.js`, copy text with one tap, auto-fill amounts/dates, and search across receipts by printed text.
* **Cloud-Built Android APK & Live Web App:** Automated GitHub Actions workflows deploy the web app to GitHub Pages and build ready-to-install Android `.apk` releases in the cloud.
