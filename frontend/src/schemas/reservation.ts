import { z } from 'zod';

export const ReservationStatusSchema = z.enum([
  'Queued',
  'ReadyForPickup',
  'Fulfilled',
  'Expired',
  'Cancelled',
]);

export const TransitStatusSchema = z.enum(['None', 'Requested', 'InTransit', 'AtPickupBranch']);
export const FulfillmentModeSchema = z.enum(['Desk', 'SmartLocker', 'Curbside']);

export const ReservationSchema = z.object({
  id: z.string().uuid(),
  book_id: z.string().uuid(),
  member_id: z.string().uuid(),
  assigned_copy_id: z.string().uuid().nullable().default(null),
  pickup_branch: z.string().trim().optional(),
  transit_status: TransitStatusSchema.optional(),
  fulfillment_mode: FulfillmentModeSchema.optional(),
  locker_code: z.string().nullable().optional(),
  pickup_pin: z.string().nullable().optional(),
  curbside_arrived_at: z.string().nullable().optional(),
  curbside_bay: z.string().nullable().optional(),
  requested_at: z.string().min(10),
  expires_at: z.string().nullable().default(null),
  is_frozen: z.boolean().optional(),
  frozen_until: z.string().nullable().optional(),
  work_group_id: z.string().nullable().optional(),
  is_group_hold: z.boolean().optional(),
  hold_group_batch_id: z.string().nullable().optional(),
  patron_expires_at: z.string().nullable().optional(),
  status: ReservationStatusSchema,
});

export type FulfillmentMode = z.infer<typeof FulfillmentModeSchema>;
export type TransitStatus = z.infer<typeof TransitStatusSchema>;
export type ReservationStatus = z.infer<typeof ReservationStatusSchema>;
export type Reservation = z.infer<typeof ReservationSchema>;
export const ReservationsCollectionSchema = z.array(ReservationSchema);
