import { describe, expect, it } from 'vitest';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
  IFLA_AI_MODEL_CARD,
  buildExplainableRecommendations,
  buildMetadataFusedQueryText,
  decomposeAndAnswerRag,
  expandCrossScriptQueries,
  rerankWithSerendipityILD,
  suggestAnnifSubjects,
  transliterateIndicToLatin,
} from '../frontend/src/domain/index.ts';
import {
  parseIso2709BinaryRecords,
  serializeBooksToIso2709,
} from '../frontend/src/services/marc21Binary.ts';
import {
  buildBagItZipArchive,
  computeSha256Hex,
} from '../frontend/src/services/preservationBagIt.ts';
import {
  formatTimeMMSS,
  parseSmilMediaOverlays,
  parseWebVttCues,
  reconcileOcrWithCatalog,
  searchOcrPages,
} from '../frontend/src/services/ocrAndMedia.ts';
import {
  buildCounterR51JsonReport,
  parseKbartPhase3Tsv,
} from '../frontend/src/services/openApisExtended.ts';
import {
  buildEscPosBinaryBuffer,
  buildEscPosPlainPreview,
} from '../frontend/src/services/hardwareAndAuthApis.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Phase 4–6 Capabilities: Scholarly AI, Indic Transliteration, MARC21, BagIt, ERM & Consortia', () => {
  it('supports arXiv:2601 metadata fusion, arXiv:2606 multi-hop RAG, XGPRec rationale, ILD serendipity, Annif & IFLA card', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const engine = new CatalogSearchEngine(db);
    const catalog = engine.getAll();

    const sample = db.books[0]!;
    const fused = buildMetadataFusedQueryText(sample);
    expect(fused).toContain(`[TITLE] ${sample.title}`);
    expect(fused).toContain(`[CALL] ${sample.call_number}`);

    const rag = decomposeAndAnswerRag(
      'How do consensus algorithms connect to Indian public policy or statecraft?',
      catalog,
      db.book_relations ?? [],
      db.authority_terms ?? []
    );
    expect(rag.steps.length).toBeGreaterThanOrEqual(2);
    expect(rag.sources.length).toBeGreaterThan(0);
    expect(rag.answerSummary.length).toBeGreaterThan(20);

    const recs = buildExplainableRecommendations(
      catalog[0]!,
      catalog,
      db.book_relations ?? [],
      4
    );
    expect(recs.length).toBeGreaterThan(0);
    expect(recs[0]!.pathRationale.length).toBeGreaterThan(0);

    const serendipitous = rerankWithSerendipityILD(catalog, 0.65);
    expect(serendipitous).toHaveLength(catalog.length);

    const annif = suggestAnnifSubjects(
      'Distributed Consensus in Replicated Raft Systems',
      'Kautilya governance and information retrieval evaluation across MARC catalogs.',
      db.authority_terms ?? []
    );
    expect(annif.length).toBeGreaterThan(0);
    expect(IFLA_AI_MODEL_CARD).toHaveLength(5);
  });

  it('transliterates Indic scripts to Latin phonetic search variants and filters EPUB A11y facets', () => {
    const latin = transliterateIndicToLatin('चाणक्य नीति');
    expect(latin.toLowerCase()).toContain('chanaky');
    const expanded = expandCrossScriptQueries('अर्थशास्त्र');
    expect(expanded.length).toBeGreaterThan(1);

    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const engine = new CatalogSearchEngine(db);
    const a11yRes = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      accessibilityFeature: 'Screen-Reader Ready',
      hazardFreeOnly: true,
    });
    expect(a11yRes.items.length).toBeGreaterThan(0);
    const navRes = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      accessibilityFeature: 'structuredNavigation',
      hazardFreeOnly: true,
    });
    expect(navRes.items.length).toBeGreaterThan(0);
  });

  it('round-trips books cleanly through binary ISO 2709 MARC21 (.mrc) records', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const slice = db.books.slice(0, 2);
    const mrcBytes = serializeBooksToIso2709(slice);
    expect(mrcBytes.length).toBeGreaterThan(100);
    expect(mrcBytes).toContain(0x1d);

    const parsed = parseIso2709BinaryRecords(mrcBytes);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]!.isbn13).toBe(slice[0]!.isbn_13);
    expect(parsed[0]!.title).toContain(slice[0]!.title.slice(0, 12));
  });

  it('computes SHA-256 digests and packages valid RFC 8493 BagIt .zip archives', async () => {
    const digest = await computeSha256Hex('nalanda-premis-fixity-payload');
    expect(digest).toMatch(/^[a-f0-9]{64}$/);

    const zipBytes = await buildBagItZipArchive('nalanda-test-bag', [
      { relativePath: 'metadata/books.json', content: '{"count":12}' },
    ]);
    // Local file header magic bytes PK\x03\x04
    expect(zipBytes[0]).toBe(0x50);
    expect(zipBytes[1]).toBe(0x4b);
    expect(zipBytes[2]).toBe(0x03);
    expect(zipBytes[3]).toBe(0x04);
    const textView = new TextDecoder('ascii').decode(zipBytes);
    expect(textView).toContain('bagit.txt');
    expect(textView).toContain('manifest-sha256.txt');
  });

  it('parses WebVTT oral history cues, SMIL media overlays, IIIF OCR bounding boxes & BiblioPage repairs', () => {
    const cues = parseWebVttCues(
      'WEBVTT\n\n00:01:05.000 --> 00:01:12.500\nOral testimony from Dr. Kalam at ISRO.\n'
    );
    expect(cues).toHaveLength(1);
    expect(cues[0]!.startSec).toBe(65);
    expect(cues[0]!.endSec).toBe(72.5);
    expect(formatTimeMMSS(65)).toBe('01:05');

    const smil = parseSmilMediaOverlays(
      '<smil><body><par id="p1" data-excerpt="Chapter One"><text src="c1.xhtml#p1"/><audio src="a.mp3" clipBegin="00:00" clipEnd="00:08"/></par></body></smil>'
    );
    expect(smil).toHaveLength(1);
    expect(smil[0]!.clipEndSec).toBe(8);

    const hits = searchOcrPages(
      [
        {
          page: 1,
          text: 'Raft consensus replication safety.',
          boxes: [{ x: 10, y: 20, w: 15, h: 5, text: 'Consensus' }],
        },
      ],
      'consensus'
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]!.boxes).toHaveLength(1);

    const repaired = reconcileOcrWithCatalog(
      'Kautilya Arthashasra fn distributed rnodels',
      ['Arthashastra', 'Kautilya', 'Models']
    );
    expect(repaired.correctedText).toContain('Arthashastra');
    expect(repaired.correctedText).toContain('in distributed');
    expect(repaired.corrections.length).toBeGreaterThanOrEqual(1);
  });

  it('parses KBART Phase III TSV holdings and builds COUNTER R5.1 JSON + ESC/POS thermal receipt buffers', () => {
    const kbartRows = parseKbartPhase3Tsv(
      'publication_title\tprint_identifier\tonline_identifier\tdate_first_issue_online\tcoverage_depth\tembargo_info\taccess_type\till_electronic_permitted\nIndian Journal of Systems\t1234-5678\t9876-5432\t2021-01\tFulltext\t0 days\tOA_Gold\ttrue\n'
    );
    expect(kbartRows).toHaveLength(1);
    expect(kbartRows[0]!.access_type).toBe('OA_Gold');
    expect(kbartRows[0]!.ill_electronic_permitted).toBe(true);

    const r51 = buildCounterR51JsonReport('TR_B1', [
      {
        id: 'stat-1',
        stat_month: '2026-06',
        genre: 'Distributed Systems',
        borrow_count: 14,
        k_threshold: 5,
      },
    ]);
    expect(r51.Report_Header.Release).toBe('5.1');
    expect(r51.Report_Items[0]!.Count).toBe(14);

    const slip = buildEscPosPlainPreview({
      libraryName: 'Nalanda Library',
      receiptType: 'TRANSIT_SLIP',
      memberName: 'Ananya Iyer',
      memberCode: 'MEM-003',
      itemTitle: 'Effective Java',
      barcode: '9780134685991-02',
      branch: 'Digital Commons',
      dueDateLabel: 'Route -> Main Granthalaya',
      transactionId: 'TRN-20260601-0001',
    });
    expect(slip).toContain('TRANSIT SLIP');
    const escBytes = buildEscPosBinaryBuffer({
      libraryName: 'Nalanda Library',
      receiptType: 'CHECKOUT',
      memberName: 'Ananya Iyer',
      memberCode: 'MEM-003',
      itemTitle: 'Effective Java',
      barcode: '9780134685991-01',
      branch: 'Main Granthalaya',
      dueDateLabel: '2026-06-15',
      transactionId: 'LN-20260601-0001',
    });
    expect(escBytes[0]).toBe(0x1b);
    expect(escBytes[1]).toBe(0x40);
  });

  it('executes Floating/InTransit returns, Liability Waiver gating, PDA auto-PO, Reading Streaks, Households, Homebound & PREMIS fixity', async () => {
    const svc = new DemoLibraryService();
    svc.resetDemoData?.();

    // 1. Floating copy return vs non-floating In-Transit slip return
    svc.switchDemoRole(DEMO_USER_IDS.admin);
    const floatingRet = await svc.returnCopyWithBranch(
      'c1111111-1111-4111-8111-111111111002',
      'Digital Commons'
    );
    expect(floatingRet.copy.transit_status).toBe('Floating');
    expect(floatingRet.copy.current_branch).toBe('Digital Commons');

    const transitRet = await svc.returnCopyWithBranch(
      'c1111111-1111-4111-8111-111111111003',
      'Digital Commons'
    );
    expect(transitRet.copy.transit_status).toBe('InTransit');
    expect(transitRet.copy.transit_slip_code).toMatch(/^TRN-/);

    // 2. Liability waiver enforcement for patron equipment checkout
    svc.switchDemoRole(DEMO_USER_IDS.vikram);
    await expect(
      svc.checkoutEquipment('cccccccc-cccc-4ccc-8ccc-dddddddddd03')
    ).rejects.toThrow(/waiver/i);
    await svc.signEquipmentWaiver(
      'cccccccc-cccc-4ccc-8ccc-dddddddddd03',
      'Vikramaditya Rao',
      'signed:2026-06-01T10:00:00.000Z'
    );
    const eqLoan = await svc.checkoutEquipment('cccccccc-cccc-4ccc-8ccc-dddddddddd03');
    expect(eqLoan.status).toBe('Active');

    // 3. Makerspace 3D print job queue + status update
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const job = await svc.submitMakerspaceJob({
      equipmentId: 'cccccccc-cccc-4ccc-8ccc-cccccccccc99',
      jobTitle: 'Tactile Braille Map',
      estimatedMinutes: 60,
      materialGrams: 25,
    });
    expect(job.calculated_fee).toBe(65);
    svc.switchDemoRole(DEMO_USER_IDS.librarian);
    const doneJob = await svc.updateMakerspaceJobStatus(job.id, 'Completed');
    expect(doneJob.status).toBe('Completed');

    // 4. PDA preview auto-triggers Purchase Order when threshold reached
    const pdaRes = await svc.recordPdaPreview('11111111-1111-4111-8111-111111111112');
    expect(pdaRes.pdaPreviewCount).toBe(3);
    expect(pdaRes.autoPoTriggered).toBe(true);

    // 5. Reading session streak, household linking, homebound delivery, W3C annotation & PREMIS audit
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const log = await svc.logReadingSession({
      bookId: '11111111-1111-4111-8111-111111111101',
      minutesRead: 35,
      pagesRead: 24,
      notes: 'Reviewed streams chapter',
    });
    expect(log.pages_read).toBe(24);
    const linked = await svc.linkHouseholdMember('MEM-004', 'Adult');
    expect(linked.household_id).toBe(DEMO_USER_IDS.ananya);

    const delivery = await svc.requestHomeboundDelivery({
      bookTitle: 'Godaan',
      routeName: 'South Outreach Loop',
    });
    expect(delivery.status).toBe('Queued');

    const anno = await svc.saveWebAnnotation({
      bookId: '11111111-1111-4111-8111-111111111101',
      motivation: 'highlighting',
      selector: { type: 'TextQuoteSelector', exact: 'Static factory methods', page: 2 },
      bodyValue: 'Key JVM pattern',
      visibility: 'Private',
    });
    expect(anno.motivation).toBe('highlighting');

    svc.switchDemoRole(DEMO_USER_IDS.admin);
    const audit = await svc.runPremisFixityAudit();
    expect(audit.checkedObjects).toBeGreaterThan(0);
  });
});
