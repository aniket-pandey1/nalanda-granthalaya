# Nalanda Library (nalanda-granthalaya)

> **Serverless Full-Stack Library Management System** deployed on **GitHub Pages + GitHub Actions** and backed by **Supabase Free-Tier PostgreSQL (`ap-south-1`, Mumbai)**.

- **Live App**: [https://aniket-pandey1.github.io/nalanda-granthalaya/](https://aniket-pandey1.github.io/nalanda-granthalaya/)
- **Repository**: [https://github.com/aniket-pandey1/nalanda-granthalaya](https://github.com/aniket-pandey1/nalanda-granthalaya)

---

## Key Features

- **Catalog Search & Discovery (`Catalog`)**: Full-text + fuzzy trigram search (`tsvector` + GIN + `pg_trgm`) across genres, formats, publication years, languages, ISBN, and call numbers, pre-seeded with Indian classics (*Godaan (गोदान)*, *Gitanjali (गीतांजलि)*, *Malgudi Days*, *The Discovery of India*, *Wings of Fire*, *The Arthashastra (अर्थशास्त्र)*, *Train to Pakistan*, *Chanakya Neeti (चाणक्य नीति)*) alongside foundational software engineering books.
- **Patron Self-Service Portal (`My Library`)**: Active loans, borrow requests, due dates, loan renewals, FIFO waitlist holds, synced reading list, and notifications.
- **Dedicated Authentication Pages (`#login`, `#register`, `#admin-login`, `#connection`)**: Separate full-page portals for **User Login / Register** (with email confirmation status + resend handling and GitHub OAuth), **Admin & Librarian Login** (with post-login PostgreSQL role verification), and **Connection / Demo Sandbox** switching.
- **Librarian Operations Desk (`Librarian Desk`)**: Approve/decline patron borrow requests, check out and return individual copies (`COPY-1001`..), scan barcodes/ISBNs via camera or USB scanner (`html5-qrcode`), and manage partial payments or fine waivers in `INR`.
- **Analytics, Audit & System Policies (`Analytics & Policies`)**: SQL-aggregated KPIs, circulation charts, append-only PostgreSQL audit logs, bulk CSV/JSON import-export (`Zod`-validated), and configurable `library_settings` policies (`14`-day loans, `INR 5/day` late fee, `INR 250` cap, `INR 100` block threshold, `48`-hour hold pickup window).
- **Live Cloud & Local Sandbox Modes (`Supabase Live` / `Demo Sandbox`)**: Connects to cloud Supabase when configured, or allows instant client-side evaluation via the interactive Role Switcher (`Public Guest`, `Patron`, `Librarian`, `Admin`).

---

## Tech Stack & Architecture

| Layer | Technology |
| --- | --- |
| **Frontend SPA / PWA** | React 19, TypeScript (`strict`), Vite 6, Tailwind CSS v4, Zod, Fuse.js, PapaParse, html5-qrcode, Lucide Icons, Web App Manifest + Service Worker |
| **Cloud Database** | Supabase PostgreSQL 17.12 (`books`, `copies`, `members`, `loans`, `reservations`, `fines`, `reading_lists`, `notifications`, `library_settings`, `audit_logs`) |
| **Serverless Logic** | Transactional PL/pgSQL RPCs (`SELECT ... FOR UPDATE` row locks) + `notify-patrons` Deno Edge Function + `book-covers` Storage bucket (200 KiB limit) |
| **Security** | Per-table RLS isolating member PII, unexposed `private` schema helpers, explicit `REVOKE/GRANT` RPC permissions, append-only `audit_logs`, client-side key guard blocking `service_role` and `sb_secret_` keys |
| **CI/CD & Automation** | GitHub Actions (`deploy-pages.yml`, `db-migrate.yml`, `daily-overdue-cron.yml`, `weekly-db-backup.yml`) + GitHub Pages |

### Database Migrations (`supabase/migrations/`)

1. `202612120001_initial_schema.sql` — Extensions (`pgcrypto`, `pg_trgm` in `extensions`), custom enums, core tables, weighted `search_tsv` trigger, and partial unique/GIN indexes.
2. `202612120002_rls_and_storage.sql` — `private` security helper functions, least-privilege grants, RLS policies across all 10 tables, and `book-covers` storage bucket policies.
3. `202612120003_triggers_and_rpcs.sql` — Auth profile trigger, member column guard, audit log triggers, catalog search, circulation (`checkout_copy`, `return_copy`, `renew_loan`, `submit_borrow_request`, `approve_borrow_request`, `reject_borrow_request`), FIFO holds (`place_hold`, `cancel_hold`), fines (`record_fine_payment`, `waive_fine`), daily overdue processor, and KPI RPCs.
4. `202612120004_default_settings_and_catalog.sql` — Idempotent singleton policy row and starter 12-title / 16-copy catalog.
5. `202612120005_security_and_performance_hardening.sql` — Defense-in-depth `auth.role()` guard on `process_overdue_loans`, explicit `REVOKE ALL ... FROM PUBLIC, anon` on non-public RPCs, and covering indexes on foreign keys.
6. `202612120006_english_ui_terms.sql` — Normalizes singleton branding, genres, copy shelf locations, signup codes, and notification text to clean English UI terms while retaining the `Nalanda` collection and `INR` defaults.

---

## Repository Structure

```text
├── .github/workflows/
│   ├── deploy-pages.yml         # Typecheck, Vitest tests, Vite build & GitHub Pages deploy
│   ├── db-migrate.yml           # Push SQL migrations to Supabase on changes to main
│   ├── daily-overdue-cron.yml   # Daily 00:05 UTC overdue scan, fine accrual & keep-alive
│   └── weekly-db-backup.yml     # Weekly compressed pg_dump backup artifact (90-day retention)
├── frontend/
│   ├── public/                  # PWA manifest.webmanifest, sw.js, icon.svg
│   ├── src/
│   │   ├── domain/              # Pure domain & circulation rules mirrored from SQL RPCs
│   │   ├── schemas/             # Zod schemas shared with unit tests
│   │   ├── pages/               # Catalog, Patron Portal, Librarian Admin, Analytics
│   │   └── services/            # Supabase client, data adapters, demo sandbox store
│   └── vite.config.ts
├── supabase/
│   ├── functions/notify-patrons/ # Edge Function sending due/overdue alerts via Resend
│   ├── migrations/              # Versioned PostgreSQL DDL, RLS, RPCs & starter catalog
│   ├── config.toml
│   └── seed.sql
└── tests/                       # Vitest test suites (circulation, fines, catalog, bulk transfer, RLS)
```

---

## Local Development

### 1. Install Dependencies & Run Tests
```bash
npm install
npm run typecheck
npm test
npm run test:coverage
```

### 2. Run Locally (Connected to Supabase or in Demo Sandbox)
To connect the Vite dev server to a Supabase project, copy `.env.example` into `frontend/.env` with your **public** project URL and publishable/anon key (never put `SUPABASE_SERVICE_ROLE_KEY` or `sb_secret_*` in client `.env` files):

```ini
# frontend/.env (gitignored)
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-publishable-or-anon-key
```

Then start the frontend dev server or build for production:
```bash
npm run dev
npm run build
```

For local containerized Supabase development (Docker / GitHub Codespaces):
```bash
npm run db:start
npm run db:reset
```

---

## Self-Hosting / Fork-to-Deploy Setup

1. **Provision Supabase Free-Tier Project**: Create a project on [supabase.com](https://supabase.com) and run the SQL files in `supabase/migrations/` (`0001`–`0007`).
2. **Configure Auth Redirects & Email Confirmation**:
   - Under **Authentication → URL Configuration**, set **Site URL** to your GitHub Pages URL (`https://<username>.github.io/<repo>/`) and allowlist `https://<username>.github.io/<repo>/**` under **Redirect URLs**.
   - Under **Authentication → Providers → Email**, disable **Confirm email** if you want new registrations to sign in immediately without SMTP confirmation links (matching `supabase/config.toml`).
   - Promote an initial administrator in Supabase SQL Editor (`UPDATE public.members SET role = 'admin' WHERE email = 'you@example.com';`).
3. **Configure GitHub Variables** (`Settings → Secrets and variables → Actions → Variables`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` *(public publishable or `anon` key only)*
   - `LIBRARY_FROM_EMAIL` *(optional sender address for email reminders)*
4. **Configure Optional Automation Secrets** (`Settings → Secrets and variables → Actions → Secrets`):
   - `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` *(for `db-migrate.yml`)*
   - `SUPABASE_SERVICE_ROLE_KEY` *(used strictly inside `daily-overdue-cron.yml`)*
   - `SUPABASE_DB_URL` *(used strictly inside `weekly-db-backup.yml`)*
   - `RESEND_API_KEY` *(optional transactional email delivery via `notify-patrons`)*
5. **Enable GitHub Pages**: `Settings → Pages → Build and deployment → Source: GitHub Actions`, then push to `main`.
