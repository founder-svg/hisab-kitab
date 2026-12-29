# Hisab Kitab — Online Digital Khata & Party Ledger CRM

Online Khatabook-inspired Party Ledger, Cashbook, Billing & Cloud Drive CRM built for **Android, iOS, Windows, and MacBook**.

## Architecture (no server to maintain)

| Layer | Technology | Purpose |
| --- | --- | --- |
| Website / PWA | **GitHub Pages** (+ optional custom domain) | React + Vite app, installable PWA with offline support |
| File storage | **Cloudinary** (25 GB free tier) | Bills, receipts, documents, logos, photos |
| Database + backend | **Private GitHub repository** (`hisab-kitab-data`) | Single JSON database file (`data/hisab-kitab-db.json`) storing khata, parties, ledger, cashbook, bills, drive metadata and login accounts |
| Login | Owner account inside the app | PBKDF2-SHA256 password hashes + one-time recovery code, synced through the database |

> **Why a separate private data repo?** The website repo (`founder-svg/hisab-kitab`) is public and every push to `main` redeploys GitHub Pages. Keeping financial data in a **private** repo such as `founder-svg/hisab-kitab-data` prevents the data from being exposed and prevents every auto-sync commit from triggering a website rebuild. A database commit writes to the data repo, so the auto-sync loop stops cleanly.

## Features
- **Owner login system**: first-run owner setup, sign-in, 30-day session, change password, logout, and "Forgot password" reset using a one-time recovery code shown at signup. Works on mobile, Safari, and desktop.
- **Automatic GitHub cloud sync**: every change is pushed after ~1.5 seconds (debounced); sync also runs on login, when coming back online, every 45 seconds while changes are pending, on manual "Sync Now", and after drive uploads. Pull → merge → push means two devices never overwrite each other; newest `updated_at` wins and soft deletes propagate.
- **Parties Module (Customers & Suppliers)**: Track **You Will Get ₹** (Green), **You Will Give ₹** (Red), and Net Balance with search and filters.
- **Party Ledger Detail**: Chronological **YOU GAVE ₹** / **YOU GOT ₹** entries with running balance, WhatsApp payment reminders (with UPI deep-link), bill/receipt attachments, and printable statements.
- **Daily Cashbook**: Track daily Cash In & Cash Out with soft-delete sync.
- **Bills & Invoices**: Create GST/Non-GST Sale & Purchase bills and auto-post due amounts to Party Ledger.
- **Cloudinary Drive**: 25 GB free cloud storage for bills, receipts, and documents. Files uploaded without Cloudinary configured stay on the device only (marked "Local only").
- **Backup & Restore**: Download a JSON backup of all business data or restore one from Settings (login accounts are never included in backups). Because cloud sync merges records instead of replacing the database, restoring an older backup adds or updates records but never deletes records that are newer in the cloud.
- **Cross-Platform PWA**: Installable on Android, iOS (Safari Add to Home Screen), Windows, and MacBook.

## One-time setup

### 1) Cloudinary (file storage)
1. Create a free account at [cloudinary.com](https://cloudinary.com).
2. Copy your **Cloud name** from the dashboard.
3. Go to **Settings → Upload → Add upload preset**, set **Signing mode = Unsigned**, name it e.g. `hisab-kitab-uploads`, and save.
4. Either add `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` as **Repository Variables** (GitHub → Settings → Secrets and variables → Actions → **Variables** tab), or enter them inside the app under **Cloud & Settings → Cloudinary Drive** on each device.

### 2) Private GitHub data repository (database + backend)
1. Create a **private** repository `founder-svg/hisab-kitab-data` (any name works; update it in Settings if different).
2. Create an initial commit (e.g. a README file) so the `main` branch exists. The database file `data/hisab-kitab-db.json` is created automatically on first sync.
3. Create a **fine-grained personal access token**: GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens.
   - Repository access: **Only select repositories → `hisab-kitab-data`**
   - Repository permissions: **Contents → Read and write** (Metadata read-only is added automatically)
   - Expiration: set a long expiry and note it so you can rotate the token later.
4. In the app: **Cloud & Settings → GitHub Cloud Database**, paste the token (owner `founder-svg`, repo `hisab-kitab-data`, branch `main`, path `data/hisab-kitab-db.json`), enable auto-sync, and tap **Sync Now**.
5. The token is stored **only in that browser's local storage**. It is never written into the database file, backups, or the website bundle.

### 3) GitHub Pages + custom domain
1. Repo → **Settings → Pages → Build and deployment → Source: `GitHub Actions`**. The workflow `.github/workflows/deploy-pages.yml` builds `client/` and deploys `client/dist` on every push to `main` (it also supports `workflow_dispatch`).
2. **Custom domain**: create a file named `CNAME` in the repository root containing only your domain, for example `hisab.yourdomain.com` (or `www.yourdomain.com`). The workflow copies it into the build.
3. In **Settings → Pages → Custom domain**, enter the same domain and save.
4. At your DNS provider, add a `CNAME` record pointing your domain to `founder-svg.github.io`. (For an apex domain, use the `A` records GitHub Pages shows.)
5. Once GitHub shows the certificate as ready, enable **Enforce HTTPS**. The PWA service worker and password hashing require HTTPS (or localhost).

> The committed root `index.html`, `assets/`, icons and `sw.js` are build outputs kept in sync by `npm run build` at the repo root so the site also works if Pages is served from the branch. After switching Pages to GitHub Actions, the workflow always deploys a fresh build from `client/dist`.

## Using the CRM

### First device
1. Open the site and **Create Owner Account** (name, email, password ≥ 6 characters).
2. Copy/save the **recovery code** shown once — it is the only way to reset the password if you forget it.
3. Open **Cloud & Settings**, add the GitHub token and Cloudinary details, and tap **Sync Now**. Your account and khata are written to the private data repo.

### New phone / second device
1. Open the site → on the login screen expand **Cloud database (GitHub)**.
2. Enter owner, data repo, branch, path and token → **Connect & Pull Cloud Data**. The app downloads the cloud database; the screen switches to **Sign In**.
3. Sign in with the owner email and password (or use **Forgot password?** with the recovery code). Full auto-sync starts automatically.
4. Add Cloudinary details in **Cloud & Settings** if they were not baked in as repository variables.

### How sync resolves changes
- Every record carries `updated_at`; edits and deletions (soft deletes via `is_deleted` / `is_archived`) carry a fresh timestamp, so they propagate instead of being resurrected by another device.
- Records created on two devices are combined by `id` (users by email); on timestamp ties the local copy is kept.
- Offline edits stay on the device and sync when the connection returns. The header badge shows **Synced**, **Syncing**, **Offline**, **Sync error**, or **Ready**.
- Local cache file blobs (when Cloudinary is not configured) are never uploaded into the GitHub database — only metadata is stored and the file shows as "Local only" on other devices.

## Security notes (honest scope)
- This is a static-site app on GitHub Pages: there is **no server that can enforce access control**. The login screen gates the UI, and data privacy depends on the **data repository being private** and the **GitHub token remaining secret** in the owner's browser. Anyone with the token or repo access can read the database; anyone who guesses the site URL only sees the login screen.
- Passwords and recovery codes are stored only as salted **PBKDF2-SHA256** hashes (120,000 iterations) via Web Crypto on HTTPS/localhost. Plaintext passwords are never stored or synced.
- The database file on GitHub contains the account hashes and data. Keep the data repo private and never put the token in `.env`, source code, or repository variables.
- Use a fine-grained token limited to the single data repository with **Contents: Read and write**, and rotate it if a device is lost.

## Local development
```bash
cd client
npm install
npm run dev        # Vite dev server
npm run build      # build client/dist

# from repo root
npm run build      # builds client and syncs output to repo root for Pages
```

## Troubleshooting
| Symptom | Fix |
| --- | --- |
| Header shows **Sync error** / "token is invalid or expired" | Generate a new fine-grained token and paste it in Settings. |
| "Data repository or database file not found" | Check owner/repo name, branch, and that the token has Contents read/write access to the private repo. |
| Changes do not appear on the second device | Tap **Sync Now** on both devices, or wait for the 1.5 s auto-sync debounce on the device that made the change. |
| Forgot password | On the login screen choose **Forgot password?**, enter email + recovery code + new password. |
| Lost recovery code | Reset the password from a device that is still signed in (Settings → Change Password), or edit/replace the account in the private data repo (hashes only). |
| Cloudinary upload fails | Verify cloud name + unsigned preset; files are kept locally (≤ 1.5 MB) until Cloudinary is configured. |
