import { describe, expect, it } from 'vitest';
import {
  CatalogSearchEngine,
  DEFAULT_CATALOG_FILTERS,
  answerQuestionFromCollectionGraph,
  buildBookNeighborhood,
  buildKAnonymousCohorts,
  buildPersonalStoryGraph,
  clusterCatalogByWork,
  computeCrewWeedingCandidates,
  computeTurnoverDemandForecast,
  expandQueryWithAuthority,
  fuseReciprocalRank,
} from '../frontend/src/domain/index.ts';
import {
  buildCoinsTitleAttr,
  exportBookToBibTeX,
  exportBookToBibframeJsonLd,
  exportBookToCslJson,
  exportBookToMarcXml,
  exportBookToRis,
} from '../frontend/src/services/bibliographicFormats.ts';
import { buildConsortiaLookupLinks } from '../frontend/src/services/scholarlyEnrichment.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Phase 1–3 Capabilities: Discovery, KG-RAG, Standards, Privacy & Operations', () => {
  it('merges lexical and vector rankings deterministically with Reciprocal Rank Fusion (RRF)', () => {
    const scores = fuseReciprocalRank(
      ['book-a', 'book-b', 'book-c'],
      ['book-b', 'book-a', 'book-d'],
      60
    );
    expect(scores.get('book-a')).toBeCloseTo(1 / 61 + 1 / 62, 6);
    expect(scores.get('book-b')).toBeCloseTo(1 / 62 + 1 / 61, 6);
    expect(scores.get('book-b')!).toBeGreaterThan(scores.get('book-c')!);
    expect(scores.get('book-c')!).toBeGreaterThan(0);
  });

  it('expands queries via Authority Control aliases and clusters FRBR Work manifestations', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const expanded = expandQueryWithAuthority('Vishnugupta', db.authority_terms ?? []);
    expect(expanded.matchedAuthorities.length).toBeGreaterThan(0);
    expect(expanded.expandedTerms).toContain('kautilya');

    const engine = new CatalogSearchEngine(db);
    const hit = engine.search({
      ...DEFAULT_CATALOG_FILTERS,
      query: 'Chanakya',
      hybridMode: true,
    });
    expect(hit.items.length).toBeGreaterThan(0);
    expect(hit.items.some((i) => i.rrfScore !== undefined)).toBe(true);

    // Clone one work manifestation to verify FRBR work cluster grouping
    const base = engine.getAll();
    const cloned = {
      ...base[0]!,
      book: {
        ...base[0]!.book,
        id: '99999999-9999-4999-8999-999999999999',
        format: 'Ebook' as const,
      },
    };
    const clusters = clusterCatalogByWork([base[0]!, cloned, base[1]!]);
    const matchingCluster = clusters.find((c) => c.workGroupId === base[0]!.book.work_group_id);
    expect(matchingCluster?.manifestations).toHaveLength(2);
  });

  it('builds bounded Knowledge Graph neighborhoods and grounded KG-RAG citations without hallucination', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const engine = new CatalogSearchEngine(db);
    const catalog = engine.getAll();

    const hood = buildBookNeighborhood(
      '11111111-1111-4111-8111-111111111108',
      catalog,
      db.book_relations ?? [],
      db.authority_terms ?? []
    );
    expect(hood).not.toBeNull();
    expect(hood!.nodes.length).toBeGreaterThan(2);
    expect(hood!.edges.length).toBeGreaterThan(1);

    const answer = answerQuestionFromCollectionGraph(
      'Which books discuss Kautilya statecraft for UPSC?',
      catalog,
      db.book_relations ?? [],
      db.authority_terms ?? []
    );
    expect(answer.citations.length).toBeGreaterThan(0);
    expect(answer.citations[0]!.title).toContain('Arthashastra');

    const empty = answerQuestionFromCollectionGraph(
      'quantum warp thruster manual 9988',
      catalog,
      db.book_relations ?? [],
      db.authority_terms ?? []
    );
    expect(empty.citations).toHaveLength(0);
  });

  it('computes CREW/MUSTIE weeding candidates, turnover forecasts, StoryGraph stats, and k>=5 anonymity suppression', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const crew = computeCrewWeedingCandidates(db.books, db.copies, db.loans, 2026);
    expect(crew.length).toBe(db.books.length);

    const demand = computeTurnoverDemandForecast(db.books, db.copies, db.loans, db.reservations);
    expect(demand.length).toBe(db.books.length);

    const cohorts = buildKAnonymousCohorts(db.anonymous_circulation_stats ?? [], 5);
    const suppressed = cohorts.find((c) => c.cohort_label.includes('Hindi Literature'));
    const visible = cohorts.find((c) => c.cohort_label === 'Computer Science');
    expect(suppressed?.suppressed).toBe(true);
    expect(suppressed?.borrow_total).toBe(0);
    expect(visible?.suppressed).toBe(false);
    expect(visible?.borrow_total).toBeGreaterThanOrEqual(5);

    const story = buildPersonalStoryGraph(
      DEMO_USER_IDS.ananya,
      db.books,
      db.loans,
      db.book_reviews ?? []
    );
    expect(story.genreBreakdown.length).toBeGreaterThan(0);
  });

  it('exports valid COinS, RIS, BibTeX, CSL-JSON, BIBFRAME JSON-LD, MARCXML, and INFLIBNET/NDLI URLs', () => {
    const db = createInitialDemoDatabase('2026-06-01T10:00:00.000Z');
    const sample = db.books[0]!;

    expect(buildCoinsTitleAttr(sample)).toContain('Z39.88-2004');
    expect(exportBookToRis(sample)).toContain('TY  - BOOK');
    expect(exportBookToBibTeX(sample)).toContain('@book{');
    const csl = JSON.parse(exportBookToCslJson(sample)) as { type: string; title: string };
    expect(csl.type).toBe('book');
    expect(csl.title).toBe(sample.title);

    const bibframe = JSON.parse(exportBookToBibframeJsonLd(sample)) as { '@graph': unknown[] };
    expect(bibframe['@graph']).toHaveLength(2);

    const marcXml = exportBookToMarcXml(sample);
    expect(marcXml).toContain('<datafield tag="245"');
    expect(marcXml).toContain('loc.gov/MARC21/slim');

    const links = buildConsortiaLookupLinks(sample.title, sample.isbn_13);
    expect(links.ndliUrl).toContain('ndl.iitkgp.ac.in');
    expect(links.indcatUrl).toContain('indcat.inflibnet.ac.in');
    expect(links.shodhgangaUrl).toContain('shodhganga.inflibnet.ac.in');
  });

  it('executes CDL locks, Bingo challenges, Privacy Auto-Purge on return, Kiosk, Equipment, Reserves, Acquisitions, Serials, Repository & ILL', async () => {
    const svc = new DemoLibraryService();
    svc.resetDemoData?.();

    // 1. Controlled Digital Lending 1:1 owned copy cap on Eloquent JavaScript (1 owned copy)
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const cdl1 = await svc.acquireCdlSeat('11111111-1111-4111-8111-111111111112');
    expect(cdl1.status).toBe('Active');
    svc.switchDemoRole(DEMO_USER_IDS.vikram);
    await expect(svc.acquireCdlSeat('11111111-1111-4111-8111-111111111112')).rejects.toThrow(/limit reached/i);
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    await svc.releaseCdlSeat('11111111-1111-4111-8111-111111111112');

    // 2. Reading Challenge Bingo toggle
    const chEntry = await svc.toggleChallengeEntry('77777777-7777-4777-8777-777777777701', 'p2');
    expect(chEntry?.prompt_id).toBe('p2');

    // 3. Privacy auto-purge on loan return (use Available COPY-1008 Godaan so no existing loan collision)
    await svc.updateOwnProfile({
      full_name: 'Ananya Iyer',
      phone: '+91-98201-10103',
      notify_email: true,
      auto_purge_loan_history: true,
      public_profile_enabled: true,
    });
    const kioskLoan = await svc.kioskCheckout('MEM-003', '9788126711581-01');
    expect(kioskLoan.status).toBe('Active');

    svc.switchDemoRole(DEMO_USER_IDS.admin);
    const returned = await svc.returnCopy(kioskLoan.copy_id!);
    expect(returned.loan.status).toBe('Returned');
    expect(returned.loan.is_anonymized).toBe(true);
    expect(returned.loan.member_id).toBeNull();

    // 4. Equipment checkout & check-in
    const eqLoan = await svc.checkoutEquipment('cccccccc-cccc-4ccc-8ccc-cccccccccccc', DEMO_USER_IDS.ananya);
    expect(eqLoan.status).toBe('Active');
    const eqReturned = await svc.returnEquipment('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
    expect(eqReturned.status).toBe('Returned');

    // 5. Course reserve, Acquisitions PO encumbrance & receipt, Serials check-in, Repository & ILL
    const course = await svc.createCourseWithReserve({
      courseCode: 'CS-499',
      courseTitle: 'Seminar on Open Search',
      department: 'CS',
      instructorName: 'Prof. Rao',
      term: '2026-27 Monsoon',
      bookId: '11111111-1111-4111-8111-111111111101',
      loanWindowHours: 24,
      priority: 'Required',
      notes: 'Read Ch 1-3',
    });
    expect(course.course_code).toBe('CS-499');

    const po = await svc.createPurchaseOrder({
      vendorId: '99999999-9999-4999-8999-999999999902',
      budgetId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01',
      title: 'Distributed Systems Extra Copies',
      quantity: 2,
      unitPrice: 1000,
    });
    expect(po.total_cost).toBe(2000);
    const recPo = await svc.receivePurchaseOrder(po.id);
    expect(recPo.status).toBe('Received');

    const sub = await svc.createSerialSubscription({
      issn: '1234-5678',
      title: 'Indian Journal of Library Science',
      frequency: 'Quarterly',
      branch: 'Main Granthalaya',
      volume: 73,
      issueNumber: 1,
    });
    expect(sub.status).toBe('Active');

    const rep = await svc.submitRepositoryItem({
      title: 'Thesis on OAI-PMH Harvesting',
      itemType: 'Thesis',
      authors: ['Meera Chatterjee'],
      department: 'Library Science',
      publicationYear: 2026,
      abstract: 'Harvesting open repositories reliably.',
      license: 'CC-BY-4.0',
      fileUrl: 'https://arxiv.org/',
    });
    expect(rep.status).toBe('Published');

    const ill = await svc.submitIllRequest({
      partnerLibrary: 'DELNET IIT Madras',
      direction: 'ExternalILL',
      title: 'Compilers: Principles, Techniques',
      author: 'Aho et al.',
      isbnOrIssn: '9780321486813',
    });
    const illUpdated = await svc.updateIllStatus(ill.id, 'ReadyForPickup', 'Arrived at Main Desk');
    expect(illUpdated.status).toBe('ReadyForPickup');
  });
});
