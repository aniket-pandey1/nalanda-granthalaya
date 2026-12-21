import { z } from 'zod';

export const BookFormatSchema = z.enum([
  'Hardcover',
  'Paperback',
  'Ebook',
  'Audiobook',
  'Reference',
]);

export const BookSchema = z.object({
  id: z.string().uuid(),
  isbn_13: z
    .string()
    .trim()
    .regex(/^(\d{13})?$/, 'ISBN-13 must be 13 digits or empty')
    .nullable()
    .transform((v) => v ?? ''),
  isbn_10: z
    .string()
    .trim()
    .regex(/^([\dX]{10})?$/i, 'ISBN-10 must be 10 characters or empty')
    .nullable()
    .transform((v) => v ?? ''),
  title: z.string().trim().min(1, 'Title is required').max(300),
  authors: z.array(z.string().trim().min(1)).min(1, 'At least one author is required'),
  publisher: z.string().trim().default(''),
  pub_year: z.number().int().min(1000).max(2100),
  edition: z.string().trim().default(''),
  genres: z.array(z.string().trim().min(1)).min(1, 'At least one genre is required'),
  tags: z.array(z.string().trim().min(1)).default([]),
  concept_tags: z.array(z.string().trim().min(1)).optional(),
  language: z.string().trim().min(1).default('English'),
  format: BookFormatSchema.default('Paperback'),
  synopsis: z.string().default(''),
  cover_url: z.string().default(''),
  digital_url: z.string().trim().default(''),
  call_number: z.string().trim().min(1, 'Call number is required'),
  replacement_cost: z.number().nonnegative().nullable().optional().default(null),
  is_archived: z.boolean().default(false),
  work_group_id: z.string().trim().nullable().optional(),
  mood_tags: z.array(z.string().trim().min(1)).optional(),
  pace: z.enum(['Slow', 'Medium', 'Fast']).nullable().optional(),
  content_warnings: z.array(z.string().trim().min(1)).optional(),
  accessibility_features: z.array(z.string().trim().min(1)).optional(),
  iiif_manifest_url: z.string().trim().nullable().optional(),
  doi: z.string().trim().nullable().optional(),
  open_alex_id: z.string().trim().nullable().optional(),
  exam_tracks: z.array(z.string().trim().min(1)).optional(),
  reading_level: z.enum(['School', 'UG', 'PG', 'Research', 'General']).optional(),
  is_cdl_restricted: z.boolean().optional(),
  translit_search: z.string().trim().nullable().optional(),
  a11y_schema: z
    .object({
      accessMode: z.array(z.string()).optional(),
      accessModeSufficient: z.array(z.string()).optional(),
      accessibilityFeature: z.array(z.string()).optional(),
      accessibilityHazard: z.array(z.string()).optional(),
      conformsTo: z.string().optional(),
      summary: z.string().optional(),
    })
    .nullable()
    .optional(),
  page_list_count: z.number().int().nonnegative().optional(),
  print_page_map: z
    .array(z.object({ printPage: z.string(), cfi: z.string(), label: z.string() }))
    .optional(),
  media_overlay_smil: z.string().optional(),
  lrm_work_uri: z.string().optional(),
  lrm_expression_notes: z.string().optional(),
  lrm_relator_role: z.string().optional(),
  pda_model: z.enum(['Owned', 'PDA_Unowned', 'EBA_Pool']).optional(),
  pda_preview_count: z.number().int().nonnegative().optional(),
  pda_threshold: z.number().int().positive().optional(),
  ocr_pages: z
    .array(
      z.object({
        page: z.number().int(),
        text: z.string(),
        boxes: z.array(
          z.object({
            x: z.number(),
            y: z.number(),
            w: z.number(),
            h: z.number(),
            text: z.string(),
          })
        ),
      })
    )
    .optional(),
  georef_gcps: z
    .array(
      z.object({
        label: z.string(),
        pixel: z.tuple([z.number(), z.number()]),
        lonLat: z.tuple([z.number(), z.number()]),
      })
    )
    .optional(),
  series_name: z.string().trim().optional(),
  series_position: z.number().int().positive().nullable().optional(),
  tk_labels: z.array(z.string().trim().min(1)).optional(),
  external_link_health: z.enum(['Healthy', 'Redirected', 'Broken', 'Unchecked']).optional(),
  memento_url: z.string().trim().optional(),
  cultural_protocol: z.enum(['Open', 'CommunityOnly', 'ElderApprovalRequired', 'SeasonalRestriction']).optional(),
  shelving_hold_policy: z.enum(['Allow', 'ReferenceBlocked', 'StaffOnly']).optional(),
  hard_due_date: z.string().nullable().optional(),
  bookplate_donor: z.string().trim().optional(),
  bookplate_endowment: z.string().trim().optional(),
  is_challenged: z.boolean().optional(),
  challenge_context: z.string().trim().optional(),
  openaire_grant_id: z.string().trim().optional(),
  in_library_use_only: z.boolean().optional(),
  in_house_use_count: z.number().int().nonnegative().optional(),
  audio_duration_minutes: z.number().int().nonnegative().nullable().optional(),
  isbdm_statement: z.string().trim().optional(),
  fast_add_profile: z.string().trim().optional(),
  deleted_at: z.string().nullable().optional(),
  deleted_by: z.string().uuid().nullable().optional(),
  created_at: z.string().min(10),
  updated_at: z.string().min(10).optional(),
});

export type BookFormat = z.infer<typeof BookFormatSchema>;
export type Book = z.infer<typeof BookSchema>;
export const BooksCollectionSchema = z.array(BookSchema);
