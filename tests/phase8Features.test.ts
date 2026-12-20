import { describe, expect, it } from 'vitest';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
  adjustDueDateForHolidays,
  assessPreservationFormatRisk,
  calculateFineAmount,
  checkoutCopy,
  countOpenLateDays,
  detectCrawlerFacetAnomaly,
  evaluateFairMaturityScore,
  isLibraryClosedOnDate,
  runConversationalCritiqueTurn,
  validateSwhid,
  verifyCitationClaimAgainstCatalog,
  verifyRagGroundedCitations,
} from '../frontend/src/domain/index.ts';
import {
  buildDataCite45Xml,
  buildEdifactOrderOrClaimMessage,
  buildMetsXmlPackage,
  identifyClaimableOrdersAndIssues,
  renderNoticeTemplate,
} from '../frontend/src/services/phase8StandardsApis.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Phase 8 Capabilities: Holiday Calendars, CiteCheck, FairDiverse, F-UJI, PRONOM, EDIFACT & Workflows', () => {
  it('rolls due dates past closed library holidays and exempts closed days from late fines', () => {
    const db = createInitialDemoDatabase('2026-12-11T10:00:00.000Z');
    const holidays = db.library_holidays ?? [];

    // 2026-12-25 is Winter Break Holiday in demoSeed -> 2026-12-11 + 14d = 2026-12-25 -> rolls forward to 2026-12-26
    expect(isLibraryClosedOnDate('2026-12-25', 'Main Branch', holidays)).toBe(true);
    expect(adjustDueDateForHolidays('2026-12-25', 'Main Branch', holidays)).toBe('2026-12-26');

    const res = checkoutCopy(db, {
      copyId: 'c1111111-1111-4111-8111-111111111001',
      memberId: DEMO_USER_IDS.vikram,
      issuedBy: DEMO_USER_IDS.librarian,
      nowIso: '2026-12-11T10:00:00.000Z',
    });
    expect(res.loan.due_date).toBe('2026-12-26');

    // Late days count between 2026-12-24 and 2026-12-28 excludes 2026-12-25 (3 open days vs 4 calendar days)
    expect(countOpenLateDays('2026-12-24', '2026-12-28', 'Main Branch', holidays)).toBe(3);
    const fine = calculateFineAmount('2026-12-24', '2026-12-28', db.library_settings, null, {
      branch: 'Main Branch',
      holidays,
    });
    expect(fine.daysOverdue).toBe(3);
    expect(fine.billableDays).toBe(2);
    expect(fine.amount).toBe(10);
  });

  it('verifies RAG citations (CiteGuard / CiteCheck), conversational critiquing & crawler anomaly guard', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const engine = new CatalogSearchEngine(db);
    const catalog = engine.getAll();
    const repoItems = db.repository_items ?? [];

    // 1. CiteCheck Exact / Minor / Unverified tiers
    const exactHit = verifyCitationClaimAgainstCatalog(
      { doi: '10.5281/zenodo.1492026', title: 'Privacy-Preserving Hybrid Retrieval', year: 2026 },
      catalog,
      repoItems
    );
    expect(exactHit.status).toBe('Exact');
    expect(exactHit.matchedSource).toBe('repository');

    const minorHit = verifyCitationClaimAgainstCatalog(
      { isbn: '9780134685991', title: 'Effective Java', year: 2001 },
      catalog,
      repoItems
    );
    expect(minorHit.status).toBe('Minor');

    const fabricated = verifyCitationClaimAgainstCatalog(
      { doi: '10.9999/fake.hallucination', title: 'Quantum Ghost Telemetry of Atlantis', year: 2026 },
      catalog,
      repoItems
    );
    expect(fabricated.status).toBe('Unverified');

    // 2. CiteGuard-RAG grounded ID check
    const guard = verifyRagGroundedCitations(
      ['11111111-1111-4111-8111-111111111101', '00000000-0000-4000-8000-000000000999'],
      catalog
    );
    expect(guard.validIds).toHaveLength(1);
    expect(guard.missingIds).toHaveLength(1);
    expect(guard.faithfulnessScore).toBe(50);

    // 3. Multi-turn conversational critique
    const turn = runConversationalCritiqueTurn(
      {
        turnCount: 1,
        seedGenres: [],
        excludedGenres: [],
        freeTextCritique: 'indian heritage & shorter concise classic',
      },
      catalog
    );
    expect(turn.critiquesApplied.length).toBeGreaterThanOrEqual(2);
    expect(turn.recommendations.length).toBeGreaterThan(0);

    // 4. Deep-facet crawler detection
    const safeGuard = detectCrawlerFacetAnomaly(DEFAULT_CATALOG_FILTERS, 2);
    expect(safeGuard.throttled).toBe(false);
    const botGuard = detectCrawlerFacetAnomaly(
      {
        ...DEFAULT_CATALOG_FILTERS,
        genre: 'Computer Science',
        language: 'English',
        format: 'Hardcover',
        branch: 'Main Branch',
        examTrack: 'GATE CS',
      },
      14
    );
    expect(botGuard.throttled).toBe(true);
  });

  it('scores F-UJI FAIR maturity, PRONOM risks, EDIFACT claims, DataCite 4.5 XML, METS XML & Notice templates', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const repo = db.repository_items![0]!;

    expect(validateSwhid(repo.swhid!)).toBe(true);
    expect(validateSwhid('not-a-swhid')).toBe(false);

    const fair = evaluateFairMaturityScore(repo);
    expect(fair.scorePct).toBeGreaterThanOrEqual(80);
    expect(fair.grade).toBe('A');
    expect(fair.checks).toHaveLength(16);

    const pronom = assessPreservationFormatRisk(db.preservation_objects![0]!);
    expect(pronom.puid).toBe('fmt/18');
    expect(pronom.risk).toBe('Watch');

    const dataciteXml = buildDataCite45Xml(repo);
    expect(dataciteXml).toContain('<identifier identifierType="DOI">10.5281/zenodo.1492026</identifier>');
    expect(dataciteXml).toContain('relatedIdentifierType="SWHID"');

    const metsXml = buildMetsXmlPackage(repo, db.preservation_objects);
    expect(metsXml).toContain('<mets:mets');
    expect(metsXml).toContain('CHECKSUMTYPE="SHA-256"');

    const edi = buildEdifactOrderOrClaimMessage('CLAIM', {
      vendorCode: 'SHROFF',
      reference: 'CLM-9001',
      title: 'Designing Data-Intensive Applications',
      quantity: 2,
      unitPrice: 1200,
      currency: 'INR',
    });
    expect(edi).toContain("UNA:+.? '");
    expect(edi).toContain('BGM+220+CLAIM+CLM-9001+9');

    const rendered = renderNoticeTemplate('Dear {{patron_name}}, return {{book_title}} by {{due_date}}.', {
      patron_name: 'Ananya',
      book_title: 'Godaan',
      due_date: '2026-12-26',
    });
    expect(rendered).toBe('Dear Ananya, return Godaan by 2026-12-26.');

    const claimables = identifyClaimableOrdersAndIssues(
      [
        {
          id: 'po-old',
          po_number: 'PO-OLD-1',
          vendor_id: 'ven-1',
          budget_id: 'bud-1',
          title: 'Overdue Monograph',
          isbn: '9780134685991',
          quantity: 1,
          unit_price: 500,
          total_cost: 500,
          status: 'Ordered',
          received_at: null,
          created_at: '2026-01-01T00:00:00.000Z',
        },
      ],
      [],
      7,
      '2026-06-01'
    );
    expect(claimables).toHaveLength(1);
    expect(claimables[0]!.daysOverdue).toBeGreaterThan(100);
  });

  it('executes Phase 8 DemoLibraryService workflows end-to-end', async () => {
    const svc = new DemoLibraryService();
    svc.resetDemoData?.();

    // Patron: request embargo access + book 1-on-1 librarian appointment + telemetry
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const appt = await svc.bookLibrarianAppointment({
      librarianName: 'Arundhati Deshmukh',
      topic: 'METS XML archival thesis packaging',
      appointmentDate: '2026-12-29',
      slotTime: '02:30 PM',
    });
    expect(appt.status).toBe('Scheduled');

    const snap0 = await svc.loadSnapshot();
    const accReq = await svc.requestEmbargoedRepositoryAccess({
      repositoryItemId: snap0.repository_items![0]!.id,
      requesterName: 'Ananya Iyer',
      requesterEmail: 'ananya@example.edu',
      justification: 'Doctoral seminar benchmarking reproducibility.',
    });
    expect(accReq.status).toBe('Pending');

    await svc.logAiProvenanceEvent({
      eventType: 'Cited',
      bookId: '11111111-1111-4111-8111-111111111101',
      queryTopic: 'Concurrency & Java concurrency collections',
      verificationGrade: 'Exact',
    });

    // Staff: holiday CRUD, batch copy edit, equipment maintenance log, template upsert, embargo approve, appointment complete, EDI claim
    svc.switchDemoRole(DEMO_USER_IDS.admin);
    const hol = await svc.saveLibraryHoliday({
      holidayDate: '2027-03-21',
      title: 'Spring Founders Day',
      branch: 'Main Branch',
    });
    expect(hol.title).toBe('Spring Founders Day');

    const batchCount = await svc.batchUpdateCopies(
      ['c1111111-1111-4111-8111-111111111001', 'c1111111-1111-4111-8111-111111111002'],
      { branch: 'Digital Commons', isFloating: true }
    );
    expect(batchCount).toBe(2);

    const maint = await svc.logEquipmentMaintenance({
      equipmentId: 'cccccccc-cccc-4ccc-8ccc-cccccccccc99',
      actionType: 'SafetyCheck',
      notes: 'Replaced HEPA filter.',
      nextDueDate: '2027-06-01',
    });
    expect(maint.action_type).toBe('SafetyCheck');

    const tpl = await svc.saveNoticeTemplate({
      templateKey: 'hold_ready',
      subjectTemplate: 'Updated Hold Pickup: {{book_title}}',
      bodyTemplate: 'Collect {{copy_code}} at {{branch}}.',
    });
    expect(tpl.subject_template).toContain('Updated Hold Pickup');

    const approvedAcc = await svc.reviewRepositoryAccessRequest(
      accReq.id,
      'Approved',
      'Granted 7-day seminar access.'
    );
    expect(approvedAcc.status).toBe('Approved');

    const doneAppt = await svc.updateAppointmentStatus(appt.id, 'Completed');
    expect(doneAppt.status).toBe('Completed');

    const claim = await svc.createAcquisitionClaim({
      targetType: 'PurchaseOrder',
      targetId: 'po-1',
      claimNumber: 'CLM-2026-01',
      edifactMessage: "UNA:+.? '\nUNH+1+ORDERS:D:96A:UN:EAN008'",
    });
    expect(claim.status).toBe('Sent');

    await svc.deleteLibraryHoliday(hol.id);
    const snapFinal = await svc.loadSnapshot();
    expect(snapFinal.library_holidays!.some((h) => h.id === hol.id)).toBe(false);
    expect(snapFinal.copies.find((c) => c.id === 'c1111111-1111-4111-8111-111111111001')?.branch).toBe(
      'Digital Commons'
    );
  });
});
