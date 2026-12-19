import { z } from 'zod';

export const MemberRoleSchema = z.enum(['patron', 'librarian', 'admin']);
export const MemberStatusSchema = z.enum(['Active', 'Suspended']);

export const MemberSchema = z.object({
  id: z.string().uuid(),
  member_code: z.string().trim().min(1, 'Member code is required'),
  full_name: z.string().trim().min(1, 'Full name is required').max(160),
  email: z.string().email('Valid email is required'),
  phone: z.string().trim().default(''),
  github_username: z.string().trim().min(1).nullable().default(null),
  role: MemberRoleSchema.default('patron'),
  status: MemberStatusSchema.default('Active'),
  max_loans_override: z.number().int().positive().nullable().default(null),
  notify_email: z.boolean().default(true),
  reading_goal_yearly: z.number().int().min(1).max(200).optional().default(12),
  auto_purge_loan_history: z.boolean().optional(),
  public_profile_enabled: z.boolean().optional(),
  joined_at: z.string().min(10),
  updated_at: z.string().min(10).optional(),
});

export type MemberRole = z.infer<typeof MemberRoleSchema>;
export type MemberStatus = z.infer<typeof MemberStatusSchema>;
export type Member = z.infer<typeof MemberSchema>;
export const MembersCollectionSchema = z.array(MemberSchema);
