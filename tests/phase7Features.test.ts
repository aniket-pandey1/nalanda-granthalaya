import { describe, expect, it } from 'vitest';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
  buildColdStartGraphPicks,
  computeSeriesNeighbors,
  deriveShelfWayfindingLocation,
  isReservationCurrentlyFrozen,
  redactSensitiveQueryPii,
  returnCopy,
  triageReferenceQuestion,
} from '../frontend/src/domain/index.ts';
import {
  LOCAL_CONTEXTS_LABELS,
  buildCoarNotifyOfferPayload,
  buildFairSignpostingLinkset,
  buildMementoArchiveUrl,
  buildRoCrate13JsonLd,
  exportCollectionToBibTeXBundle,
  exportCollectionToZoteroCsl,
} from '../frontend/src/services/fairAndArchiveApis.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Phase 7 Capabilities: Discovery, Privacy AI, FAIR/COAR Standards & Operations', () => {
  it('redacts patron PII in GraphRAG queries while preserving valid ISBN-13 identifiers', () => {
    const res = redactSensitiveQueryPii(
      'Find books borrowed by MEM-004 or aarav@example.com or +91 9876543210 about 9780134685991 and 1234 5678 9012'
    );
    expect(res.redactionsCount).toBe(4);
    expect(res.redactedQuery).toContain('[PATRON_ID_REDACTED]');
    expect(res.redactedQuery).toContain('[EMAIL_REDACTED]');
    expect(res.redactedQuery).toContain('[PHONE_REDACTED]');
    expect(res.redactedQuery).toContain('[ID_REDACTED]');
    expect(res.redactedQuery).toContain('9780134685991');
  });

  it('builds ColdRAG zero-history recommendations, series sequences, stack wayfinding & triage', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const engine = new CatalogSearchEngine(db);
    const catalog = engine.getAll();

    // 1. Series filtering & neighbor sequence
    const seriesSearch = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      seriesName: 'Systems Engineering Canon',
    });
    expect(seriesSearch.items.length).toBeGreaterThanOrEqual(2);
    expect(engine.getFacetOptions().seriesNames).toContain('Systems Engineering Canon');
    expect(engine.getFacetOptions().tkLabels).toContain('TK A');

    const firstSeriesItem = seriesSearch.items[0]!;
    const seq = computeSeriesNeighbors(firstSeriesItem, catalog);
    expect(seq.length).toBeGreaterThanOrEqual(2);
    expect((seq[0]!.book.series_position ?? 0)).toBeLessThanOrEqual(seq[1]!.book.series_position ?? 99);

    // 2. TK Label filter
    const tkSearch = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      tkLabel: 'TK A',
    });
    expect(tkSearch.items.length).toBeGreaterThan(0);
    expect(tkSearch.items.every((e) => (e.book.tk_labels ?? []).includes('TK A'))).toBe(true);

    // 3. ColdRAG Zero-History Gems
    const coldPicks = buildColdStartGraphPicks(catalog, db.loans, db.book_relations ?? [], 4);
    expect(coldPicks.length).toBeGreaterThan(0);
    expect(coldPicks.every((p) => p.item.totalBorrowCount === 0)).toBe(true);

    // 4. Wayfinding
    const wf = deriveShelfWayfindingLocation('005.133 BLO', 'Floor 2 - Tech Rack B2', 'Main Branch');
    expect(wf.wingId).toBe('tech');
    expect(wf.bayNumber).toBe('B2');
    expect(wf.stepByStep).toHaveLength(3);

    // 5. Virtual Reference Triage
    const urgentDir = triageReferenceQuestion(
      'Urgent exam shelf question',
      'Where is the floor map for algorithms before my exam tomorrow?',
      catalog
    );
    expect(urgentDir.category).toBe('Directional');
    expect(urgentDir.priority).toBe('Urgent');
    expect(urgentDir.suggestedBookIds.length).toBeGreaterThan(0);
  });

  it('generates RO-Crate 1.3 JSON-LD, FAIR Signposting Linksets, COAR Notify offers, Memento URLs & Zotero bundles', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const repoItem = db.repository_items![0]!;

    expect(LOCAL_CONTEXTS_LABELS['TK A']?.category).toBe('TK');
    expect(LOCAL_CONTEXTS_LABELS['BC P']?.category).toBe('BC');

    const roCrate = buildRoCrate13JsonLd(repoItem);
    expect(roCrate['@context']).toBe('https://w3id.org/ro/crate/1.1/context');
    const graph = roCrate['@graph'] as Array<Record<string, unknown>>;
    expect(graph.some((node) => node['@id'] === 'ro-crate-metadata.json')).toBe(true);

    const linkset = buildFairSignpostingLinkset(repoItem) as { linkset: Array<Record<string, unknown>> };
    expect(linkset.linkset).toHaveLength(1);
    expect(linkset.linkset[0]!['cite-as']).toBeDefined();

    const coarOffer = buildCoarNotifyOfferPayload(
      repoItem,
      'https://review.overlay.org/inbox',
      'Nalanda IR'
    );
    expect(coarOffer.type).toEqual(['Offer', 'coar-notify:ReviewAction']);

    const memento = buildMementoArchiveUrl('https://eloquentjavascript.net/', '2026-06-01');
    expect(memento).toBe('https://web.archive.org/web/20260601000000/https://eloquentjavascript.net/');

    const bib = exportCollectionToBibTeXBundle(db.books.slice(0, 2));
    expect(bib).toContain('@book{');
    const csl = JSON.parse(exportCollectionToZoteroCsl(db.books.slice(0, 2))) as Array<{ ISBN: string }>;
    expect(csl).toHaveLength(2);
  });

  it('skips Vacation-Frozen holds during copy return hold promotion without losing queue order', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const activeLoan = db.loans.find((l) => l.status === 'Active')!;
    const frozenHold = {
      id: '99999999-1111-4111-8111-111111111101',
      book_id: activeLoan.book_id,
      member_id: DEMO_USER_IDS.ananya,
      status: 'Queued' as const,
      requested_at: '2026-05-01T08:00:00.000Z',
      assigned_copy_id: null,
      expires_at: null,
      is_frozen: true,
      frozen_until: '2026-07-01',
    };
    const activeWaiter = {
      id: '99999999-1111-4111-8111-111111111102',
      book_id: activeLoan.book_id,
      member_id: DEMO_USER_IDS.vikram,
      status: 'Queued' as const,
      requested_at: '2026-05-02T08:00:00.000Z',
      assigned_copy_id: null,
      expires_at: null,
      is_frozen: false,
      frozen_until: null,
    };
    expect(isReservationCurrentlyFrozen(frozenHold, '2026-06-01')).toBe(true);
    expect(isReservationCurrentlyFrozen(frozenHold, '2026-07-05')).toBe(false);

    const testDb = {
      ...db,
      reservations: [frozenHold, activeWaiter],
    };
    const ret = returnCopy(testDb, {
      copyId: activeLoan.copy_id,
      actorId: DEMO_USER_IDS.librarian,
      nowIso: '2026-06-01T12:00:00.000Z',
    });
    expect(ret.assignedHold?.id).toBe(activeWaiter.id);
    expect(ret.assignedHold?.status).toBe('ReadyForPickup');
    expect(ret.db.reservations.find((r) => r.id === frozenHold.id)?.status).toBe('Queued');
  });

  it('executes Phase 7 DemoLibraryService workflows end-to-end', async () => {
    const svc = new DemoLibraryService();
    svc.resetDemoData?.();
    svc.switchDemoRole(DEMO_USER_IDS.ananya);

    // Saved Search Alerts
    const alert = await svc.saveSavedSearchAlert({
      label: 'Systems Canon Digest',
      queryText: 'distributed',
      filtersJson: { seriesName: 'Systems Engineering Canon' },
      frequency: 'Weekly',
    });
    expect(alert.label).toBe('Systems Canon Digest');

    // Ask a Librarian Reference Ticket
    const ticket = await svc.createReferenceTicket({
      subject: 'Broken ebook link on Java guide',
      question: 'My EPUB reader download link failed today before an urgent exam.',
    });
    expect(ticket.category).toBe('Technical Access');
    expect(ticket.priority).toBe('Urgent');

    // Staff reply, Subject Guide, COAR Notify, Web Archive QA, Course Rollover & Batch Member Status
    svc.switchDemoRole(DEMO_USER_IDS.admin);
    const replied = await svc.replyReferenceTicket(ticket.id, 'Mirror link refreshed on OPFS pod.');
    expect(replied.status).toBe('Answered');

    const guide = await svc.saveSubjectGuide({
      title: 'Distributed Systems Reading Path',
      subjectArea: 'Computer Science',
      summary: 'Curated faculty pathway',
      featuredBookIds: ['11111111-1111-4111-8111-111111111101'],
      externalLinks: [{ label: 'MIT 6.824', url: 'https://pdos.csail.mit.edu/6.824/' }],
    });
    expect(guide.is_published).toBe(true);

    const coar = await svc.dispatchCoarNotifyOffer({
      repositoryItemId: 'dddddddd-dddd-4ddd-8ddd-dddddddddd01',
      targetInbox: 'https://prereview.org/coar-inbox',
      payload: { type: ['Offer'] },
    });
    expect(coar.direction).toBe('Outbound');

    const qa = await svc.saveWebArchiveQa({
      title: 'Test Snapshot',
      sourceUrl: 'https://example.org',
      mementoUrl: 'https://web.archive.org/web/20260601000000/https://example.org',
      qaGrade: 'Excellent',
      linkHealth: 'Healthy',
      qaNotes: 'Clean replay',
    });
    expect(qa.qa_grade).toBe('Excellent');

    const snapBefore = await svc.loadSnapshot();
    const firstCourse = snapBefore.courses![0]!;
    const rolled = await svc.rolloverCourseReserve(firstCourse.id, '2027-28 Monsoon', true);
    expect(rolled.term).toBe('2027-28 Monsoon');

    const firstRepo = snapBefore.repository_items![0]!;
    const beforeViews = firstRepo.views_count ?? 0;
    await svc.incrementRepoMetric(firstRepo.id, 'views');
    const snapAfter = await svc.loadSnapshot();
    expect(snapAfter.repository_items!.find((r) => r.id === firstRepo.id)?.views_count).toBe(
      beforeViews + 1
    );
    expect(snapAfter.courses!.find((c) => c.id === firstCourse.id)?.is_archived).toBe(true);

    const updatedCount = await svc.batchUpdateMemberStatus([DEMO_USER_IDS.vikram], 'Suspended');
    expect(updatedCount).toBe(1);
    await svc.batchUpdateMemberStatus([DEMO_USER_IDS.vikram], 'Active');

    await svc.deleteSavedSearchAlert(alert.id);
    const snapFinal = await svc.loadSnapshot();
    expect(snapFinal.saved_searches!.some((s) => s.id === alert.id)).toBe(false);
  });
});
