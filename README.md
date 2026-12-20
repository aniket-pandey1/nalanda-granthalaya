# Nalanda Library (nalanda-granthalaya)

> **Serverless Full-Stack Library Management System** deployed on **GitHub Pages + GitHub Actions** and backed by **Supabase Free-Tier PostgreSQL (`ap-south-1`, Mumbai)**.

- **Live App**: [https://aniket-pandey1.github.io/nalanda-granthalaya/](https://aniket-pandey1.github.io/nalanda-granthalaya/)
- **Repository**: [https://github.com/aniket-pandey1/nalanda-granthalaya](https://github.com/aniket-pandey1/nalanda-granthalaya)

---

## Key Features

- **Hybrid RRF AI, Knowledge Graph RAG, ColdRAG, Privacy Shield & Reference Desk (`Catalog`, `Ctrl+K`, `#book/<id>`)**: Full-text BM25 + fuzzy trigram (`tsvector` + `pg_trgm`) combined via **Reciprocal Rank Fusion (RRF)** with **384-dim `pgvector` neural embeddings** (`gte-small`), **`arXiv:2601` Metadata Prefix Fusion**, **`arXiv:2606` Decomposed Multi-Hop Graph RAG**, **`arXiv:2508` / `arXiv:2512` PII Redaction Shield**, **`ColdRAG` Zero-History Gems**, **`XGPRec` Explainable Rationale Cards**, **SIGIR/JCDL Intra-List Diversity Serendipity Mix**, **`VuFind` Visual Browse Channels**, **Series Sequencer**, **BKFNDr Indoor Stack Wayfinding**, **`SubjectsPlus` Research Guides**, **`Ask a Librarian` Auto-Triaged Virtual Reference**, **Saved Search Alerts**, **IFLA 2025 AI Transparency Card**, **Local Contexts TK/BC Labels**, and multi-script **`EN / हिं / मर / বা / த`** UI support.
- **Accessible Reader, OPFS Offline Cabinet, W3C & Hypothesis `#xywh` Annotations, SMIL & Allmaps (`DigitalReaderModal`)**: Integrated PDF iframe, streaming **`epubjs`** `.epub` reader with **Print `page-list` Sync**, **SMIL Media Overlay Audio Read-Along**, HTML5 **Audiobook Player** (`1x–2x` speed, sleep timer), **Dyslexia / Bionic Typography**, **IIIF Content Search OCR Bounding Boxes**, **Allmaps GCP Historical Map Overlay**, **W3C Web Annotations (`oa:Annotation` JSON-LD) & Hypothesis 2D Folio `#xywh=percent` Fragment Selectors**, **Browser OPFS Offline Vault**, and 1:1 **Controlled Digital Lending (CDL)** seats.
- **Reading Rooms, Study Pods & Book Clubs (`Spaces & Clubs`, `#community`)**: Real-time **Study Desk & Collaborative Pod Booking** with **Weekly Recurring Reservations (2–4 weeks)**, 15-minute no-show auto-release & live occupancy indicator, staff **Maintenance Blackout slots**, `.ics` calendar exports, QR check-in, capacity-locked **Book Clubs & Events**, and **Donate a Book** intake.
- **Self-Checkout Kiosk, Hardware ESC/POS, Makerspace, Seed Library & Stack Finder (`Self-Kiosk`, `#kiosk`)**: 2-tap touch QR Member Card + Copy Barcode self-checkout with **IndexedDB offline outbox replay**, **WebUSB / WebSerial 80mm `ESC/POS` Thermal Receipt Printing**, **WebAuthn FIDO2 Passkeys**, **Digital Liability Waiver Enforcement** for **Equipment Lending**, **Community Heirloom Seed Library**, **BKFNDr Walk-Up Wayfinding Finder**, **Makerspace 3D-Print Job Queue** (per-minute + filament pricing), and **SIP2 Bridge (`sip2-bridge`)**.
- **Academic Commons, FAIR Signposting, RO-Crate 1.3, COAR Notify & Make Data Count (`Academic Commons`, `#academic`)**: Faculty **Course Reserves** (`2-Hour` / `24-Hour` / `3-Day`) with **Talis Aspire Term Rollover & Archival**, **Institutional Repository** with **CRediT Taxonomy + ROR Organization Lookup + Supplement Previews + OAI-PMH 2.0 + RO-Crate 1.3 JSON-LD + RFC 9264 FAIR Signposting Level 2 (`signposting`) + COAR Notify W3C LDN (`coar-notify`) + Make Data Count & SCHOLIX links + Local Contexts TK/BC Labels**, **OHMS Oral History WebVTT Synchronizer**, **Archival EAD3 Hierarchical Finding Aids**, **OpenCitations `COCI` / Crossref & INFLIBNET IRINS/VIDWAN Profiles**, federated **OpenAlex / DOAB / DOAJ / Unpaywall** search, **DELNET ILL**, and **ISO 18626:2021 Webhook (`iso-18626`)**.
- **Patron Self-Service Portal (`My Library`)**: Active loans, **Vacation Hold Freeze/Thaw (`toggle_hold_freeze`)**, **Saved Search Alerts**, **Virtual Reference Ticket Tracker**, **1-Click Zotero BibTeX & CSL-JSON Shelf Export**, **Daily Reading Session Logs & Streaks**, **Household Family Linked Cards & Age-Tiers**, **Homebound Mail/Route Delivery Requests**, **Marrakesh Treaty Print-Disability Verification Badge**, **OPFS Offline Book Cabinet**, **StoryGraph Personal Reading Charts**, **Reading Challenge Bingo**, **Auto-Purge Loan History**, **WebAuthn Passkey Enrollment**, QR Library Card, Goodreads CSV importer, and **UPI QR + Patron `UTR` Reference Submission**.
- **Librarian Operations Desk & ERM / PREMIS / Web QA Workbench (`Librarian Desk`)**: Barcode scanner (`html5-qrcode`), **ISO 2709 Binary MARC21 (`.mrc`) Parser/Exporter**, **In-Browser Tesseract WASM OCR + *BiblioPage* Levenshtein Repair**, **Floating Collections & Cross-Branch In-Transit Slips**, **Patron-Driven Acquisition (PDA/DDA) Auto-PO Triggers**, **ERM Package Licenses, KBART Phase III TSV Importer, COUNTER R5.1 / SUSHI Exports & Vendor SLAs**, **OAIS PREMIS SHA-256 Fixity Audits & RFC 8493 BagIt `.zip` Export**, **Virtual Reference Staff Queue, COAR Notify LDN Ledger, Browsertrix Web Archive QA (`Memento` Link-Rot), SubjectsPlus Guide Publisher, Batch Member Status Actions**, plus **Library of Congress SRU**, **COinS / RIS / BibTeX / CSL-JSON / BIBFRAME**, Acquisitions POs & Serials.
- **Analytics, Weeding, Audit & Standards (`Analytics & Policies`)**: SQL-aggregated KPIs, **CREW / MUSTIE Weeding Advisor**, **Turnover & Demand Forecasting**, **$k$-Anonymous ($k \ge 5$) privacy-preserving subject trends**, append-only PostgreSQL audit logs, and **OPDS 1.2 + OPDS 2.0 (`opds-v2`) + COUNTER R5.1 SUSHI (`sushi-counter`) + ISO 18626 (`iso-18626`) + OAI-PMH 2.0** Edge Functions.

---

## Tech Stack & Architecture

| Layer | Technology |
| --- | --- |
| **Frontend SPA / PWA** | React 19, TypeScript (`strict`), Vite 6, Tailwind CSS v4, Zod, Fuse.js, PapaParse, html5-qrcode, epubjs, QRCode + SVG Code 128B, Lucide Icons, Light/Dark Theme, Service Worker |
| **Cloud Database** | Supabase PostgreSQL 17.12 (`books`, `copies`, `copy_condition_logs`, `members`, `loans`, `anonymous_circulation_stats`, `reservations`, `fines`, `reading_lists`, `book_reviews`, `book_suggestions`, `suggestion_upvotes`, `authority_terms`, `book_relations`, `library_exhibits`, `exhibit_items`, `reading_challenges`, `challenge_entries`, `cdl_loans`, `equipment_items`, `equipment_loans`, `equipment_waivers`, `courses`, `course_reserve_items`, `vendors`, `fiscal_budgets`, `purchase_orders`, `serial_subscriptions`, `serial_issues`, `repository_items`, `ill_requests`, `web_annotations`, `oral_histories`, `archival_ead_nodes`, `reading_logs`, `homebound_deliveries`, `marc_staging_batches`, `erm_licenses`, `kbart_holdings`, `counter_usage_reports`, `preservation_objects`, `premis_events`, `makerspace_jobs`, `webauthn_credentials`, `subject_guides`, `coar_notifications`, `reference_tickets`, `saved_searches`, `web_archive_qa`, `study_spaces`, `space_bookings`, `library_events`, `event_rsvps`, `club_discussions`, `book_donations`, `patron_book_notes`, `stocktake_audits`, `notifications`, `library_settings`, `audit_logs`) |
| **Serverless Logic** | Transactional PL/pgSQL RPCs (`SELECT ... FOR UPDATE`), privacy auto-purge & reading-streak triggers, Supabase Realtime publications, Edge Functions (`embed-book`, `notify-patrons`, `opds`, `opds-v2`, `oai-pmh`, `sip2-bridge`, `sushi-counter`, `iso-18626`, `signposting`, `coar-notify`), and `book-covers` / `book-files` / `copy-condition-photos` Storage buckets |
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
13. `202612200013_fix_anon_select_policies.sql` — Splits unauthenticated `TO anon` public read policies (`library_exhibits`, `exhibit_items`, `reading_challenges`, `repository_items`, `authority_terms`, `book_relations`, `courses`, `course_reserve_items`) from authenticated policies to eliminate `private.*` errors and advisor warnings.
14. `202612200014_archival_erm_preservation_consortia.sql` — Adds A11y 1.1 / IFLA LRM / OCR / SMIL / GCP / PDA metadata, floating & Seed Library copy attributes, 14 RLS tables (`web_annotations`, `oral_histories`, `archival_ead_nodes`, `reading_logs`, `equipment_waivers`, `homebound_deliveries`, `marc_staging_batches`, `erm_licenses`, `kbart_holdings`, `counter_usage_reports`, `preservation_objects`, `premis_events`, `makerspace_jobs`, `webauthn_credentials`), reading streak trigger, and transactional RPCs (`return_copy_with_branch`, `checkout_equipment` waiver gate, `record_pda_preview`, `run_premis_fixity_audit`, `get_counter_r51_summary`).
15. `202612200015_seed_phase456_data.sql` — Idempotent seed data for EPUB A11y 1.1, LRM URIs, SMIL media overlay, OCR folio bounding boxes, georeferenced GCPs, `PDA_Unowned` title, Floating & `SEED-MILLETS-01` Seed Library packet, `EQ-3DPRINT-01` makerspace tool, OHMS oral history, EAD3 hierarchy, ERM/KBART/COUNTER, and PREMIS fixity objects.
16. `202612200016_phase7_consolidate_features.sql` — Adds book series & `TK`/`BC` governance + Memento link-rot columns, reservation Vacation Hold Freeze (`is_frozen`, `frozen_until`), Course rollover archive columns, Make Data Count + `SCHOLIX` columns, 5 RLS tables (`subject_guides`, `coar_notifications`, `reference_tickets`, `saved_searches`, `web_archive_qa`), frozen-hold-aware `return_copy()`, `toggle_hold_freeze()`, `rollover_course_reserve()`, and `increment_repo_mdc_metric()`.
17. `202612200017_seed_phase7_data.sql` — Idempotent seed data for book series canon, Local Contexts `TK A` / `TK C` / `TK NC` / `BC P` labels, Memento snapshot links, Make Data Count metrics & SCHOLIX links, Subject Research Guides, COAR Notify LDN offer, and Web Archive QA log.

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
│   │   ├── opds-v2/             # OPDS 2.0 + RWP JSON catalog with EPUB A11y 1.1 metadata
│   │   ├── oai-pmh/             # OAI-PMH 2.0 Dublin Core repository harvester
│   │   ├── sip2-bridge/         # HTTPS SIP2 JSON bridge for RFID kiosks & desk scanners
│   │   ├── sushi-counter/       # COUNTER R5.1 OpenAPI SUSHI usage report endpoint
│   │   ├── iso-18626/           # ISO 18626:2021 Interlibrary Loan request webhook
│   │   ├── signposting/         # RFC 9264 FAIR Signposting Level 2 linkset+json endpoint
│   │   └── coar-notify/         # W3C LDN / COAR Notify Protocol inbox endpoint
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
