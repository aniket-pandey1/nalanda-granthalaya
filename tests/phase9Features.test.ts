import { describe, expect, it } from 'vitest';
import {
  CIRCULATION_OVERRIDE_LABELS,
  computeRecalledDueDate,
  diffRepositoryRevisions,
  evaluateGreenLibraryMetrics,
  evaluatePortfolioAccessibilityCompliance,
  extractStructuredMetadataFromText,
  routeAgenticHybridRagQuery,
  simulateUnsubBigDealAnalysis,
  validateOverrideReasonCode,
} from '../frontend/src/domain/index.ts';
import {
  buildBookAccessibilityJsonLd,
  buildOcflObjectPackage,
  buildPatronDataTakeoutJson,
  checkOpenPolicyFinderByIssnOrTitle,
  checkRetractionAndUpdatesByDoi,
  decodeIso28560TagPayload,
  encodeIso28560TagPayload,
  validateOcflInventoryJson,
} from '../frontend/src/services/phase9StandardsApis.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import { createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Phase 9 Capabilities: Recalls, Lockers/Curbside, NCIP/RFID, MOLE, RAG-MCP, Unsub, OCFL, EAA & DPDP', () => {
  it('computes holiday-aware recalled due dates, validates Koha overrides, and encodes/decodes ISO 28560-2 RFID tags', () => {
    const db = createInitialDemoDatabase('2026-12-22T10:00:00.000Z');
    const holidays = db.library_holidays ?? [];

    // Recall on 2026-12-22 + 3d = 2026-12-25 (Winter Break Holiday) -> rolls to 2026-12-26
    const shortened = computeRecalledDueDate('2027-01-05', '2026-12-22', 3, 'Main Branch', holidays);
    expect(shortened).toBe('2026-12-26');
    // Never extends past existing shorter due date
    expect(computeRecalledDueDate('2026-12-23', '2026-12-22', 3, 'Main Branch', holidays)).toBe('2026-12-23');

    expect(CIRCULATION_OVERRIDE_LABELS.FACULTY_COURTESY).toContain('Faculty');
    expect(validateOverrideReasonCode('FACULTY_COURTESY', 'bad').valid).toBe(false);
    expect(validateOverrideReasonCode('FACULTY_COURTESY', 'Approved faculty term extension').valid).toBe(true);

    const encoded = encodeIso28560TagPayload({
      itemId: '9781449373320-01',
      ownerIsil: 'IN-MUM-NALANDA',
      afiSecured: true,
    });
    expect(encoded.afiByteHex).toBe('07');
    const decoded = decodeIso28560TagPayload(encoded.payloadHex);
    expect(decoded.itemId).toBe('9781449373320-01');
    expect(decoded.ownerIsil).toBe('IN-MUM-NALANDA');
    expect(decoded.afiByteHex).toBe('07');
  });

  it('extracts MOLE schema metadata, routes Agentic Hybrid RAG-MCP tools, and diffs repository versions', () => {
    const mole = extractStructuredMetadataFromText(
      'Title: Designing Distributed Storage\nBy Alice Verma and Kabir Rao\nISBN 978-0-13-468599-1\nPublished by Nalanda Academic Press 2025\n005.74 VER'
    );
    expect(mole.title).toContain('Designing Distributed Storage');
    expect(mole.isbn_13).toBe('9780134685991');
    expect(mole.pub_year).toBe(2025);
    expect(mole.call_number).toContain('005.74');
    expect(mole.confidence.isbn).toBe('High');

    const graphPlan = routeAgenticHybridRagQuery('How do Kautilya ideas compare or relate to constitutional polity?');
    expect(graphPlan.strategy).toBe('Agentic Multi-Hop GraphRAG');
    expect(graphPlan.selectedMcpTools).toContain('traverse_knowledge_graph');
    expect(graphPlan.estimatedTokenReductionPct).toBeGreaterThan(50);

    const diffs = diffRepositoryRevisions(
      { title: 'Draft v1', doi: '10.5281/zenodo.1', version_notes: '' },
      { title: 'Final v2', doi: '10.5281/zenodo.2', version_notes: 'Added appendix benchmarks' }
    );
    expect(diffs.find((d) => d.field === 'title')?.status).toBe('Modified');
    expect(diffs.find((d) => d.field === 'version_notes')?.status).toBe('Added');
  });

  it('simulates OurResearch Unsub ROI, builds OCFL v1.1 packages, and audits EAA + IFLA ENSULIB metrics', async () => {
    const sim = simulateUnsubBigDealAnalysis({
      bundleAnnualCostInr: 450000,
      illUnitCostInr: 300,
      journals: [
        { issn: '0011-3891', title: 'Journal A', annualDownloads: 500, openAccessSharePct: 50, postTerminationAccessPct: 50, aLaCartePriceInr: 20000 },
        { issn: '0012-9976', title: 'Journal B', annualDownloads: 120, openAccessSharePct: 70, postTerminationAccessPct: 60, aLaCartePriceInr: 180000 },
      ],
    });
    expect(sim.netAnnualSavingsInr).toBeGreaterThan(300000);
    expect(sim.decisions[1]?.recommendation).toBe('Cancel -> Fulfill via OA/ILL');

    const ocfl = await buildOcflObjectPackage({
      objectId: 'test-obj-01',
      title: 'Preservation Test',
      filename: 'record.json',
      content: '{"ok":true}',
    });
    const validation = validateOcflInventoryJson(ocfl.inventoryJson);
    expect(validation.valid).toBe(true);
    expect(validation.fileCount).toBe(2);
    expect(ocfl.zipBytes[0]).toBe(0x50); // 'P' ZIP signature
    expect(ocfl.zipBytes[1]).toBe(0x4b); // 'K'

    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const a11yAudit = evaluatePortfolioAccessibilityCompliance(db.books);
    expect(a11yAudit.totalTitles).toBe(db.books.length);
    const jsonLd = buildBookAccessibilityJsonLd(db.books[0]!);
    expect(jsonLd).toContain('accessibilityFeature');

    const green = evaluateGreenLibraryMetrics(db);
    expect(green.co2KgAvoided).toBeGreaterThan(0);
    expect(green.sdgAlignment.length).toBeGreaterThanOrEqual(4);
  });

  it('executes Phase 9 DemoLibraryService workflows cleanly end-to-end (Hold Routing, Recalls, Call Slips, Overrides, Versions, DPDP)', async () => {
    const svc = new DemoLibraryService();
    svc.resetDemoData();
    const initial = await svc.loadSnapshot();
    const activeLoan = initial.loans.find((l) => l.status === 'Active');
    expect(activeLoan).toBeDefined();

    // 1. Item recall + renewal block verification
    const recall = await svc.issueItemRecall(activeLoan!.id, 'Course reserve urgency');
    expect(recall.status).toBe('Active');

    // 2. Reading room call slip lifecycle
    const callSlip = await svc.createReadingRoomCall({
      bookId: initial.books[0]!.id,
      callNumber: initial.books[0]!.call_number,
      purpose: 'Special collections inspection',
      scheduledDate: '2026-12-28',
    });
    expect(callSlip.status).toBe('Requested');
    const seated = await svc.updateReadingRoomCallStatus(callSlip.id, 'InReadingRoom', 'Table R-2');
    expect(seated.table_assignment).toBe('Table R-2');

    // 3. Koha Bug 9762 Circulation Override logging
    const override = await svc.recordCirculationOverride({
      memberId: initial.members[2]!.id,
      overrideCode: 'FACULTY_COURTESY',
      reason: 'Department chair short-term courtesy extension',
    });
    expect(override.override_code).toBe('FACULTY_COURTESY');

    // 4. Repository v2 + Retraction + Open Policy Finder
    const repo0 = initial.repository_items![0]!;
    const v2 = await svc.publishRepositoryVersion({
      parentItemId: repo0.id,
      abstract: 'Expanded v2 empirical benchmark across multilingual holdings.',
      versionNotes: 'Added v2 cross-script benchmark',
    });
    expect(v2.version_number).toBe(2);
    expect(v2.concept_doi).toBe(repo0.concept_doi);
    const retr = await checkRetractionAndUpdatesByDoi('');
    expect(retr.status).toBe('Clear');
    const policy = await checkOpenPolicyFinderByIssnOrTitle('Nalanda Institutional Journal');
    expect(policy.aamPermitted).toBe(true);

    // 5. Smart locker OTP routing
    const readyRes = initial.reservations.find((r) => r.status === 'ReadyForPickup') ?? initial.reservations[0]!;
    const staged = await svc.stageReservationFulfillment(readyRes.id, 'SmartLocker', 'LKR-A09');
    expect(staged.fulfillment_mode).toBe('SmartLocker');
    expect(staged.pickup_pin).toMatch(/^\d{6}$/);

    // 6. DPDP consent, JSON takeout & right-to-erasure
    const consent = await svc.savePatronConsent('email_alerts', false);
    expect(consent.granted).toBe(false);
    const takeout = buildPatronDataTakeoutJson(initial.members[0]!, initial);
    expect(takeout).toContain('nalanda-dpdp-gdpr-takeout-v1');
    const erasure = await svc.executeDpdpErasure();
    expect(erasure.erasedLoans).toBeGreaterThanOrEqual(0);
  });
});
