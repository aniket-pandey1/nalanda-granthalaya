import { describe, expect, it } from 'vitest';
import {
  calculateFineAmount,
  recordFinePayment,
  runDailyOverdueScan,
  waiveFine,
} from '../frontend/src/domain/fines.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Overdue Scan & Fine Calculation Engine', () => {
  it('computes grace period and caps fine by max_fine_cap or replacement_cost', () => {
    const db = createInitialDemoDatabase('2026-12-12T00:05:00.000Z');
    const settings = db.library_settings; // grace=1, daily=0.50, cap=25.00

    // 1 day overdue (within 1-day grace period) -> $0
    expect(calculateFineAmount('2026-12-11', '2026-12-12', settings)).toEqual({
      daysOverdue: 1,
      billableDays: 0,
      amount: 0,
    });

    // 11 days overdue -> 10 billable days * $0.50 = $5.00
    expect(calculateFineAmount('2026-12-01', '2026-12-12', settings)).toEqual({
      daysOverdue: 11,
      billableDays: 10,
      amount: 5,
    });

    // 100 days overdue -> capped at replacement cost $15 when lower than $25 max_fine_cap
    expect(calculateFineAmount('2026-09-01', '2026-12-12', settings, 15)).toMatchObject({
      amount: 15,
    });
  });

  it('transitions active loans past due date, updates fines idempotently, and expires stale holds', () => {
    const db = createInitialDemoDatabase('2026-12-12T00:05:00.000Z');
    // Advance scan date 20 days forward so active loans become overdue and Maya's ReadyForPickup hold expires
    const futureIso = new Date(Date.now() + 20 * 86_400_000).toISOString();
    const firstScan = runDailyOverdueScan(db, futureIso);

    expect(firstScan.hasChanges).toBe(true);
    expect(firstScan.newlyOverdueLoanIds.length).toBeGreaterThanOrEqual(3);
    expect(firstScan.expiredHoldIds).toContain('33333333-3333-4333-8333-333333333301');
    // Elena's queued hold should be promoted to ReadyForPickup for COPY-1004!
    const promoted = firstScan.db.reservations.find(
      (r) => r.id === '33333333-3333-4333-8333-333333333302'
    );
    expect(promoted?.status).toBe('ReadyForPickup');
    expect(promoted?.assigned_copy_id).toBe('c1111111-1111-4111-8111-111111111004');

    // Re-running on the same scan date should NOT create duplicate fine rows
    const fineCountAfterFirst = firstScan.db.fines.length;
    const secondScan = runDailyOverdueScan(firstScan.db, futureIso);
    expect(secondScan.db.fines.length).toBe(fineCountAfterFirst);
    expect(secondScan.newlyOverdueLoanIds.length).toBe(0);
  });

  it('supports partial payments, full settlement, and mandatory-note fine waivers', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const fineId = '44444444-4444-4444-8444-444444444401'; // $4.50 unpaid

    expect(() =>
      recordFinePayment(db, {
        fineId,
        paymentAmount: 2,
        actorId: DEMO_USER_IDS.librarian,
        notes: '   ',
      })
    ).toThrow(/mandatory/i);

    const partial = recordFinePayment(db, {
      fineId,
      paymentAmount: 2.0,
      actorId: DEMO_USER_IDS.librarian,
      notes: 'Cash partial payment',
      nowIso: '2026-12-12T12:00:00.000Z',
    });
    expect(partial.fine.status).toBe('Unpaid');
    expect(partial.fine.paid_amount).toBe(2.0);

    const settled = recordFinePayment(partial.db, {
      fineId,
      paymentAmount: 2.5,
      actorId: DEMO_USER_IDS.librarian,
      notes: 'Settled remaining balance',
      nowIso: '2026-12-12T12:30:00.000Z',
    });
    expect(settled.fine.status).toBe('Paid');
    expect(settled.fine.paid_amount).toBe(4.5);

    const waived = waiveFine(db, {
      fineId,
      actorId: DEMO_USER_IDS.librarian,
      notes: 'First-time grace waiver',
      nowIso: '2026-12-12T13:00:00.000Z',
    });
    expect(waived.fine.status).toBe('Waived');
    expect(waived.fine.notes).toContain('First-time grace waiver');
  });
});
