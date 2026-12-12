# Full-Stack Library Management System (GitHub + Supabase Free-Tier PostgreSQL)

A production-ready Library Management System deployed on **GitHub Pages + GitHub Actions** and backed by **Supabase Free-Tier PostgreSQL**.

## Architecture Highlights
- **Frontend SPA**: React 19, TypeScript (`strict`), Vite, Tailwind CSS v4, installable PWA (`manifest.webmanifest` + service worker).
- **Relational Database**: Supabase PostgreSQL 15+ (`books`, `copies`, `members`, `loans`, `reservations`, `fines`, `reading_lists`, `notifications`, `library_settings`, `audit_logs`).
- **Concurrency & ACID Safety**: Transactional PostgreSQL RPC functions (`checkout_copy`, `return_copy`, `renew_loan`, `submit_borrow_request`, `approve_borrow_request`, `place_hold`, `record_fine_payment`, `waive_fine`, `process_overdue_loans`) using `SELECT ... FOR UPDATE` row locks and partial unique indexes (`uniq_active_copy_loan`).
- **Security & Row-Level Security (RLS)**: Public catalog discovery via `anon` key; strict per-table RLS isolating patron PII (`auth.uid() = id`), staff operations (`librarian` / `admin`), and append-only `audit_logs`. `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_DB_URL` are strictly restricted to GitHub Actions Secrets.
- **Full-Text + Fuzzy Search**: PostgreSQL `tsvector` + GIN + `pg_trgm` trigram search (`search_books` RPC) and sub-50 ms client-side faceted exploration.
- **Interactive Demo Mode**: When `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are not set, the app runs a browser-local Demo Sandbox with an interactive Role Switcher (`Guest`, `Patron`, `Librarian`, `Admin`) for immediate evaluation.

## Fork-to-Deploy Setup (< 5 Minutes)
1. **Create Free Supabase Project**: Provision a free project at [supabase.com](https://supabase.com) and enable Email and/or GitHub OAuth under Authentication.
2. **Fork Repository & Add GitHub Variables** (`Settings → Secrets and variables → Actions → Variables`):
   - `VITE_SUPABASE_URL` — your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` — your Supabase public `anon` key
3. **Add GitHub Secrets** (`Settings → Secrets and variables → Actions → Secrets`):
   - `SUPABASE_ACCESS_TOKEN` — Supabase personal access token (for `db-migrate.yml`)
   - `SUPABASE_PROJECT_REF` — Supabase project reference ID
   - `SUPABASE_SERVICE_ROLE_KEY` — used only by `daily-overdue-cron.yml`
   - `SUPABASE_DB_URL` — PostgreSQL URI used only by `weekly-db-backup.yml`
   - `RESEND_API_KEY` *(optional)* — transactional email alerts in `notify-patrons`
4. **Enable GitHub Pages**: `Settings → Pages → Source: GitHub Actions`.
5. Push to `main`: `db-migrate.yml` pushes SQL migrations and `deploy-pages.yml` builds & publishes to `https://<username>.github.io/<repo>/`.

## Local Development
```bash
npm install
npm run typecheck
npm test
npm run dev
```

To run against local Supabase in Docker / GitHub Codespaces:
```bash
npx supabase start
npx supabase db reset
```
