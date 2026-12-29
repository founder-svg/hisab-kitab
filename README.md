# Hisab Kitab — Online Digital Khata & Party Ledger CRM

Online Khatabook-inspired Party Ledger, Cashbook, Billing & Cloud Drive web application built for **Android, iOS, Windows, and MacBook**, hosted on **GitHub Pages** (`founder-svg/hisab-kitab`) with **Cloudinary Drive** (25 GB free) and **GitHub / Supabase** cloud database sync.

## Features
- **Parties Module (Customers & Suppliers)**: Track **You Will Get ₹** (Green), **You Will Give ₹** (Red), and Net Balance with search and filters.
- **Party Ledger Detail**: Chronological **YOU GAVE ₹** / **YOU GOT ₹** entries with running balance, WhatsApp payment reminders (with UPI deep-link), bill/receipt attachments, and printable statements.
- **Daily Cashbook**: Track daily Cash In & Cash Out.
- **Bills & Invoices**: Create GST/Non-GST Sale & Purchase bills and auto-post due amounts to Party Ledger.
- **Cloudinary Drive**: 25 GB free cloud storage for bills, receipts, and documents.
- **GitHub-as-Database & Supabase**: Push/Pull your JSON database directly to `founder-svg/hisab-kitab` (`data/hisab-kitab-db.json`) or connect Supabase PostgreSQL using `database/schema.sql`.
- **Cross-Platform PWA**: Installable on Android, iOS (Safari Add to Home Screen), Windows, and MacBook.

## Custom Domain Setup
1. Create a `CNAME` file in the repo root containing your domain (e.g., `hisab.yourdomain.com`).
2. In **GitHub Repo → Settings → Pages**, set Source to **GitHub Actions** and add your custom domain.
3. Point your DNS `CNAME` record to `founder-svg.github.io`.
