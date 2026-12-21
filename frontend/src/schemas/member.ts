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
  household_id: z.string().uuid().nullable().optional(),
  household_role: z.enum(['Primary', 'Adult', 'Youth', 'Minor']).optional(),
  household_privacy_lock: z.boolean().optional(),
  marrakesh_verified: z.boolean().optional(),
  marrakesh_verified_at: z.string().nullable().optional(),
  marrakesh_doc_note: z.string().optional(),
  homebound_eligible: z.boolean().optional(),
  homebound_address: z.string().optional(),
  homebound_route: z.string().optional(),
  orcid_id: z.string().optional(),
  ror_id: z.string().optional(),
  age_tier: z.enum(['Kids', 'Teen', 'Adult', 'Senior']).optional(),
  makerspace_certifications: z.array(z.string()).optional(),
  reading_streak_days: z.number().int().nonnegative().optional(),
  last_logged_read_date: z.string().nullable().optional(),
  virtual_card_code: z.string().nullable().optional(),
  virtual_card_expires_at: z.string().nullable().optional(),
  membership_expires_at: z.string().nullable().optional(),
  hide_patron_name_on_slips: z.boolean().optional(),
  notice_preferences: z.record(z.unknown()).nullable().optional(),
  joined_at: z.string().min(10),
  updated_at: z.string().min(10).optional(),
});

export type MemberRole = z.infer<typeof MemberRoleSchema>;
export type MemberStatus = z.infer<typeof MemberStatusSchema>;
export type Member = z.infer<typeof MemberSchema>;
export const MembersCollectionSchema = z.array(MemberSchema);
