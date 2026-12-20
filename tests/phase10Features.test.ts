import { describe, expect, it } from 'vitest';
import {
  buildPersistentDoiTombstone,
  checkOnosJournalEligibility,
  decomposeRagQueryAndSelectContext,
  detectPreviousCheckout,
  evaluateArticleScanFairUse,
  evaluateAutomatedPatronBlocks,
  evaluateConservationEnvironmentRisk,
  evaluateCulturalAccessProtocol,
  evaluateLostReplacementBilling,
  exportArchivalToLinkedArtJsonLd,
  exportBookToOpenWemiJsonLd,
  extractUrlsFromText,
  isProxyAuthorizationActive,
  isWithinPostPublishModificationWindow,
  runCatalogIntegrityAudit,
  selectBestAvailableGroupBookId,
  simulateFiscalYearRollover,
  summarizePosShift,
} from '../frontend/src/domain/index.ts';
import { resolveBookIiifManifestUrl } from '../frontend/src/services/phase10StandardsApis.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';

describe('Phase 10 Enterprise Research Edition Domain & Demo Workflows', () => {
  it('computes Aged-to-Lost billing, automated patron blocks, CheckPrevCheckout, and POS shift reconciliation', () => {
    const billing = evaluateLostReplacementBilling('2026-01-01', 750, '2026-01-30', 21, 100);
    expect(billing.shouldAgeToLost).toBe(true);
    expect(billing.daysOverdue).toBe(29);
    expect(billing.totalCharge).toBe(850);

    const db = createInitialDemoDatabase();
    const block = evaluateAutomatedPatronBlocks(
      db.members[0]!,
      [
        { member_id: db.members[0]!.id, status: 'Overdue' },
        { member_id: db.members[0]!.id, status: 'Overdue' },
        { member_id: db.members[0]!.id, status: 'Overdue' },
      ],
      db.fines
    );
    expect(block.blocked).toBe(true);
    expect(block.reasons.length).toBeGreaterThan(0);

    const prev = detectPreviousCheckout(db.members[0]!.id, db.books[0]!.id, [
      {
        member_id: db.members[0]!.id,
        book_id: db.books[0]!.id,
        status: 'Returned',
        returned_date: '2026-05-01',
        checkout_date: '2026-04-15',
      },
    ]);
    expect(prev.previouslyBorrowed).toBe(true);
    expect(prev.timesBorrowed).toBe(1);

    const shift = summarizePosShift(1000, 250, 480, 0, 1250);
    expect(shift.statusLabel).toBe('Balanced');
    expect(shift.variance).toBe(0);
  });

  it('supports FYRO fiscal rollover, ONOS APC eligibility, Fair-Use scans, Cultural Protocols & ASHRAE safety', () => {
    const db = createInitialDemoDatabase();
    const fyro = simulateFiscalYearRollover(db.fiscal_budgets ?? [], db.purchase_orders ?? [], {
      targetYear: 'FY2027-28',
      rolloverEncumbrances: true,
      carryOverFreeBalancePct: 50,
      inflationBufferPct: 5,
    });
    expect(fyro.length).toBe((db.fiscal_budgets ?? []).length);
    expect(fyro[0]!.nextYearAllocated).toBeGreaterThan(0);

    const onosYes = checkOnosJournalEligibility('Elsevier ScienceDirect');
    const onosNo = checkOnosJournalEligibility('Independent Local Press');
    expect(onosYes.coveredByOnos).toBe(true);
    expect(onosYes.apcMaxCapInr).toBeGreaterThan(0);
    expect(onosNo.coveredByOnos).toBe(false);

    const scanOk = evaluateArticleScanFairUse('pp. 10-25', 400);
    const scanTooLong = evaluateArticleScanFairUse('pp. 1-140', 400);
    expect(scanOk.fairUseCompliant).toBe(true);
    expect(scanTooLong.fairUseCompliant).toBe(false);

    expect(evaluateCulturalAccessProtocol('CommunityOnly', 'anon').permitted).toBe(false);
    expect(evaluateCulturalAccessProtocol('CommunityOnly', 'patron').permitted).toBe(true);
    expect(evaluateCulturalAccessProtocol('ElderApprovalRequired', 'librarian').permitted).toBe(true);

    expect(evaluateConservationEnvironmentRisk(19.5, 45).grade).toBe('Optimal');
    expect(evaluateConservationEnvironmentRisk(28, 72).grade).toBe('Critical');
  });

  it('exports OpenWEMI & Linked Art JSON-LD, extracts URLs, checks InvenioRDM windows & prunes RAG context', () => {
    const db = createInitialDemoDatabase();
    const wemi = exportBookToOpenWemiJsonLd(db.books[0]!, db.copies);
    expect(wemi).toContain('openwemi:Work');
    expect(wemi).toContain('openwemi:Item');

    const linkedArt = exportArchivalToLinkedArtJsonLd({
      id: db.books[0]!.id,
      title: db.books[0]!.title,
      creator: db.books[0]!.authors[0],
      callNumber: db.books[0]!.call_number,
    });
    expect(linkedArt).toContain('https://linked.art/ns/v1/linked-art.json');
    expect(linkedArt).toContain('HumanMadeObject');

    const urls = extractUrlsFromText('See https://dataintensive.net/ and https://archive.org/index.html.');
    expect(urls).toEqual(['https://dataintensive.net/', 'https://archive.org/index.html']);

    const recentWin = isWithinPostPublishModificationWindow(new Date().toISOString(), 30);
    expect(recentWin.allowed).toBe(true);

    const tombstone = buildPersistentDoiTombstone(
      db.repository_items![0]!,
      'Withdrawn at author request'
    );
    expect(tombstone).toContain('Tombstoned');

    const ragCompact = decomposeRagQueryAndSelectContext('Raft and consensus algorithms', 'compact', db.books.slice(0, 3));
    const ragFull = decomposeRagQueryAndSelectContext('Raft algorithms', 'full_metadata', db.books.slice(0, 3));
    expect(ragCompact.subQueries.length).toBeGreaterThanOrEqual(2);
    expect(ragCompact.signalToNoisePct).toBeGreaterThan(ragFull.signalToNoisePct);
  });

  it('runs end-to-end Phase 10 workflows inside DemoLibraryService cleanly', async () => {
    const service = new DemoLibraryService();
    service.switchDemoRole(DEMO_USER_IDS.admin);
    const snap = await service.loadSnapshot();

    const audit = runCatalogIntegrityAudit(snap.books, snap.copies, snap.loans);
    expect(audit.healthScore).toBeGreaterThan(50);

    const groupPick = selectBestAvailableGroupBookId(snap.books.slice(0, 2), snap.copies);
    expect(groupPick).toBeTruthy();

    const proxy = await service.createProxyAuthorization({
      proxyMemberId: DEMO_USER_IDS.librarian,
      proxyName: 'Assistant Pickups',
      canCheckout: true,
      canPickupHolds: true,
      expiresAt: '2027-06-01',
    });
    expect(isProxyAuthorizationActive(proxy, '2026-12-21')).toBe(true);
    const revoked = await service.revokeProxyAuthorization(proxy.id);
    expect(revoked.is_active).toBe(false);

    const article = await service.createArticleRequest({
      bookId: snap.books[0]!.id,
      chapterOrArticle: 'Ch. 3 Storage Engines',
      pageRange: 'pp. 69-92',
      purpose: 'Lecture handout',
    });
    const readyArticle = await service.updateArticleRequestStatus(article.id, 'Ready');
    expect(readyArticle.status).toBe('Ready');

    const shift = await service.openPosShift({ registerName: 'Desk #2', openingFloat: 500 });
    const closed = await service.closePosShift(shift.id, 500, 'Clean close');
    expect(closed.status).toBe('Closed');

    const softDeleted = await service.softDeleteBook(snap.books[0]!.id);
    expect(softDeleted.deleted_at).toBeTruthy();
    const restored = await service.restoreDeletedBook(snap.books[0]!.id);
    expect(restored.deleted_at).toBeNull();

    const treatment = await service.recordConservationTreatment({
      bookId: snap.books[0]!.id,
      treatmentType: 'Deacidification',
      vaultTempC: 19.2,
      vaultRhPct: 44,
      conditionBefore: 'Minor acidity',
      conditionAfter: 'Buffered neutral pH',
      notes: 'ASHRAE verified',
    });
    expect(treatment.treatment_type).toBe('Deacidification');

    const tombstoned = await service.tombstoneRepositoryItem(snap.repository_items![0]!.id, 'Duplicate preprint withdrawn');
    expect(tombstoned.tombstone_status).toBe('Tombstoned');

    const logged = await service.logLinkRotAudit({
      sourceType: 'Book',
      sourceId: snap.books[0]!.id,
      url: 'https://dataintensive.net/',
      httpStatus: 200,
      waybackSnapshotUrl: 'https://web.archive.org/web/20260101000000/https://dataintensive.net/',
      waybackTimestamp: '20260101000000',
      status: 'Healthy',
    });
    expect(logged.status).toBe('Healthy');

    const activeLoan = snap.loans.find((l) => l.status === 'Active');
    if (activeLoan) {
      const claimed = await service.updateLoanClaimStatus(activeLoan.id, 'ClaimsReturned');
      expect(claimed.claim_status).toBe('ClaimsReturned');
    }

    expect(
      resolveBookIiifManifestUrl('11111111-1111-4111-8111-111111111102', 'https://example.org/manifest.json')
    ).toBe('https://example.org/manifest.json');
  });
});
