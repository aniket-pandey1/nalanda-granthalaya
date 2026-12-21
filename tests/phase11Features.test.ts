import { describe, expect, it } from 'vitest';
import {
  advancePreservationTrainStage,
  analyzeErmPackageOverlapAndCpu,
  buildCitationCffYaml,
  buildCodeMetaJsonLd,
  buildDonorBookplateCard,
  buildKiwixZimManifestJson,
  buildLti13DeepLinkingConfig,
  buildRdaMadmpJson,
  buildVirtualShelfNeighbors,
  checkEquipmentBundleAvailability,
  classifyIndicManuscriptRegions,
  clampDueDateToHardLimit,
  computeOerAffordabilityReport,
  computePseudonymizedLoanHash,
  computeReadabilityScore,
  computeResharePodAnalytics,
  convertIndicEraYearToGregorian,
  detectSemanticMarcDuplicates,
  enrichModernMarcRecord,
  evaluateFloatingBranchCap,
  evaluateIdleSessionLock,
  evaluateImradAndAbstractCoverage,
  evaluateNisoPrivacyCompliance,
  evaluateOcrRetrievalImpact,
  evaluateReadingBingoBoard,
  evaluateShelvingLocationHoldPolicy,
  evaluateSiftScenarioChoice,
  evaluateStandingOrderFxVariance,
  evaluateTasteQuizMatches,
  exportArchivalToLidoXml,
  exportBookToEdmJsonLd,
  extractScientificTableToOrkgClaims,
  formatSerialRoutingSlip,
  inspectEpubAccessibility12,
  isFineRefundable,
  issueW3cVerifiableBadgeJsonLd,
  mineWebVttTranscriptEntities,
  normalizeCallNumberKey,
  parseEdifactMessageTree,
  parseLatexSegmentsToAccessibleMath,
  predictNextSerialIssues,
  previewBulkEditProfileDryRun,
  rankWithScoliaBibliometrics,
  reconcileBookClubKitReturn,
  rerankCalibratedFairRecommendations,
  resolveBatchGroupHoldCompletion,
  resolvePatronNoticeChannels,
  runCitationGraphHybridRag,
  scoreEuropeanaPublishingTier,
  screenProblematicPaperSubmission,
  searchOcrPagesFuzzy,
  splitSanskritSandhiCompounds,
  summarizeDonorStewardshipImpact,
  validateKbartRp92026Compliance,
} from '../frontend/src/domain/index.ts';
import { UI_LANGUAGE_OPTIONS, getTranslation } from '../frontend/src/i18n/translations.ts';
import { createInitialDemoDatabase, DEMO_USER_IDS } from '../frontend/src/services/demoSeed.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';

describe('Phase 11 Global Standards, Indic AI, OER & Institutional Resilience', () => {
  it('supports batch holds, shelving hold policy, hard due dates, notice matrix, idle lock & preservation trains', () => {
    const res = resolveBatchGroupHoldCompletion('r1', [
      { id: 'r1', member_id: 'm1', book_id: 'b1', status: 'Queued', hold_group_batch_id: 'BATCH-1', created_at: '2026-01-01', expires_at: null, copy_id: null },
      { id: 'r2', member_id: 'm1', book_id: 'b2', status: 'Queued', hold_group_batch_id: 'BATCH-1', created_at: '2026-01-01', expires_at: null, copy_id: null },
    ]);
    expect(res.winningId).toBe('r1');
    expect(res.siblingIdsToCancel).toEqual(['r2']);

    expect(evaluateShelvingLocationHoldPolicy({ shelving_hold_policy: 'ReferenceBlocked', format: 'Reference' }).permitted).toBe(false);
    expect(clampDueDateToHardLimit('2026-12-28', '2026-12-15')).toBe('2026-12-15');
    expect(isFineRefundable({ is_nonrefundable: true, notes: '' })).toBe(false);
    expect(resolvePatronNoticeChannels({ overdueAlert: { email: true, push: true, smsDigest: true } }).overdueAlert.smsDigest).toBe(true);
    expect(evaluateIdleSessionLock(0, 16 * 60 * 1000, 15).shouldLock).toBe(true);
    expect(evaluateFloatingBranchCap('South Branch', 'Paperback', { 'South Branch::Paperback': 25 }, 25).allowFloatHere).toBe(false);
    expect(advancePreservationTrainStage('Waitlist')).toBe('InTrain');
    expect(advancePreservationTrainStage('InTrain')).toBe('Bindery');
  });

  it('validates bulk edit dry runs, EDIFACT trees, KBART RP-9-2026, EPUB A11y 1.2, PPS, maDMP & ORKG claims', () => {
    const db = createInitialDemoDatabase();
    const dryRun = previewBulkEditProfileDryRun(db.books, 'Computer', 'reading_level', 'InvalidLevel');
    expect(dryRun.errors.length).toBeGreaterThan(0);

    const edifact = parseEdifactMessageTree("UNH+1+ORDERS'BGM+220+PO1'LIN+1++9781449373320'UNT+4+1'");
    expect(edifact.lineItemCount).toBe(1);

    const kbart = validateKbartRp92026Compliance('publication_title\ttitle_url\tcoverage_depth\tpublication_type\nA\thttps://x\tfulltext\taudio');
    expect(kbart.compliant).toBe(true);
    expect(kbart.hasMultimediaTypes).toBe(true);

    const a11y = inspectEpubAccessibility12(db.books[0]!);
    expect(a11y.scorePct).toBeGreaterThan(0);

    const pps = screenProblematicPaperSubmission({
      title: 'Evaluation of Counterfeit Consciousness in Federated Retrieval',
      abstract: 'We evaluate counterfeit consciousness vs flagship NLP models.',
      authors: ['Dr. Rao'],
      editorNames: ['Dr. Rao'],
    });
    expect(pps.riskScore).toBeGreaterThan(0);
    expect(pps.coiFlags.length).toBe(1);

    const madmp = buildRdaMadmpJson({
      dmpId: 'dmp-2026-01',
      title: 'Study',
      contactName: 'Dr. Rao',
      funderName: 'DST',
      repositoryDoi: '10.5281/zenodo.1',
      datasetTitle: 'Corpus',
      licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    });
    expect(madmp).toContain('dmp');

    const imrad = evaluateImradAndAbstractCoverage('Our objective method dataset experiment accuracy 94% conclude open-access.', true);
    expect(imrad.scorePct).toBe(100);

    const claims = extractScientificTableToOrkgClaims('MRR@10 | 0.89 | ratio');
    expect(claims[0]?.predicate).toBe('MRR@10');
  });

  it('generates OpenBadges VCDM, LTI 1.3, OER savings, Modern MARC $0, EDM, LIDO, Kiwix ZIM, CITATION.cff & CodeMeta', () => {
    const db = createInitialDemoDatabase();
    const vc = issueW3cVerifiableBadgeJsonLd({ recipientName: 'Aarav', recipientId: 'm1', achievementTitle: 'SIFT AI Badge', description: 'Lateral verification', criteriaSummary: 'Passed SIFT' });
    expect(vc).toContain('OpenBadgeCredential');

    const lti = buildLti13DeepLinkingConfig(db.courses![0]!);
    expect(lti.imsccXml).toContain('IMS Common Cartridge');

    const oer = computeOerAffordabilityReport(db.courses ?? [], db.course_reserve_items ?? []);
    expect(oer.totalStudentSavingsInr).toBeGreaterThanOrEqual(0);

    const marc = enrichModernMarcRecord(db.books[0]!);
    expect(marc.marc245_650Preview).toContain('=245');
    expect(detectSemanticMarcDuplicates([db.books[0]!, db.books[0]!]).length).toBeGreaterThan(0);

    const repo = db.repository_items![0]!;
    expect(buildCitationCffYaml(repo)).toContain('cff-version: 1.2.0');
    expect(buildCodeMetaJsonLd(repo)).toContain('SoftwareSourceCode');

    expect(exportBookToEdmJsonLd(db.books[0]!)).toContain('edm:ProvidedCHO');
    expect(exportArchivalToLidoXml({ id: 'arch-1', title: 'Sutra Plate', creator: 'Nalanda', dateLabel: '1945' })).toContain('lidoWrap');
    expect(scoreEuropeanaPublishingTier(db.books[0]!).metadataTier).toMatch(/Tier/);
    expect(buildKiwixZimManifestJson(db.books, db.oral_histories ?? [])).toContain('openzim-kiwix-hotspot-v1');
    expect(evaluateReadingBingoBoard(db.loans, db.books).cells.length).toBe(5);
    expect(buildDonorBookplateCard('Title', 'Patron', 'Fund')).toContain('MARC 541');
  });

  it('powers Virtual Shelf, Beyond CER/WER OCR repair, CG-RAG, STEM MathML, Sandhi, Era converter, SCOLIA & Indic UI packs', () => {
    const db = createInitialDemoDatabase();
    expect(normalizeCallNumberKey('005.133 BLO')).toContain('000005');
    expect(buildVirtualShelfNeighbors(db.books, db.books[0]!.id, 2).length).toBeGreaterThan(0);
    expect(evaluateOcrRetrievalImpact(db.books[0]!).totalTokens).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(searchOcrPagesFuzzy(db.books[0]?.ocr_pages ?? [], 'consnsus'))).toBe(true);

    expect(computeResharePodAnalytics(db.ill_requests ?? []).inNetworkFillRatePct).toBeGreaterThan(0);
    expect(evaluateSiftScenarioChoice('sift-2', 1).passed).toBe(true);
    if (db.oral_histories?.[0]) {
      expect(mineWebVttTranscriptEntities(db.oral_histories[0]).cueCount).toBeGreaterThanOrEqual(0);
    }

    const cgrag = runCitationGraphHybridRag('data', db.books, db.book_relations ?? [], db.repository_items ?? []);
    expect(cgrag.seedBookTitles.length).toBeGreaterThan(0);

    const math = parseLatexSegmentsToAccessibleMath('Compute $E = \\frac{1}{2}$ now.');
    expect(math.spokenMathSummary).toContain('divided by');
    expect(computeReadabilityScore('Short clear text sentence.').fkgEstimate).toBeGreaterThan(0);

    expect(splitSanskritSandhiCompounds('अर्थशास्त्रनीति')).toContain('शास्त्र');
    expect(convertIndicEraYearToGregorian(1945, 'VikramaSamvat').gregorianYear).toBe(1888);
    expect(classifyIndicManuscriptRegions('Iti Samvat 1945')[0]?.regionType).toBe('Colophon');
    expect(rerankCalibratedFairRecommendations(db.books, ['Computer Science'], 4).items.length).toBeLessThanOrEqual(4);
    expect(rankWithScoliaBibliometrics(db.repository_items ?? []).length).toBe((db.repository_items ?? []).length);
    expect(evaluateTasteQuizMatches(db.books, { mood: 'Analytical', pace: 'Any', format: 'Any' }).length).toBeGreaterThan(0);

    expect(UI_LANGUAGE_OPTIONS.map((o) => o.code)).toEqual(expect.arrayContaining(['en', 'hi', 'te', 'gu', 'ml']));
    expect(getTranslation('te', 'navCatalog').length).toBeGreaterThan(0);
    expect(getTranslation('gu', 'navCatalog').length).toBeGreaterThan(0);
    expect(getTranslation('ml', 'navCatalog').length).toBeGreaterThan(0);
  });

  it('executes NISO privacy, ERM overlap, Serial routing, FX variance, Kit check-in & end-to-end DemoLibraryService methods', async () => {
    const db = createInitialDemoDatabase();
    const pseudoHash = computePseudonymizedLoanHash('user-1');
    expect(pseudoHash).toMatch(/^pseudo_[0-9a-f]{8}$/);
    expect(evaluateNisoPrivacyCompliance({ hasPseudonymization: true, kThreshold: 5, hasDpdpErasure: true, hasConsentTable: true, zeroAnonPiiExpose: true }).scorePct).toBe(100);
    expect(analyzeErmPackageOverlapAndCpu(db.kbart_holdings ?? [], db.counter_usage_reports ?? []).overlapPct).toBeGreaterThanOrEqual(0);
    if (db.serial_subscriptions?.[0]) {
      expect(predictNextSerialIssues(db.serial_subscriptions[0]).length).toBe(3);
    }
    expect(formatSerialRoutingSlip('Journal', 'Vol.1', ['Prof. A', 'Prof. B'])).toContain('Prof. A');
    expect(evaluateStandingOrderFxVariance(1000, 'USD', 84, 88.8).varianceInr).toBeGreaterThan(0);
    expect(reconcileBookClubKitReturn(10, 10, true).complete).toBe(true);
    expect(summarizeDonorStewardshipImpact(db.book_donations, db.loans).totalDonations).toBeGreaterThanOrEqual(0);
    expect(checkEquipmentBundleAvailability(db.equipment_bundles![0]!.equipment_ids, db.equipment_items ?? []).summary.length).toBeGreaterThan(0);

    const svc = new DemoLibraryService();
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const card = await svc.issueVirtualLibraryCard();
    expect(card.virtual_card_code).toMatch(/^NL-VC-/);
    await svc.updatePatronNoticePreferences({ overdueAlert: { email: true, push: true, smsDigest: true } });
    await svc.placeBatchHoldGroup([db.books[0]!.id, db.books[1]!.id]);
    const booking = await svc.bookMemoryLabStation({ station_name: 'VHS Station 1', media_format: 'VHS-to-MP4', booking_date: '2026-12-28', slot: 'Morning', usb_checklist_confirmed: true });
    expect(booking.status).toBe('Confirmed');
    const alt = await svc.requestAlternativeFormat({ bookId: db.books[0]!.id, requestedFormat: 'DAISY_Audio' });
    expect(alt.sugamya_reference).toMatch(/^DFI-/);
    await svc.trackEresourceOutboundClick('openurl');

    svc.switchDemoRole(DEMO_USER_IDS.librarian);
    const snap = await svc.loadSnapshot();
    const batchRes = snap.reservations.find((r) => Boolean(r.hold_group_batch_id));
    if (batchRes) {
      await svc.fulfillBatchHoldWinner(batchRes.id);
    }
    const pseudoCount = await svc.pseudonymizeClosedLoans();
    expect(pseudoCount).toBeGreaterThanOrEqual(0);
    const inc = await svc.recordPatronIncident({ member_id: null, patron_label: 'Guest', category: 'Facility', severity: 'Low', description: 'Spill', suspension_until: null, status: 'Open' });
    await svc.resolvePatronIncident(inc.id, 'Resolved');
    await svc.saveShiftHandover({ shift_label: 'Evening', bookdrop_swept: true, lockers_audited: true, unreturned_keys_count: 0, pinned_note: 'All clear' });
    await svc.saveBulkEditProfile({ profile_name: 'Test Rule', target_type: 'Books', query_filter: 'Reference', target_field: 'shelving_hold_policy', new_value: 'ReferenceBlocked' });
    const tr = await svc.createPreservationTrain({ trainName: 'Repair Train #9', bookId: db.books[0]!.id, notes: 'Rebind' });
    const adv = await svc.advancePreservationTrain(tr.id);
    expect(adv.stage).toBe('InTrain');
    if (snap.serial_routing_lists?.[0]) {
      await svc.advanceSerialRoutingHolder(snap.serial_routing_lists[0].id);
    }
    if (snap.repository_items?.[0]) {
      const rev = await svc.updateRepositoryReviewDecision(snap.repository_items[0].id, 'Approved', 'Dr. Test', 'Verified');
      expect(rev.peer_review_status).toBe('Approved');
    }
  });
});
