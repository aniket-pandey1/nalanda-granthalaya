import { z } from 'zod';

export const LibrarySettingsSchema = z.object({
  id: z.literal(1).default(1),
  library_name: z.string().trim().min(1).max(150),
  library_tagline: z
    .string()
    .max(250)
    .default('Open Community Library · GitHub Pages + Supabase PostgreSQL'),
  loan_period_days: z.number().int().min(1).max(180).default(14),
  max_active_loans: z.number().int().min(1).max(50).default(5),
  max_renewals: z.number().int().min(0).max(20).default(2),
  grace_period_days: z.number().int().min(0).max(30).default(1),
  daily_fine_rate: z.number().nonnegative().max(100).default(5),
  max_fine_cap: z.number().nonnegative().max(1000).default(250),
  max_unpaid_fine_threshold: z.number().nonnegative().max(1000).default(100),
  hold_expiry_hours: z.number().int().min(1).max(336).default(48),
  reminder_days_before_due: z.number().int().min(0).max(14).default(2),
  currency: z.string().trim().min(3).max(5).default('INR'),
  upi_id: z.string().trim().max(120).default(''),
  global_alert_banner: z.string().max(400).optional(),
  staff_idle_timeout_mins: z.number().int().min(1).max(240).optional(),
  eresource_click_stats: z.record(z.number()).optional(),
  dp_epsilon_budget_total: z.number().positive().optional(),
  dp_epsilon_consumed: z.number().nonnegative().optional(),
  cloned_policies: z.array(z.record(z.unknown())).optional(),
  updated_at: z.string().optional(),
});

export type LibrarySettings = z.infer<typeof LibrarySettingsSchema>;
