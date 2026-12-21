import { describe, expect, it } from 'vitest';
import {
  KOHA_FAST_ADD_TEMPLATES,
  NISO_RP8_2026_JAV_STAGES,
  auditRagFormBiasAndAlignment,
  buildCartCallNumberPicklist,
  buildDataCite46Xml,
  buildFairDigitalObjectRecord,
  buildFrictionlessDataPackageJson,
  buildGeoJsonSpatialPreview,
  buildIsbdmManifestationRecord,
  buildJatsArticleVersionXml,
  buildLibStaticArchivalHtml,
  buildPrivacyFirstAnalyticsSummary,
  classifyAudioDurationTier,
  evaluateCourseExcerptCompliance,
  evaluateEbaPoolSelection,
  evaluateErmRenewalQueue,
  exportCartToBibtexBundle,
  formatJavBadgeLabel,
  maskPatronNameForSlip,
  parsePlainCitationsToBibtex,
} from '../frontend/src/domain/index.ts';
import { DEMO_USER_IDS } from '../frontend/src/services/demoSeed.ts';
import { DemoLibraryService } from '../frontend/src/services/libraryService.ts';

describe('Phase 13 NISO JAV 2026, DataCite 4.6, ISBDM, ARM, EBA & OPAC Cart', () => {
  const sampleRepo = {
    id: 'rep-13-01',
    title: 'Multilingual Epigraphy Knowledge Graph',
    item_type: 'Dataset' as const,
    authors: ['Dr. K. Iyer'],
    orcid_ids: ['0000-0002-1825-0097'],
    department: 'Indology',
    publication_year: 2026,
    abstract: 'Machine-actionable dataset with GeoJSON spatial bounds.',
    doi: '10.5281/zenodo.99913',
    license: 'CC-BY-4.0',
    file_url: 'https://example.org/dataset.csv',
    status: 'Published' as const,
    submitted_by: null,
    jav_stage: 'EVoR' as const,
    datacite_rrid: 'SCR_025812',
    datacite_cstr: 'CSTR:31253.11.nalanda.2026',
    created_at: '2026-01-01T00:00:00Z',
  };

  it('builds NISO RP-8-2026 JAV JATS, DataCite 4.6 XML, Frictionless datapackage.json, FDO, Lib-Static & BibTeX', () => {
    expect(NISO_RP8_2026_JAV_STAGES.VoR.fullName).toBe('Version of Record');
    expect(formatJavBadgeLabel('EVoR')).toContain('Enhanced Version of Record');
    expect(buildJatsArticleVersionXml(sampleRepo)).toContain('EVoR - Enhanced Version of Record');

    const dcXml = buildDataCite46Xml(sampleRepo, {
      resourceTypeGeneral: 'Project',
      translationOfDoi: '10.5281/zenodo.1000',
      translatorName: 'R. Deshmukh',
    });
    expect(dcXml).toContain('kernel-4.6/metadata.xsd');
    expect(dcXml).toContain('relatedIdentifierType="RRID"');
    expect(dcXml).toContain('relatedIdentifierType="CSTR"');
    expect(dcXml).toContain('relationType="IsTranslationOf"');
    expect(dcXml).toContain('contributorType="Translator"');

    const dp = JSON.parse(buildFrictionlessDataPackageJson(sampleRepo));
    expect(dp.$schema).toContain('datapackage.org');
    expect(dp.resources[0].mediatype).toBe('text/csv');

    const fdo = JSON.parse(buildFairDigitalObjectRecord(sampleRepo));
    expect(fdo.fdoSpecVersion).toBe('FDO-Forum-2026-1.0');
    expect(fdo.pidKernelInformation.javLifecycleStage).toBe('EVoR');

    const staticHtml = buildLibStaticArchivalHtml({
      title: 'Test Folio',
      authors: ['Scribe A'],
      year: 2026,
      identifier: '10.5281/test',
      summary: 'Archival text',
      citationLine: 'Scribe A (2026). Test Folio.',
    });
    expect(staticHtml).toContain('name="DC.title"');
    expect(staticHtml).toContain('Lib-Static');

    const bib = parsePlainCitationsToBibtex('Sharma, A. (2025). "Vector Search for Sanskrit". 10.5281/zenodo.12');
    expect(bib.entriesCount).toBe(1);
    expect(bib.bibtex).toContain('doi = {10.5281/zenodo.12}');
  });

  it('evaluates ISBDM, CLA fair-dealing compliance, GeoJSON spatial bounds, Form Bias, Duration tiers, Slip Masking & EBA', () => {
    const sampleBook = {
      id: 'b-13-1',
      isbn_13: '9781449373320',
      isbn_10: '',
      title: 'Designing Data-Intensive Applications',
      authors: ['Martin Kleppmann'],
      publisher: 'O’Reilly Media',
      pub_year: 2017,
      edition: '1st',
      genres: ['Computer Science'],
      tags: [],
      concept_tags: [],
      language: 'English',
      format: 'Audiobook' as const,
      audio_duration_minutes: 165,
      synopsis: 'Foundational systems architecture monograph covering replication, partitioning, and consensus protocols in depth.',
      cover_url: '',
      digital_url: '',
      call_number: '005.1 KLE',
      replacement_cost: 1200,
      is_archived: false,
      in_library_use_only: false,
      in_house_use_count: 3,
      cultural_protocol: 'Open' as const,
      shelving_hold_policy: 'Allow' as const,
      is_challenged: false,
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    };

    const isbdm = buildIsbdmManifestationRecord(sampleBook);
    expect(isbdm.isbdmCompliant).toBe(true);
    expect(isbdm.carrierCategory).toContain('audio');

    expect(evaluateCourseExcerptCompliance(300, 25, 2).compliant).toBe(true);
    expect(evaluateCourseExcerptCompliance(300, 90, 3).compliant).toBe(false);

    const geo = buildGeoJsonSpatialPreview(
      '{"type":"Point","coordinates":[77.2,28.6]}'
    );
    expect(geo.valid).toBe(true);
    expect(geo.centroid).toEqual([77.2, 28.6]);

    const bias = auditRagFormBiasAndAlignment('compare schema marc policy', [sampleBook]);
    expect(bias.alignmentStyle).toBe('SchemaJson');
    expect(KOHA_FAST_ADD_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    expect(classifyAudioDurationTier(165)).toBe('Quick Listen (<3h)');
    expect(classifyAudioDurationTier(420)).toBe('Standard (3-8h)');
    expect(maskPatronNameForSlip('Ananya Iyer', 'MEM-001', true)).toContain('A*** I***');

    expect(exportCartToBibtexBundle([sampleBook])).toContain('@book{');
    expect(buildCartCallNumberPicklist([sampleBook])).toContain('[005.1 KLE]');

    const eba = evaluateEbaPoolSelection([sampleBook], [], 5000);
    expect(eba.candidates[0]?.recommendPurchase).toBe(true);

    const erm = evaluateErmRenewalQueue(
      [
        {
          id: 'lic-1',
          package_name: 'Springer AI',
          vendor_name: 'Springer',
          start_date: '2026-01-01',
          end_date: '2026-12-30',
          annual_cost: 50000,
          ill_electronic_permitted: true,
          perpetual_access: false,
          terms_summary: '',
          created_at: '2026-01-01',
        },
      ],
      [],
      '2026-12-01'
    );
    expect(erm[0]?.statusTag).toBe('RenewSoon');

    const telemetry = buildPrivacyFirstAnalyticsSummary({
      books: [sampleBook],
      loans: [],
      repository_items: [sampleRepo],
      ill_requests: [],
      library_settings: { eresource_click_stats: { openurl: 4 } } as never,
    });
    expect(telemetry.cookieBannerRequired).toBe(false);
    expect(telemetry.outboundChannelClicks).toBe(4);
  });

  it('executes Phase 13 DemoLibraryService methods end-to-end', async () => {
    const svc = new DemoLibraryService();
    svc.switchDemoRole(DEMO_USER_IDS.ananya);
    const snap = await svc.loadSnapshot();
    const bookId = snap.books[0]!.id;

    const added = await svc.addToBookCart(bookId, 'Thesis chapter reference');
    expect(added.book_id).toBe(bookId);

    const maskedMember = await svc.toggleHidePatronNamePreference(true);
    expect(maskedMember.hide_patron_name_on_slips).toBe(true);

    const joined = await svc.joinCollectionCommunity('indic-epigraphy');
    expect(joined.member_count).toBeGreaterThanOrEqual(25);

    await svc.removeFromBookCart(bookId);
    const afterCartSnap = await svc.loadSnapshot();
    expect((afterCartSnap.book_cart_items ?? []).some((c) => c.book_id === bookId)).toBe(false);

    svc.switchDemoRole(DEMO_USER_IDS.librarian);
    if (snap.repository_items?.[0]) {
      const updatedRepo = await svc.updateRepositoryJavMetadata(snap.repository_items[0].id, {
        javStage: 'CVoR',
        dataciteRrid: 'SCR_099999',
      });
      expect(updatedRepo.jav_stage).toBe('CVoR');
    }

    const arm = await svc.saveArmRemediationRecord({
      book_id: bookId,
      book_title: snap.books[0]!.title,
      remediation_type: 'MathML',
      conformance_wcag: 'WCAG 2.2 AA',
      remediation_source: 'Nalanda Accessibility Lab',
      notes: 'Equation tagging complete.',
      verified_by: 'Staff',
    });
    expect(arm.remediation_type).toBe('MathML');

    const ebaRow = await svc.saveEbaAllocation({
      book_id: bookId,
      book_title: snap.books[0]!.title,
      pool_name: 'CS EBA 2026',
      deposit_inr: 1500,
      usage_clicks: 12,
      selected_permanent: false,
      fiscal_year: 'FY2026-27',
    });
    const perm = await svc.selectEbaPermanentTitle(ebaRow.id);
    expect(perm.selected_permanent).toBe(true);
  });
});
