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
  condition: CopyConditionSchema,
  status: CopyStatusSchema,
  acquired_at: z.string().min(10),
  notes: z.string().default(''),
  created_at: z.string().min(10).optional(),
});

export type CopyCondition = z.infer<typeof CopyConditionSchema>;
export type CopyStatus = z.infer<typeof CopyStatusSchema>;
export type Copy = z.infer<typeof CopySchema>;
export const CopiesCollectionSchema = z.array(CopySchema);
