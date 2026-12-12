import { z } from 'zod';

export const ReservationStatusSchema = z.enum([
  'Queued',
  'ReadyForPickup',
  'Fulfilled',
  'Expired',
  'Cancelled',
]);

export const ReservationSchema = z.object({
  id: z.string().uuid(),
  book_id: z.string().uuid(),
  member_id: z.string().uuid(),
  assigned_copy_id: z.string().uuid().nullable().default(null),
  requested_at: z.string().min(10),
  expires_at: z.string().nullable().default(null),
  status: ReservationStatusSchema,
});

export type ReservationStatus = z.infer<typeof ReservationStatusSchema>;
export type Reservation = z.infer<typeof ReservationSchema>;
export const ReservationsCollectionSchema = z.array(ReservationSchema);
