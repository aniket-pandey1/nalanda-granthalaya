import { describe, expect, it } from 'vitest';
import {
  STM_PEER_REVIEW_PRESETS,
  analyzeCitationContextSentiment,
  auditGroupQueryFairness,
  buildCirculationReceiptText,
  buildDoraNarrativeCvMarkdown,
  buildMlCommonsCroissantJsonLd,
  buildOverlayEndorsementReceipt,
  calculateInstitutionalSroi,
  calculatePatronPersonalValueSavings,
  classifyUnSdgGoals,
  cloneCirculationPolicyConfig,
  computeDifferentiallyPrivateCount,
  computeHouseholdOverdueSummary,
  computePrisma2020FlowStats,
  evaluateAshraeVaultRiskAlert,
  evaluateConspectusStrengthLabel,
  evaluateEcardSelfRenewalEligibility,
  exportKnowledgeGraphToObsidianCanvas,
  formatStmPeerReviewTags,
  getItemCirculationModeBadge,
  runWarcGptArchiveRag,
  segmentIndicManuscriptParallelFolio,
  suggestPrismaInclusionDecision,
  summarizeInstitutionalSdgs,
} from '../frontend/src/domain/index.ts';
import { DEMO_USER_IDS } from '../frontend/src/services/demoSeed.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';

describe('Phase 12 Open Science, Discovery AI & Governance Domain', () => {
  it('generates MLCommons Croissant 1.1 JSON-LD, STM Z39.106 tags & COAR Overlay endorsement receipts', () => {
    const sampleItem = {
      id: 'repo-1',
      title: 'Indic Epigraphy Corpus',
      item_type: 'Dataset' as const,
      authors: ['Dr. A. Sharma'],
      orcid_ids: ['0000-0002-1825-0097'],
      department: 'Indology',
      publication_year: 2026,
      abstract: 'Climate resilience and renewable energy manuscript corpus for equitable education.',
      doi: '10.5281/zenodo.999',
      license: 'CC-BY-4.0',
      file_url: 'https://example.org/data.parquet',
      status: 'Published' as const,
      submitted_by: null,
      view_count: 10,
      download_count: 5,
      credit_roles: [{ name: 'Dr. A. Sharma', roles: ['Data Curation', 'Software'] }],
      supplements: [],
      retraction_status: 'Clear' as const,
      stm_peer_review_tags: [],
      un_sdg_tags: [],
      overlay_endorsements: [],
      created_at: '2026-01-01T00:00:00Z',
    };

    const croissant = JSON.parse(buildMlCommonsCroissantJsonLd(sampleItem));
    expect(croissant['@type']).toBe('sc:Dataset');
    expect(croissant['cr:conformsTo']).toContain('croissant/1.1');
    expect(croissant['odrl:hasPolicy']['odrl:permission']['odrl:duty']).toBe('odrl:attribute');

    const stmTags = formatStmPeerReviewTags([], 'OpenTransparent');
    expect(stmTags).toHaveLength(4);
    expect(stmTags[0]).toContain(STM_PEER_REVIEW_PRESETS.OpenTransparent.identityTransparency);

    const receipt = buildOverlayEndorsementReceipt(sampleItem, 'PCI Informatics', 'Verified reproducibility.');
    const ldn = JSON.parse(receipt.ldnPayloadJson);
    expect(ldn.type).toContain('coar-notify:EndorsementAction');
    expect(ldn.object.name).toBe('Indic Epigraphy Corpus');

    const sdgs = classifyUnSdgGoals(sampleItem.title, sampleItem.abstract);
    expect(sdgs.length).toBeGreaterThan(0);
    const summary = summarizeInstitutionalSdgs([sampleItem]);
    expect(summary.length).toBeGreaterThan(0);

    const cv = buildDoraNarrativeCvMarkdown(null, '0000-0002-1825-0097', [sampleItem], []);
    expect(cv).toContain('DORA');
    expect(cv).toContain('Indic Epigraphy Corpus');
    expect(cv).toContain('Data Curation');
  });

  it('supports CC30k citation sentiment, PRISMA 2020 systematic reviews, WARC-GPT, fairness, IndicDocLayout & Canvas 1.0', () => {
    const intent = analyzeCitationContextSentiment('This paper will replicate and validate the benchmark baseline.');
    expect(intent.intent).toBe('ReplicationSupport');

    const suggestion = suggestPrismaInclusionDecision('Digital library retrieval evaluation study.', ['retrieval', 'library']);
    expect(suggestion.recommendedStage).toBe('Eligibility');

    const prismaStats = computePrisma2020FlowStats([
      {
        stage: 'Included',
        exclusion_reason: '',
      },
    ]);
    expect(prismaStats.included).toBe(1);

    const warc = runWarcGptArchiveRag('nalanda', [
      {
        id: 'w1',
        title: 'Nalanda Web Snap',
        source_url: 'https://nalanda.in',
        memento_url: 'https://web.archive.org/web/2026/nalanda.in',
        wacz_checksum: 'sha256:abc',
        qa_grade: 'Excellent',
        link_health: 'Healthy',
        qa_notes: 'Clean snapshot',
        checked_at: '2026-01-01',
      },
    ]);
    expect(warc.matchedSnapshots).toHaveLength(1);

    const blocks = segmentIndicManuscriptParallelFolio('Header Line\nVerse one line\nSamvat 1840 colophon', 'Header En\nVerse En');
    expect(blocks[0].regionLabel).toBe('Header');
    expect(blocks[2].regionLabel).toBe('Colophon');

    const fairness = auditGroupQueryFairness([
      {
        id: 'b1',
        isbn_13: '',
        isbn_10: '',
        title: 'En',
        authors: ['A'],
        publisher: '',
        pub_year: 2020,
        edition: '',
        genres: [],
        tags: [],
        concept_tags: [],
        language: 'English',
        format: 'Paperback',
        synopsis: '',
        cover_url: '',
        digital_url: 'https://example.org',
        call_number: '001',
        replacement_cost: 500,
        is_archived: false,
        in_library_use_only: false,
        in_house_use_count: 0,
        cultural_protocol: 'Open',
        shelving_hold_policy: 'Allow',
        is_challenged: false,
        created_at: '',
        updated_at: '',
      },
    ]);
    expect(fairness.overallParityScorePct).toBeGreaterThanOrEqual(40);

    const canvas = JSON.parse(
      exportKnowledgeGraphToObsidianCanvas(
        {
          id: 'b1',
          isbn_13: '',
          isbn_10: '',
          title: 'Root',
          authors: ['Author'],
          publisher: '',
          pub_year: 2025,
          edition: '',
          genres: [],
          tags: [],
          concept_tags: [],
          language: 'English',
          format: 'Hardcover',
          synopsis: '',
          cover_url: '',
          digital_url: '',
          call_number: '005.1',
          replacement_cost: 500,
          is_archived: false,
          in_library_use_only: false,
          in_house_use_count: 0,
          cultural_protocol: 'Open',
          shelving_hold_policy: 'Allow',
          is_challenged: false,
          created_at: '',
          updated_at: '',
        },
        [],
        [],
        []
      )
    );
    expect(canvas.nodes).toHaveLength(1);
  });

  it('computes Library Value Calculator, SROI, Household Rollups, Receipts, eCard eligibility, In-Library mode, DP, Conspectus & CSP', () => {
    const receipt = buildCirculationReceiptText('Checkout', 'Aarav', 'Designing Data-Intensive Apps', '2026-04-01');
    expect(receipt).toContain('Action: Checkout');

    const savings = calculatePatronPersonalValueSavings([], [], 650);
    expect(savings.estimatedRetailSavedInr).toBe(0);

    const sroi = calculateInstitutionalSroi(200, 50);
    expect(sroi.sroiRatio).toBeGreaterThan(0);

    const hh = computeHouseholdOverdueSummary(
      { id: 'm1', household_id: 'h1' } as never,
      [
        { id: 'm1', full_name: 'One', household_id: 'h1' } as never,
        { id: 'm2', full_name: 'Two', household_id: 'h1' } as never,
      ],
      [{ id: 'l1', member_id: 'm2', status: 'Overdue' } as never]
    );
    expect(hh.householdOverdueCount).toBe(1);

    expect(evaluateEcardSelfRenewalEligibility({ status: 'Active', virtual_card_expires_at: null, membership_expires_at: null }, 100).eligible).toBe(true);
    expect(evaluateEcardSelfRenewalEligibility({ status: 'Suspended', virtual_card_expires_at: null, membership_expires_at: null }, 0).eligible).toBe(false);

    expect(getItemCirculationModeBadge({ in_library_use_only: true, digital_url: '' }, 2)).toBe('In Library Use Only');

    const dp = computeDifferentiallyPrivateCount(40, 0.5, 19);
    expect(dp.epsilonSpent).toBe(0.5);
    expect(evaluateConspectusStrengthLabel(5)).toContain('Comprehensive');

    const risk = evaluateAshraeVaultRiskAlert([], [], []);
    expect(risk.recommendedPriorityTier).toBe('Tier3_Monitor');
    const cloned = cloneCirculationPolicyConfig('Main Branch', 'South Science Annex', 8, 21);
    expect(cloned.policyName).toContain('South Science Annex');
  });

  it('executes Phase 12 DemoLibraryService RPC equivalents end-to-end', async () => {
    const service = new DemoLibraryService();

    // 1. Patron self-service eCard renewal & in-house desk scan
    service.switchDemoRole(DEMO_USER_IDS.ananya);
    const renewed = await service.selfRenewEcard();
    expect(renewed.membership_expires_at).toBeTruthy();

    const snapBefore = await service.loadSnapshot();
    const firstBookId = snapBefore.books[0]!.id;
    const scanCount = await service.recordInHouseBookUse(firstBookId);
    expect(scanCount).toBeGreaterThanOrEqual(1);

    if (snapBefore.reservations[0]) {
      const updatedRes = await service.setReservationPatronExpiry(snapBefore.reservations[0].id, '2027-01-15');
      expect(updatedRes.patron_expires_at).toBe('2027-01-15');
    }

    const cand = await service.createPrismaCandidate({
      topic: 'Open Peer Review',
      candidate_title: 'Transparent Reviewer Taxonomy Study',
      source_db: 'OpenAlex',
      abstract_snippet: 'Empirical study of STM Z39.106 peer review metadata.',
      stage: 'Identification',
      exclusion_reason: '',
    });
    expect(cand.id).toBeTruthy();

    // 2. Staff operations: PRISMA stage, Conspectus, Risk, DP Budget, STM tagging & Email receipt
    service.switchDemoRole(DEMO_USER_IDS.librarian);
    const moved = await service.updatePrismaStage(cand.id, 'Included', '');
    expect(moved.stage).toBe('Included');

    const conspectus = await service.saveConspectusEntry({
      subject_division: 'Quantum Computing & Cryptography',
      call_range: '004.1–004.9',
      existing_strength: 3,
      current_intensity: 4,
      desired_level: 5,
      acq_unit: 'stem',
    });
    expect(conspectus.acq_unit).toBe('stem');

    const risk = await service.saveRiskRegisterEntry({
      asset_or_zone: 'Rare Vault Floor 3',
      hazard_type: 'Mold',
      priority_tier: 'Tier2_High',
      salvage_playbook: 'Activate HVAC desiccant wheel.',
      ashrae_threshold_note: 'RH < 52%',
      status: 'Active',
    });
    const resolved = await service.resolveRiskEntry(risk.id, 'Mitigated');
    expect(resolved.status).toBe('Mitigated');

    const dpBudget = await service.consumeAnalyticsDpBudget(0.5);
    expect(dpBudget.dp_epsilon_consumed).toBeGreaterThan(0);

    const receipt = await service.dispatchCirculationReceipt({
      memberId: snapBefore.members[0]?.id ?? renewed.id,
      actionType: 'Checkout',
      bookTitle: snapBefore.books[0]!.title,
      dueDate: '2026-04-30',
    });
    expect(receipt.receipt_body).toContain('NALANDA LIBRARY TRANSACTION RECEIPT');
  });
});
