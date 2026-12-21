# Nalanda Library (nalanda-granthalaya)

> **Serverless Full-Stack Library Management System** deployed on **GitHub Pages + GitHub Actions** and backed by **Supabase Free-Tier PostgreSQL (`ap-south-1`, Mumbai)**.

- **Live App**: [https://aniket-pandey1.github.io/nalanda-granthalaya/](https://aniket-pandey1.github.io/nalanda-granthalaya/)
- **Repository**: [https://github.com/aniket-pandey1/nalanda-granthalaya](https://github.com/aniket-pandey1/nalanda-granthalaya)

---

## Key Features

- **Hybrid RRF AI, Knowledge Graph RAG, Agentic RAG-MCP Router, CiteCheck/CiteGuard, Conversational Advisor & Reference Desk (`Catalog`, `Ctrl+K`, `#book/<id>`)**: Full-text BM25 + fuzzy trigram (`tsvector` + `pg_trgm`) combined via **Reciprocal Rank Fusion (RRF)** with **384-dim `pgvector` neural embeddings** (`gte-small`), **`arXiv:2601` Metadata Prefix Fusion**, **`arXiv:2606` Decomposed Multi-Hop Graph RAG**, **`arXiv:2026` Adaptive Metadata Context Pruning & Strategy Selector**, **`arXiv:2505.03275` RAG-MCP Dynamic Tool Router & JSON-RPC 2.0 `mcp-catalog` Edge Endpoint + `/llms.txt`**, **`CiteCheck` / `CiteGuard-RAG` Citation Verification**, **`FairDiverse` Conversational Multi-Turn Critiquing Advisor**, **`arXiv:2508` / `arXiv:2512` PII Redaction Shield**, **`ColdRAG` Zero-History Gems**, **`XGPRec` Explainable Rationale Cards**, **SIGIR/JCDL Intra-List Diversity Serendipity Mix**, **`VuFind` Visual Browse Channels & Authority `See / See Also` Browser**, **`InvenioRDM v14` Dynamic Publication Date Facet Histogram**, **Series Sequencer**, **BKFNDr Indoor Stack Wayfinding**, **`SubjectsPlus` Research Guides**, **`Ask a Librarian` Auto-Triaged Virtual Reference**, **Deep-Facet Crawler Defense (`Code4Lib`)**, **SRU 2.0 / `CQL` Explain (`sru`)**, **IIIF Presentation v3.0 (`iiif-manifest`), IIIF Content Search 2.0 (`iiif-content-search`), IIIF Auth Flow 2.0 (`iiif-auth`) & IIIF Change Discovery API v1.0 (`iiif-change-discovery`)**, **DCMI `OpenWEMI` & Getty `Linked Art` (`CIDOC-CRM`) Exporters**, **`Koha 25.11` Group Holds & `CheckPrevCheckout`**, and multi-script **`EN / हिं / मर / বা / த`** UI support.
- **Accessible Reader, OPFS Offline Cabinet, W3C & Hypothesis `#xywh` Annotations, SMIL & Allmaps (`DigitalReaderModal`)**: Integrated PDF iframe, streaming **`epubjs`** `.epub` reader with **Print `page-list` Sync**, **SMIL Media Overlay Audio Read-Along**, HTML5 **Audiobook Player** (`1x–2x` speed, sleep timer), **Dyslexia / Bionic Typography**, **IIIF Content Search 2.0 Live Endpoint + OCR Bounding Boxes**, **Mukurtu 4 Cultural Protocol Access Gates**, **Allmaps GCP Historical Map Overlay**, **W3C Web Annotations (`oa:Annotation` JSON-LD) & Hypothesis 2D Folio `#xywh=percent` Fragment Selectors**, **EPUB Accessibility 1.1 JSON-LD Exporter**, **Browser OPFS Offline Vault**, and 1:1 **Controlled Digital Lending (CDL)** seats.
- **Reading Rooms, 1-on-1 Appointments, Holiday Calendar & Book Clubs (`Spaces & Clubs`, `#community`)**: Real-time **Study Desk & Collaborative Pod Booking** with **Weekly Recurring Reservations (2–4 weeks)**, 15-minute no-show auto-release & live occupancy indicator, **1-on-1 Librarian / Tech-Help Consultations**, **Service-Point Holiday Closure Calendar**, staff **Maintenance Blackout slots**, `.ics` calendar exports, QR check-in, capacity-locked **Book Clubs & Events**, and **Donate a Book** intake.
- **Self-Checkout Kiosk, ISO 28560-2 RFID & NCIP, Hardware ESC/POS, Kits, Passes & Makerspace (`Self-Kiosk`, `#kiosk`)**: 2-tap touch QR Member Card + Copy Barcode self-checkout with **IndexedDB offline outbox replay**, **WebUSB / WebSerial 80mm `ESC/POS` Thermal Receipt Printing**, **WebAuthn FIDO2 Passkeys**, **ISO 28560-2 HF RFID Tag & AFI Security Bit Encoder/Decoder**, **NISO Z39.83 NCIP Bridge (`ncip`)**, **Digital Liability Waiver Enforcement** for **Equipment Lending**, **Book Club in a Bag Kits & Museum Entry Passes** with preventative maintenance alerts, **Community Heirloom Seed Library**, **BKFNDr Walk-Up Wayfinding Finder**, **Makerspace 3D-Print Job Queue** (per-minute + filament pricing), and **SIP2 Bridge (`sip2-bridge`)**.
- **Academic Commons, InvenioRDM Versioning/Tombstones, Retraction Watch, Open Policy Finder, `ONOS` & `DSpace 9` OpenAlex Claims (`Academic Commons`, `#academic`)**: Faculty **Course Reserves** (`2-Hour` / `24-Hour` / `3-Day`) with **Talis Aspire Term Rollover & Archival**, **Institutional Repository** with **Record Versioning & Concept DOI Parent Lineage + Compare Revisions Diff (`v1 ↔ v2`), 30-Day Modification Window & Persistent DOI Tombstones**, **Crossref + Retraction Watch Integrity Scanner**, **Jisc Open Policy Finder (ex-Sherpa Romeo) OA Self-Archiving Checker**, **India `ONOS` (One Nation One Subscription) & APC Eligibility Checker**, **DSpace 9 / `IRINS` 1-Click OpenAlex Claim & CERIF Funder Importer**, **CRediT Taxonomy + ROR Organization Lookup + Supplement Previews + OAI-PMH 2.0 + RO-Crate 1.3 JSON-LD + RFC 9264 FAIR Signposting Level 2 (`signposting`) + `F-UJI` / RDA 16-Metric FAIR Grader + DataCite v4.5 XML + LoC METS XML + Software Heritage `SWHID` + Live `CiteCheck` DOI Verifier + `Request-a-Copy` Embargo Workflow + COAR Notify W3C LDN (`coar-notify`) + Make Data Count & SCHOLIX links + Local Contexts TK/BC Labels**, **OHMS Oral History WebVTT Synchronizer**, **Archival EAD3 Hierarchical Finding Aids**, **OpenCitations `COCI` / Crossref & INFLIBNET IRINS/VIDWAN Profiles**, federated **OpenAlex / DOAB / DOAJ / Unpaywall** search, **DELNET ILL**, and **ISO 18626:2021 Webhook (`iso-18626`)**.
- **Patron Self-Service Portal (`My Library`)**: Active loans with **Holiday-Aware Due Dates, High-Demand Item Recalls (`RETURN_RECALLED_ITEM`), `Claims Returned` & `Declared Lost` Self-Service**, **FOLIO Automated Patron Block Status**, **Proxy Borrower Delegation & Authorized Hold Pickup Wallet (`PROXY-XXXX`)**, **Chapter / Article Scan-on-Demand Tracker (`20%` Fair-Use budget)**, **24/7 Smart Pickup Locker OTP PIN & Curbside Bay Arrival Staging**, **Vacation Hold Freeze/Thaw (`toggle_hold_freeze`)**, **India DPDP Act §8(7) & GDPR Art. 17/20 Data Sovereignty Vault (JSON Takeout Export, Granular Consent Ledger & Right-to-Erasure RPC)**, **Saved Search Alerts**, **Virtual Reference Ticket Tracker**, **1-Click Zotero BibTeX & CSL-JSON Shelf Export**, **Daily Reading Session Logs & Streaks**, **Household Family Linked Cards & Age-Tiers**, **Homebound Mail/Route Delivery Requests**, **Marrakesh Treaty Print-Disability Verification Badge**, **OPFS Offline Book Cabinet**, **StoryGraph Personal Reading Charts**, **Reading Challenge Bingo**, **Auto-Purge Loan History**, **WebAuthn Passkey Enrollment**, QR Library Card, Goodreads CSV importer, and **UPI QR + Patron `UTR` Reference Submission**.
- **Librarian Operations Desk, POS Shifts, FYRO, Conservation Lab, Unsub, OCFL & Audit (`Librarian Desk`)**: Barcode scanner (`html5-qrcode`), **Koha POS Cash Register Drawer & Z-Report Shift Reconciliation**, **FOLIO Finance Fiscal Year Rollover (FYRO) & Encumbrance Carryover**, **Koha 26.05 Soft-Delete Recycle Vault & `audit_database` Catalog Integrity Health Audit**, **Move Holds & `Claims Returned` / `Aged to Lost` Desk Billing**, **Bodleian (2026) & KAUST `MOLE` Schema-Driven Cataloging Copilot**, **Koha `Bug 9762` Structured Circulation Restriction Overrides Ledger**, **Physical Conservation Lab & ASHRAE Vault Temp/RH Monitor**, **JCDL 2026 Cross-Format Scholarly URL Link-Rot Extractor & Wayback Preservation Checker**, **Aeon / FOLIO Closed-Stack Reading Room Call Slips & Article Scan Queues**, **Koha/Evergreen Batch Copy Modification (`batch_update_copies`)**, **OurResearch `Unsub` Big-Deal Unbundling & Cost-Per-Paid-Use Simulator**, **Acquisitions Overdue Vendor Claiming & ISO 9735 EDIFACT (`ORDERS` / `CLAIM` / `INVOIC`)**, **Holiday Closure Manager**, **Mustache Notice Template Editor**, **Equipment Calibration Logs**, **Oxford Common File Layout (`OCFL v1.1`) SHA-512 Package Exporter & Validator**, **PRONOM (`PUID`) Obsolescence Risk Monitor**, **NISO TRACE AI Provenance Telemetry Ledger**, **ISO 2709 Binary MARC21 (`.mrc`)**, **Tesseract OCR + *BiblioPage* Repair**, **Floating Collections**, **ERM / KBART III / COUNTER R5.1**, **PREMIS / BagIt `.zip`**, **Virtual Reference Queue, Browsertrix Web Archive QA (`Memento`), SubjectsPlus Guide Publisher, Batch Member Status Actions**, plus **Library of Congress SRU**, **COinS / RIS / BibTeX / CSL-JSON / BIBFRAME**.
- **Analytics, Weeding, EAA Accessibility, ENSULIB & Audit (`Analytics & Policies`)**: SQL-aggregated KPIs, **`IFLA ENSULIB` Green Library Sustainability Scorecard (CO₂e & Paper Conservation)**, **`EPUB Accessibility 1.1` / EU EAA 2025 & ADA Title II Compliance Matrix**, **CREW / MUSTIE Weeding Advisor**, **Turnover & Demand Forecasting**, **$k$-Anonymous ($k \ge 5$) privacy-preserving subject trends**, append-only PostgreSQL audit logs, and **OPDS 1.2 + OPDS 2.0 (`opds-v2`) + COUNTER R5.1 SUSHI (`sushi-counter`) + ISO 18626 (`iso-18626`) + NCIP (`ncip`) + MCP (`mcp-catalog`) + OAI-PMH 2.0** Edge Functions.

---

## Tech Stack & Architecture

| Layer | Technology |
| --- | --- |
| **Frontend SPA / PWA** | React 19, TypeScript (`strict`), Vite 6, Tailwind CSS v4, Zod, Fuse.js, PapaParse, html5-qrcode, epubjs, QRCode + SVG Code 128B, Lucide Icons, Light/Dark Theme, Service Worker |
| **Cloud Database** | Supabase PostgreSQL 17.12 (`books`, `copies`, `copy_condition_logs`, `members`, `loans`, `item_recalls`, `anonymous_circulation_stats`, `reservations`, `fines`, `reading_lists`, `book_reviews`, `book_suggestions`, `suggestion_upvotes`, `authority_terms`, `book_relations`, `library_exhibits`, `exhibit_items`, `reading_challenges`, `challenge_entries`, `cdl_loans`, `equipment_items`, `equipment_loans`, `equipment_waivers`, `equipment_maintenance_logs`, `equipment_bundles`, `courses`, `course_reserve_items`, `vendors`, `fiscal_budgets`, `purchase_orders`, `acquisition_claims`, `serial_subscriptions`, `serial_issues`, `serial_routing_lists`, `repository_items`, `repository_access_requests`, `ill_requests`, `web_annotations`, `oral_histories`, `archival_ead_nodes`, `reading_logs`, `homebound_deliveries`, `alternative_format_requests`, `marc_staging_batches`, `bulk_edit_profiles`, `erm_licenses`, `kbart_holdings`, `counter_usage_reports`, `preservation_objects`, `premis_events`, `preservation_trains`, `makerspace_jobs`, `diy_memory_lab_bookings`, `webauthn_credentials`, `subject_guides`, `coar_notifications`, `reference_tickets`, `saved_searches`, `web_archive_qa`, `library_holidays`, `librarian_appointments`, `notice_templates`, `ai_provenance_telemetry`, `reading_room_calls`, `circulation_overrides`, `patron_consent_records`, `proxy_authorizations`, `article_requests`, `pos_shifts`, `conservation_treatments`, `link_rot_audits`, `patron_incidents`, `shift_handovers`, `study_spaces`, `space_bookings`, `library_events`, `event_rsvps`, `club_discussions`, `book_donations`, `patron_book_notes`, `stocktake_audits`, `notifications`, `library_settings`, `audit_logs`) |
| **Serverless Logic** | Transactional PL/pgSQL RPCs (`SELECT ... FOR UPDATE`), privacy auto-purge & reading-streak triggers, Supabase Realtime publications, Edge Functions (`embed-book`, `notify-patrons`, `opds`, `opds-v2`, `opds-auth`, `oai-pmh`, `sip2-bridge`, `ncip`, `sushi-counter`, `iso-18626`, `signposting`, `coar-notify`, `sru`, `openurl`, `nlweb`, `activitypub`, `iiif-manifest`, `iiif-change-discovery`, `iiif-content-search`, `iiif-auth`, `mcp-catalog`), and `book-covers` / `book-files` / `copy-condition-photos` Storage buckets |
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
18. `202612200018_phase8_enterprise_fair_ai.sql` — Adds Book Club Kit / Museum Pass attributes, Software Heritage `swhid`, PRONOM `pronom_puid`/`format_risk`, 7 RLS tables (`library_holidays`, `equipment_maintenance_logs`, `librarian_appointments`, `notice_templates`, `acquisition_claims`, `repository_access_requests`, `ai_provenance_telemetry`), and `batch_update_copies()` bulk-edit RPC.
19. `202612200019_seed_phase8_data.sql` — Idempotent seed data for 2026 national holiday calendar, `KIT-CLUB-01` & `PASS-MUSEUM-01`, `notice_templates` (`hold_ready`, `pre_due_courtesy`, `overdue_notice`), `swhid`, PRONOM `fmt/18` format grading, and `ai_provenance_telemetry`.
20. `202612210020_phase9_enterprise_ncip_dpdp_recalls.sql` — Adds Smart Locker / Curbside fulfillment fields, recall metadata (`recalled_at`/`recall_due_date`), InvenioRDM repository versioning & Retraction Watch columns, 4 RLS tables (`item_recalls`, `reading_room_calls`, `circulation_overrides`, `patron_consent_records`), recall-aware `renew_loan()`, and transactional RPCs (`stage_reservation_fulfillment()`, `mark_curbside_arrived()`, `issue_item_recall()`, `execute_dpdp_erasure()`).
21. `202612210021_seed_phase9_data.sql` — Idempotent seed data for parent Concept DOIs (`10.5281/zenodo.1492025`), starter Reading Room call slip (`320.50954 KAU`), and initial DPDP consent preferences.
22. `202612210022_phase10_enterprise_research_edition.sql` — Adds Mukurtu cultural protocols & soft-delete columns (`cultural_protocol`, `deleted_at`/`deleted_by`), loan claim/lost billing fields, group-hold columns, repository DOI tombstones & CERIF grant/OpenAlex fields, 5 RLS tables (`proxy_authorizations`, `article_requests`, `pos_shifts`, `conservation_treatments`, `link_rot_audits`), and transactional RPCs (`update_loan_claim_status()`, `move_hold_target()`, `soft_delete_book()`, `restore_deleted_book()`, `execute_fiscal_year_rollover()`).
23. `202612210023_seed_phase10_data.sql` — Idempotent seed data for proxy pickup pass (`PROXY-9402`), ready chapter scan request, initial POS desk register shift, ASHRAE vault conservation log (`MylarEncapsulation`), and Wayback link-rot audit record.
24. `202612210025_phase11_global_federation_edition.sql` — Adds shelving hold policies, hard due dates, MARC 541 bookplate metadata, batch hold groups, OpenAIRE grants, research takedown/peer-review columns, virtual cards, global alert banners, 8 RLS tables (`patron_incidents`, `shift_handovers`, `diy_memory_lab_bookings`, `serial_routing_lists`, `alternative_format_requests`, `bulk_edit_profiles`, `preservation_trains`, `equipment_bundles`), and transactional RPCs (`issue_virtual_library_card()`, `fulfill_batch_group_hold()`, `pseudonymize_closed_loans()`, `track_eresource_click()`).
25. `202612210026_seed_phase11_data.sql` — Idempotent starter seed data for batch holds, serial routing lists, Sugamya DAISY alternative-format requests, bulk-edit profiles, preservation trains, DIY Memory Lab digitization bookings, and equipment bundles.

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
│   │   ├── coar-notify/         # W3C LDN / COAR Notify Protocol inbox endpoint
│   │   ├── sru/                 # SRU 2.0 / CQL Search & ZeeRex Explain XML endpoint
│   │   ├── iiif-manifest/       # Dynamic IIIF Presentation v3.0 JSON-LD Manifest endpoint
│   │   ├── iiif-change-discovery/ # IIIF Change Discovery API 1.0 ActivityStreams feed
│   │   ├── iiif-content-search/ # IIIF Content Search API 2.0 OCR AnnotationPage endpoint
│   │   ├── iiif-auth/           # IIIF Authorization Flow API 2.0 Probe Service endpoint
│   │   ├── ncip/                # ANSI/NISO Z39.83 NCIP v2.0 Consortial Responder
│   │   └── mcp-catalog/         # Model Context Protocol (JSON-RPC 2.0) discovery endpoint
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
