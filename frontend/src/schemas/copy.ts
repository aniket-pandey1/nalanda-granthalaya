import { z } from 'zod';

export const CopyConditionSchema = z.enum(['New', 'Good', 'Fair', 'Damaged']);
export const CopyStatusSchema = z.enum([
  'Available',
  'CheckedOut',
  'Reserved',
  'Lost',
  'Maintenance',
]);

export const CopySchema = z.object({
  id: z.string().uuid(),
  copy_code: z.string().trim().min(1, 'Copy code is required'),
  book_id: z.string().uuid(),
  barcode: z.string().trim().min(1, 'Barcode is required'),
  shelf_location: z.string().trim().min(1, 'Shelf location is required'),
  branch: z.string().trim().optional(),
  is_floating: z.boolean().optional(),
  current_branch: z.string().trim().optional(),
  transit_status: z.enum(['Shelved', 'InTransit', 'Floating']).optional(),
  transit_to_branch: z.string().nullable().optional(),
  transit_slip_code: z.string().nullable().optional(),
  transit_started_at: z.string().nullable().optional(),
  item_kind: z.enum(['Book', 'SeedPacket', 'MediaKit', 'ArchivalItem']).optional(),
  seed_variety: z.string().optional(),
  seed_harvest_year: z.number().int().nullable().optional(),
  germination_notes: z.string().optional(),
  condition: CopyConditionSchema,
  status: CopyStatusSchema,
  acquired_at: z.string().min(10),
  notes: z.string().default(''),
  deleted_at: z.string().nullable().optional(),
  deleted_by: z.string().uuid().nullable().optional(),
  created_at: z.string().min(10).optional(),
});

export type CopyCondition = z.infer<typeof CopyConditionSchema>;
export type CopyStatus = z.infer<typeof CopyStatusSchema>;
export type Copy = z.infer<typeof CopySchema>;
export const CopiesCollectionSchema = z.array(CopySchema);
