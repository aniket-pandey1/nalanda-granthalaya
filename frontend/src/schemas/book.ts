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
  created_at: z.string().min(10),
  updated_at: z.string().min(10).optional(),
});

export type BookFormat = z.infer<typeof BookFormatSchema>;
export type Book = z.infer<typeof BookSchema>;
export const BooksCollectionSchema = z.array(BookSchema);
