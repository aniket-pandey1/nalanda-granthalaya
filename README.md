# Nalanda Library (nalanda-granthalaya)

> **Serverless Full-Stack Library Management System** deployed on **GitHub Pages + GitHub Actions** and backed by **Supabase Free-Tier PostgreSQL (`ap-south-1`, Mumbai)**.

- **Live App**: [https://aniket-pandey1.github.io/nalanda-granthalaya/](https://aniket-pandey1.github.io/nalanda-granthalaya/)
- **Repository**: [https://github.com/aniket-pandey1/nalanda-granthalaya](https://github.com/aniket-pandey1/nalanda-granthalaya)

---

## Key Features

- **Hybrid RRF AI, Knowledge Graph RAG, FRBR Grouping & Authority Discovery (`Catalog`, `Ctrl+K`, `#book/<id>`)**: Full-text BM25 + fuzzy trigram (`tsvector` + `pg_trgm`) combined via **Reciprocal Rank Fusion (RRF)** with **384-dim `pgvector` neural embeddings** (`gte-small`), **FRBR Work-level clustering** (`Group Editions`), **Authority Control synonym cross-references**, an interactive SVG **Knowledge Graph Explorer + Grounded Collection Q&A**, **Curated Digital Exhibits**, **StoryGraph Mood/Pace/Content-Warning filters**, **Multi-Branch holdings filters**, server-side pagination (`6 / 12 / 24` per page), and multi-script **`EN / हिं / मर / বা / த`** UI support.
- **Accessible Reader, Bionic Typography, TTS & Controlled Digital Lending (`DigitalReaderModal`)**: Integrated PDF iframe, streaming **`epubjs`** `.epub` reader, HTML5 **Audiobook Player** (`1x–2x` speed, `-15s/+30s` skip, sleep timer), **Dyslexia / OpenDyslexic typography**, **Bionic Reading** mode, browser **SpeechSynthesis Read-Along (`en-IN`/`hi-IN`)**, **IIIF Archival Folio zoom viewer**, private RLS margin notes, and 1:1 owned-copy **Controlled Digital Lending (CDL)** seats.
- **Reading Rooms, Study Pods & Book Clubs (`Spaces & Clubs`, `#community`)**: Real-time **Study Desk & Collaborative Pod Booking** with **Weekly Recurring Reservations (2–4 weeks)**, 15-minute no-show auto-release & live occupancy indicator, staff **Maintenance Blackout slots**, `.ics` calendar exports, QR check-in, capacity-locked **Book Clubs & Events**, and **Donate a Book** intake.
- **Self-Checkout Kiosk & Library of Things (`Self-Kiosk`, `#kiosk`)**: 2-tap touch QR Member Card + Copy Barcode self-checkout with **IndexedDB offline outbox replay**, **Equipment Lending** (laptops, Kindle readers, exam calculators), and an HTTPS **SIP2 Bridge (`sip2-bridge`)** endpoint for RFID desk scanners.
- **Academic Commons, Open Consortia & Interlibrary Loan (`Academic Commons`, `#academic`)**: Faculty **Course Reserves** (`2-Hour` / `24-Hour` / `3-Day`), **Institutional Theses & Exam Repository** with ORCID / DOI / Creative Commons + OAI-PMH 2.0 harvesting, federated **OpenAlex / DOAB / DOAJ / Unpaywall** search, **INFLIBNET IndCat / Shodhganga / NDLI** links, and **DELNET Interlibrary Loan** tracking.
- **Patron Self-Service Portal (`My Library`)**: Active loans, **StoryGraph Personal Reading Charts**, **Reading Challenge Bingo** grids, **Auto-Purge Loan History on Return** cryptographic anonymization toggle, opt-in ActivityPub/RSS shelf export, personalized recommendations, printable **Annual Reading Achievement Certificate**, QR Digital Library Card, Goodreads CSV importer, and **UPI QR + Patron `UTR` Reference Submission**.
- **Librarian Operations Desk (`Librarian Desk`)**: Barcode scanner (`html5-qrcode`), Library of Congress **HTTP SRU / MARCXML**, **COinS Z39.88 / RIS / BibTeX / CSL-JSON / BIBFRAME JSON-LD** bibliographic interchange, **Acquisitions Budgets & Encumbered Purchase Orders**, **Serials & Periodicals check-in**, offline Stocktake sync, Copy Condition claims, and UPI `UTR` settlement.
- **Analytics, Weeding, Audit & Standards (`Analytics & Policies`)**: SQL-aggregated KPIs, **CREW / MUSTIE Weeding Advisor**, **Turnover & Demand Forecasting**, **$k$-Anonymous ($k \ge 5$) privacy-preserving subject trends**, append-only PostgreSQL audit logs, and OPDS 1.2 + OAI-PMH 2.0 Edge Functions.

---

## Tech Stack & Architecture

| Layer | Technology |
| --- | --- |
| **Frontend SPA / PWA** | React 19, TypeScript (`strict`), Vite 6, Tailwind CSS v4, Zod, Fuse.js, PapaParse, html5-qrcode, epubjs, QRCode + SVG Code 128B, Lucide Icons, Light/Dark Theme, Service Worker |
| **Cloud Database** | Supabase PostgreSQL 17.12 (`books`, `copies`, `copy_condition_logs`, `members`, `loans`, `anonymous_circulation_stats`, `reservations`, `fines`, `reading_lists`, `book_reviews`, `book_suggestions`, `suggestion_upvotes`, `authority_terms`, `book_relations`, `library_exhibits`, `exhibit_items`, `reading_challenges`, `challenge_entries`, `cdl_loans`, `equipment_items`, `equipment_loans`, `courses`, `course_reserve_items`, `vendors`, `fiscal_budgets`, `purchase_orders`, `serial_subscriptions`, `serial_issues`, `repository_items`, `ill_requests`, `study_spaces`, `space_bookings`, `library_events`, `event_rsvps`, `club_discussions`, `book_donations`, `patron_book_notes`, `stocktake_audits`, `notifications`, `library_settings`, `audit_logs`) |
| **Serverless Logic** | Transactional PL/pgSQL RPCs (`SELECT ... FOR UPDATE`), privacy auto-purge triggers, Supabase Realtime publications, Edge Functions (`embed-book`, `notify-patrons`, `opds`, `oai-pmh`, `sip2-bridge`), and `book-covers` / `book-files` / `copy-condition-photos` Storage buckets |
| **Security** | Per-table RLS isolating member PII, split per-command staff policies, restricted Storage directory listing, unexposed `private` schema helpers, explicit `REVOKE/GRANT` RPC permissions, append-only `audit_logs`, client-side key guard |
| **CI/CD & Automation** | GitHub Actions (`deploy-pages.yml`, `e2e-playwright.yml`, `db-migrate.yml`, `daily-overdue-cron.yml`, `weekly-db-backup.yml`) + GitHub Pages |

### Database Migrations (`supabase/migrations/`)

1. `202612120001_initial_schema.sql` — Extensions (`pgcrypto`, `pg_trgm` in `extensions`), custom enums, core tables, weighted `search_tsv` trigger, and partial unique/GIN indexes.
2. `202612120002_rls_and_storage.sql` — `private` security helper functions, least-privilege grants, RLS policies across core tables, and `book-covers` storage bucket policies.
3. `202612120003_triggers_and_rpcs.sql` — Auth profile trigger, member column guard, audit log triggers, catalog search, circulation, FIFO holds, fines, daily overdue processor, and KPI RPCs.
4. `202612120004_default_settings_and_catalog.sql` — Idempotent singleton policy row and starter 12-title / 16-copy catalog.
5. `202612120005_security_and_performance_hardening.sql` — Defense-in-depth `auth.role()` guard on `process_overdue_loans`, explicit `REVOKE ALL ... FROM PUBLIC, anon` on non-public RPCs, and covering indexes on foreign keys.
6. `202612120006_english_ui_terms.sql` — Normalizes singleton branding, genres, copy shelf locations, signup codes, and notification text to clean English UI terms while retaining the `Nalanda` collection and `INR` defaults.
7. `202612120007_allow_auth_user_delete_cascade.sql` — Cascades clean `auth.users` deletion to `public.members` and sets optional staff attribution FKs `ON DELETE SET NULL` while keeping borrower financial ledger constraints `ON DELETE RESTRICT`.
8. `202612120008_library_enhancements.sql` — Adds `digital_url`, `upi_id`, `reading_goal_yearly`, reading shelves, `book_reviews`, `book_suggestions`, `suggestion_upvotes`, `book-files` Storage bucket, RLS policies, and Supabase Realtime publication.
9. `202612120009_community_spaces_reader_stocktake_pgvector.sql` — Installs `pgvector`, adds 64-dim book semantic concept embeddings + `match_books_semantic`, creates `study_spaces`, `space_bookings` (with `uniq_active_space_slot`), `library_events`, `event_rsvps` (atomic capacity + waitlist promotion), `club_discussions`, `book_donations`, owner-only `patron_book_notes`, and `stocktake_audits`.
10. `202612120010_rls_fix_branches_claims_utr_recurring_neural.sql` — Splits permissive staff `FOR ALL` RLS policies, restricts public Storage listing, adds `copy-condition-photos` bucket, multi-branch columns (`branch`), `copy_condition_logs` + `record_copy_damage_claim`, patron UPI `UTR` submission (`submit_fine_upi_reference`), recurring study pods & maintenance blackouts (`book_study_space_series`, `block_study_space_maintenance`), and 384-dim `embedding_384` + `match_books_neural`.
11. `202612200011_discovery_kg_storygraph_cdl_exhibits.sql` — Adds `match_books_hybrid_rrf` (BM25 + 384-dim `pgvector` RRF), FRBR `work_group_id`, StoryGraph mood/pace/content warnings/exam tracks, `authority_terms`, `book_relations`, `library_exhibits`, `exhibit_items`, `reading_challenges`, `challenge_entries`, and strict 1:1 `cdl_loans`.
12. `202612200012_academic_acquisitions_privacy_kiosk.sql` — Adds patron `auto_purge_loan_history` trigger + `anonymous_circulation_stats` ($k \ge 5$ cohorts), 15-min no-show study pod auto-release, `equipment_items`/`equipment_loans`, self-checkout `kiosk_checkout_by_codes`, `courses`/`course_reserve_items`, `vendors`/`fiscal_budgets`/`purchase_orders`, `serial_subscriptions`/`serial_issues`, `repository_items`, `ill_requests`, and `get_crew_weeding_candidates`.

---

## Repository Structure

```text
├── .github/workflows/
│   ├── deploy-pages.yml         # Typecheck, Vitest tests, Vite build & GitHub Pages deploy
│   ├── e2e-playwright.yml       # Headless Chromium Playwright E2E smoke suite
│   ├── db-migrate.yml           # Push SQL migrations to Supabase on changes to main
│   ├── daily-overdue-cron.yml   # Daily 00:05 UTC overdue scan, fine accrual & keep-alive
│   └── weekly-db-backup.yml     # Weekly compressed pg_dump backup artifact (90-day retention)
├── e2e/                         # Playwright E2E critical-path browser specs
├── frontend/
│   ├── public/                  # PWA manifest.webmanifest, sw.js, icon.svg
│   ├── src/
│   │   ├── domain/              # Pure domain & circulation rules mirrored from SQL RPCs
│   │   ├── schemas/             # Zod schemas shared with unit tests
│   │   ├── pages/               # Catalog, Patron Portal, Community, Librarian Desk, Analytics
│   │   └── services/            # Supabase client, data adapters, demo sandbox store, calendar export
│   └── vite.config.ts
├── supabase/
│   ├── functions/
│   │   ├── embed-book/          # Edge Function generating 384-dim gte-small embeddings
│   │   ├── notify-patrons/      # Edge Function sending due/overdue alerts via Resend
│   │   ├── opds/                # OPDS 1.2 Atom XML feed & OpenSearch descriptor
│   │   ├── oai-pmh/             # OAI-PMH 2.0 Dublin Core repository harvester
│   │   └── sip2-bridge/         # HTTPS SIP2 JSON bridge for RFID kiosks & desk scanners
│   ├── migrations/              # Versioned PostgreSQL DDL, RLS, RPCs & starter catalog
│   ├── config.toml
│   └── seed.sql
└── tests/                       # Vitest unit & integration test suites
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
