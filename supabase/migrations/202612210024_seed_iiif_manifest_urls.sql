-- Migration 024: Populate live IIIF Presentation v3.0 Manifest URLs on digitized/OCR catalog works
-- so BookDetailModal, OPDS 2.0 feeds, and DigitalReaderModal display direct IIIF manifest & OCR search controls.

UPDATE public.books
SET iiif_manifest_url = 'https://mlvmhcctpmxxqupsdtvn.supabase.co/functions/v1/iiif-manifest?id=' || id::text
WHERE COALESCE(iiif_manifest_url, '') = ''
  AND (
    id IN (
      '11111111-1111-4111-8111-111111111101',
      '11111111-1111-4111-8111-111111111102',
      '11111111-1111-4111-8111-111111111105',
      '11111111-1111-4111-8111-111111111108',
      '11111111-1111-4111-8111-111111111199'
    )
    OR jsonb_array_length(COALESCE(ocr_pages, '[]'::jsonb)) > 0
  );

NOTIFY pgrst, 'reload schema';
