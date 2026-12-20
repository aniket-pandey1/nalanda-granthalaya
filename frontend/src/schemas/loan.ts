import { z } from 'zod';

export const LoanStatusSchema = z.enum([
  'Pending',
  'Active',
  'Returned',
  'Overdue',
  'Rejected',
]);

export const LoanSchema = z.object({
  id: z.string().uuid(),
  copy_id: z.string().uuid().nullable().default(null),
  book_id: z.string().uuid(),
  member_id: z.string().uuid().nullable().default(null),
  issued_by: z.string().uuid().nullable().default(null),
  checkout_date: z.string().nullable().default(null),
  due_date: z.string().nullable().default(null),
  returned_date: z.string().nullable().default(null),
  renewal_count: z.number().int().nonnegative().default(0),
  status: LoanStatusSchema,
  request_notes: z.string().default(''),
  is_anonymized: z.boolean().optional(),
  recalled_at: z.string().nullable().optional(),
  recall_due_date: z.string().nullable().optional(),
  claim_status: z.enum(['None', 'ClaimsReturned', 'DeclaredLost', 'AgedToLost', 'Resolved']).optional(),
  claimed_returned_at: z.string().nullable().optional(),
  replacement_fee_billed: z.number().nonnegative().optional(),
  created_at: z.string().min(10).optional(),
});

export type LoanStatus = z.infer<typeof LoanStatusSchema>;
export type Loan = z.infer<typeof LoanSchema>;
export const LoansCollectionSchema = z.array(LoanSchema);
