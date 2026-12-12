import { describe, expect, it } from 'vitest';
import {
  approveBorrowRequest,
  cancelHold,
  checkoutCopy,
  placeHold,
  rejectBorrowRequest,
  renewLoan,
  returnCopy,
  submitBorrowRequest,
  CirculationError,
} from '../frontend/src/domain/circulation.ts';
import {
  checkBorrowEligibility,
  checkHoldEligibility,
  checkRenewEligibility,
} from '../frontend/src/domain/eligibility.ts';
import { DEMO_USER_IDS, createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Circulation & Eligibility Engine', () => {
  it('checks out an available copy and updates copy status, due date, and audit logs', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const copyId = 'c1111111-1111-4111-8111-111111111001'; // Effective Java COPY-1001
    const res = checkoutCopy(db, {
      copyId,
      memberId: DEMO_USER_IDS.soren,
      issuedBy: DEMO_USER_IDS.librarian,
      nowIso: '2026-12-12T10:00:00.000Z',
    });

    expect(res.loan.status).toBe('Active');
    expect(res.loan.checkout_date).toBe('2026-12-12');
    expect(res.loan.due_date).toBe('2026-12-26');
    expect(res.db.copies.find((c) => c.id === copyId)?.status).toBe('CheckedOut');
    expect(res.db.audit_logs[0]?.entity_type).toBe('loans');
    expect(res.db.audit_logs[0]?.action).toBe('INSERT');
  });

  it('prevents double-checkout of the same physical copy', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const copyId = 'c1111111-1111-4111-8111-111111111001';
    const first = checkoutCopy(db, {
      copyId,
      memberId: DEMO_USER_IDS.soren,
      issuedBy: DEMO_USER_IDS.librarian,
      nowIso: '2026-12-12T10:00:00.000Z',
    });

    expect(() =>
      checkoutCopy(first.db, {
        copyId,
        memberId: DEMO_USER_IDS.maya,
        issuedBy: DEMO_USER_IDS.librarian,
      })
    ).toThrow(CirculationError);
  });

  it('blocks suspended members and members with overdue loans or excessive fines', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const bookId = '11111111-1111-4111-8111-111111111104';

    const suspendedCheck = checkBorrowEligibility(db, DEMO_USER_IDS.marcus, bookId);
    expect(suspendedCheck.eligible).toBe(false);
    expect(suspendedCheck.reasons.some((r) => r.includes('Suspended'))).toBe(true);

    // Elena has an overdue loan in seed data
    const overdueCheck = checkBorrowEligibility(db, DEMO_USER_IDS.elena, bookId);
    expect(overdueCheck.eligible).toBe(false);
    expect(overdueCheck.reasons.some((r) => r.includes('overdue'))).toBe(true);

    // Raise unpaid fine above threshold for Soren
    const dbWithFine = {
      ...db,
      fines: [
        ...db.fines,
        {
          id: '44444444-4444-4444-8444-444444444499',
          loan_id: '22222222-2222-4222-8222-222222222202',
          member_id: DEMO_USER_IDS.soren,
          amount: 15,
          paid_amount: 0,
          currency: 'USD',
          status: 'Unpaid' as const,
          assessed_at: '2026-12-12T00:00:00.000Z',
          settled_at: null,
          settled_by: null,
          notes: 'Test fine',
        },
      ],
    };
    const fineCheck = checkBorrowEligibility(dbWithFine, DEMO_USER_IDS.soren, bookId);
    expect(fineCheck.eligible).toBe(false);
    expect(fineCheck.reasons.some((r) => r.includes('Unpaid fine balance'))).toBe(true);
  });

  it('enforces max active loans limit per patron', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const cappedDb = {
      ...db,
      library_settings: { ...db.library_settings, max_active_loans: 1 },
    };
    // Soren already has 1 active loan (COPY-1003)
    const check = checkBorrowEligibility(
      cappedDb,
      DEMO_USER_IDS.soren,
      '11111111-1111-4111-8111-111111111104'
    );
    expect(check.eligible).toBe(false);
    expect(check.reasons[0]).toContain('Borrowing limit reached');
  });

  it('supports patron borrow request submission, approval, and rejection', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const bookId = '11111111-1111-4111-8111-111111111104'; // Design of Everyday Things

    const reqRes = submitBorrowRequest(db, {
      bookId,
      memberId: DEMO_USER_IDS.soren,
      notes: 'Picking up at 4pm',
      nowIso: '2026-12-12T11:00:00.000Z',
    });
    expect(reqRes.loan.status).toBe('Pending');
    expect(reqRes.loan.copy_id).toBeNull();

    const approved = approveBorrowRequest(reqRes.db, {
      loanId: reqRes.loan.id,
      actorId: DEMO_USER_IDS.librarian,
      nowIso: '2026-12-12T12:00:00.000Z',
    });
    expect(approved.loan.status).toBe('Active');
    expect(approved.loan.copy_id).toBe('c1111111-1111-4111-8111-111111111007');
    expect(
      approved.db.notifications.some(
        (n) => n.member_id === DEMO_USER_IDS.soren && n.type === 'request_update'
      )
    ).toBe(true);

    // Reject path
    const req2 = submitBorrowRequest(db, {
      bookId,
      memberId: DEMO_USER_IDS.maya,
      nowIso: '2026-12-12T11:00:00.000Z',
    });
    const rejected = rejectBorrowRequest(req2.db, {
      loanId: req2.loan.id,
      reason: 'Copy reserved for course reserve',
      actorId: DEMO_USER_IDS.librarian,
    });
    expect(rejected.loan.status).toBe('Rejected');
  });

  it('blocks renewal when another patron has a queued hold and enforces max renewals', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    // Loan 22222222-...-2202 is Soren's loan on DDIA (which has Maya/Elena in reservations!)
    const blocked = checkRenewEligibility(db, '22222222-2222-4222-8222-222222222202');
    expect(blocked.eligible).toBe(false);
    expect(blocked.reasons.some((r) => r.includes('pending reservation'))).toBe(true);

    // Loan 22222222-...-2201 is Maya's loan on Effective Java (no holds)
    const ok = renewLoan(db, {
      loanId: '22222222-2222-4222-8222-222222222201',
      actorId: DEMO_USER_IDS.maya,
      nowIso: '2026-12-12T10:00:00.000Z',
    });
    expect(ok.loan.renewal_count).toBe(1);

    const second = renewLoan(ok.db, {
      loanId: ok.loan.id,
      actorId: DEMO_USER_IDS.maya,
      nowIso: '2026-12-12T10:00:00.000Z',
    });
    expect(second.loan.renewal_count).toBe(2);

    expect(() =>
      renewLoan(second.db, {
        loanId: ok.loan.id,
        actorId: DEMO_USER_IDS.maya,
      })
    ).toThrow(CirculationError);
  });

  it('assigns returned copy to next FIFO queued patron and promotes next on cancel', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    // Soren returns COPY-1003 (DDIA). Elena has Queued hold 33333333-...-3302.
    const ret = returnCopy(db, {
      copyId: 'c1111111-1111-4111-8111-111111111003',
      actorId: DEMO_USER_IDS.librarian,
      nowIso: '2026-12-12T14:00:00.000Z',
    });

    expect(ret.loan.status).toBe('Returned');
    expect(ret.assignedHold?.member_id).toBe(DEMO_USER_IDS.elena);
    expect(ret.assignedHold?.status).toBe('ReadyForPickup');
    expect(
      ret.db.copies.find((c) => c.id === 'c1111111-1111-4111-8111-111111111003')?.status
    ).toBe('Reserved');

    // Also test cancelling Maya's ReadyForPickup hold on COPY-1004 when no more queued holds remain
    const cancelled = cancelHold(ret.db, {
      reservationId: '33333333-3333-4333-8333-333333333301',
      actorId: DEMO_USER_IDS.maya,
    });
    expect(cancelled.reservation.status).toBe('Cancelled');
    expect(
      cancelled.db.copies.find((c) => c.id === 'c1111111-1111-4111-8111-111111111004')?.status
    ).toBe('Available');
  });

  it('allows placing waitlist holds only when no copies are available', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    // Effective Java still has COPY-1001 Available -> hold blocked
    const checkAvail = checkHoldEligibility(
      db,
      DEMO_USER_IDS.soren,
      '11111111-1111-4111-8111-111111111101'
    );
    expect(checkAvail.eligible).toBe(false);

    // Check out COPY-1001 so all copies of Effective Java are out, then Elena/Soren? Wait Soren already returned? No Soren doesn't hold Effective Java!
    const afterCheckout = checkoutCopy(db, {
      copyId: 'c1111111-1111-4111-8111-111111111001',
      memberId: DEMO_USER_IDS.soren,
      issuedBy: DEMO_USER_IDS.librarian,
    });
    const holdRes = placeHold(afterCheckout.db, {
      bookId: '11111111-1111-4111-8111-111111111101',
      memberId: DEMO_USER_IDS.admin,
      nowIso: '2026-12-12T15:00:00.000Z',
    });
    expect(holdRes.queuePosition).toBe(1);
    expect(holdRes.reservation.status).toBe('Queued');
  });
});
