import { z } from 'zod';

export const FineStatusSchema = z.enum(['Unpaid', 'Paid', 'Waived']);

export const FineSchema = z.object({
  id: z.string().uuid(),
  loan_id: z.string().uuid(),
  member_id: z.string().uuid(),
  amount: z.number().nonnegative(),
  paid_amount: z.number().nonnegative().default(0),
  currency: z.string().trim().min(3).max(5).default('USD'),
  status: FineStatusSchema,
  assessed_at: z.string().min(10),
  settled_at: z.string().nullable().default(null),
  settled_by: z.string().uuid().nullable().default(null),
  notes: z.string().default(''),
  upi_reference: z.string().optional(),
  upi_submitted_at: z.string().nullable().optional(),
  is_nonrefundable: z.boolean().optional(),
});

export type FineStatus = z.infer<typeof FineStatusSchema>;
export type Fine = z.infer<typeof FineSchema>;
export const FinesCollectionSchema = z.array(FineSchema);
