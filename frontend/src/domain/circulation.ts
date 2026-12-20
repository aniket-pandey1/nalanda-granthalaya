import type {
  AuditLogEntry,
  Copy,
  LibraryDatabase,
  Loan,
  PatronNotification,
  Reservation,
} from '../schemas/index.ts';
import {
  addDays,
  addHoursISO,
  generateUuid,
  toISODate,
} from './dateUtils.ts';
import {
  checkBorrowEligibility,
  checkHoldEligibility,
  checkRenewEligibility,
} from './eligibility.ts';
import { adjustDueDateForHolidays } from './phase8Governance.ts';

export class CirculationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CirculationError';
  }
}

export function appendAudit(
  db: LibraryDatabase,
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  payload: Record<string, unknown>,
  nowIso: string
): AuditLogEntry[] {
  const nextId =
    db.audit_logs.length > 0
      ? Math.max(...db.audit_logs.map((a) => a.id)) + 1
      : 1;
  return [
    {
      id: nextId,
      actor_id: actorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      payload,
      created_at: nowIso,
    },
    ...db.audit_logs,
  ];
}

export function isReservationCurrentlyFrozen(
  res: Reservation,
  todayIso: string
): boolean {
  if (!res.is_frozen) return false;
  if (!res.frozen_until) return true;
  return res.frozen_until > todayIso;
}

function getNextQueuedReservation(
  reservations: Reservation[],
  bookId: string,
  todayIso = new Date().toISOString().slice(0, 10)
): Reservation | undefined {
  return reservations
    .filter(
      (r) =>
        r.book_id === bookId &&
        r.status === 'Queued' &&
        !isReservationCurrentlyFrozen(r, todayIso)
    )
    .sort((a, b) => a.requested_at.localeCompare(b.requested_at))[0];
}

export function selectCopyForBorrow(
  db: LibraryDatabase,
  bookId: string,
  memberId: string
): Copy | undefined {
  const readyHold = db.reservations.find(
    (r) =>
      r.book_id === bookId &&
      r.member_id === memberId &&
      r.status === 'ReadyForPickup' &&
      r.assigned_copy_id
  );
  if (readyHold?.assigned_copy_id) {
    const reservedCopy = db.copies.find(
      (c) => c.id === readyHold.assigned_copy_id && c.status === 'Reserved'
    );
    if (reservedCopy) return reservedCopy;
  }
  return db.copies.find((c) => c.book_id === bookId && c.status === 'Available');
}

export interface CheckoutInput {
  bookId?: string;
  copyId?: string;
  memberId: string;
  issuedBy: string;
  nowIso?: string;
}

export function checkoutCopy(
  db: LibraryDatabase,
  input: CheckoutInput
): { db: LibraryDatabase; loan: Loan; fulfilledReservationId: string | null } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  let copy: Copy | undefined;

  if (input.copyId) {
    copy = db.copies.find((c) => c.id === input.copyId);
    if (!copy) throw new CirculationError(`Copy ${input.copyId} not found.`);
  } else if (input.bookId) {
    copy = selectCopyForBorrow(db, input.bookId, input.memberId);
    if (!copy) throw new CirculationError('No available or reserved copy found.');
  } else {
    throw new CirculationError('Either copyId or bookId must be provided.');
  }

  const targetBookId = input.bookId ?? copy.book_id;
  const eligibility = checkBorrowEligibility(
    db,
    input.memberId,
    targetBookId,
    copy.id
  );
  if (!eligibility.eligible) {
    throw new CirculationError(eligibility.reasons.join(' '));
  }

  const checkoutDate = toISODate(nowIso);
  const dueDate = adjustDueDateForHolidays(
    addDays(checkoutDate, db.library_settings.loan_period_days),
    copy.branch ?? 'All',
    db.library_holidays ?? []
  );
  const newLoan: Loan = {
    id: generateUuid(),
    copy_id: copy.id,
    book_id: copy.book_id,
    member_id: input.memberId,
    issued_by: input.issuedBy,
    checkout_date: checkoutDate,
    due_date: dueDate,
    returned_date: null,
    renewal_count: 0,
    status: 'Active',
    request_notes: '',
    created_at: nowIso,
  };

  let fulfilledReservationId: string | null = null;
  const updatedReservations = db.reservations.map((res) => {
    if (
      res.book_id === copy!.book_id &&
      res.member_id === input.memberId &&
      (res.status === 'ReadyForPickup' || res.status === 'Queued')
    ) {
      fulfilledReservationId = res.id;
      return {
        ...res,
        status: 'Fulfilled' as const,
        assigned_copy_id: copy!.id,
      };
    }
    return res;
  });

  const updatedCopies = db.copies.map((c) =>
    c.id === copy!.id ? { ...c, status: 'CheckedOut' as const } : c
  );

  const nextDb: LibraryDatabase = {
    ...db,
    copies: updatedCopies,
    loans: [...db.loans, newLoan],
    reservations: updatedReservations,
    audit_logs: appendAudit(
      db,
      input.issuedBy,
      'INSERT',
      'loans',
      newLoan.id,
      { new: newLoan },
      nowIso
    ),
  };

  return { db: nextDb, loan: newLoan, fulfilledReservationId };
}

export function returnCopy(
  db: LibraryDatabase,
  input: { copyId: string; actorId: string; nowIso?: string }
): { db: LibraryDatabase; loan: Loan; assignedHold: Reservation | null } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const activeLoan = db.loans.find(
    (l) =>
      l.copy_id === input.copyId &&
      (l.status === 'Active' || l.status === 'Overdue')
  );
  if (!activeLoan) {
    throw new CirculationError(`No active or overdue loan found for copy ${input.copyId}.`);
  }

  const returnDate = toISODate(nowIso);
  const returnedLoan: Loan = {
    ...activeLoan,
    status: 'Returned',
    returned_date: returnDate,
  };

  const nextQueued = getNextQueuedReservation(
    db.reservations,
    activeLoan.book_id,
    returnDate
  );
  let assignedHold: Reservation | null = null;
  const newNotifications: PatronNotification[] = [...db.notifications];

  const updatedReservations = db.reservations.map((r) => {
    if (nextQueued && r.id === nextQueued.id) {
      assignedHold = {
        ...r,
        status: 'ReadyForPickup',
        assigned_copy_id: input.copyId,
        expires_at: addHoursISO(nowIso, db.library_settings.hold_expiry_hours),
      };
      const book = db.books.find((b) => b.id === activeLoan.book_id);
      const copy = db.copies.find((c) => c.id === input.copyId);
      newNotifications.unshift({
        id: generateUuid(),
        member_id: r.member_id,
        type: 'hold_ready',
        title: 'Hold Ready for Pickup',
        message: `Copy ${copy?.copy_code ?? input.copyId} of "${book?.title ?? activeLoan.book_id}" is reserved for you until ${assignedHold.expires_at}.`,
        is_read: false,
        created_at: nowIso,
      });
      return assignedHold;
    }
    return r;
  });

  const nextCopyStatus = assignedHold ? ('Reserved' as const) : ('Available' as const);
  const updatedCopies = db.copies.map((c) =>
    c.id === input.copyId ? { ...c, status: nextCopyStatus } : c
  );

  const nextDb: LibraryDatabase = {
    ...db,
    copies: updatedCopies,
    loans: db.loans.map((l) => (l.id === activeLoan.id ? returnedLoan : l)),
    reservations: updatedReservations,
    notifications: newNotifications,
    audit_logs: appendAudit(
      db,
      input.actorId,
      'UPDATE',
      'loans',
      returnedLoan.id,
      { old: activeLoan, new: returnedLoan },
      nowIso
    ),
  };

  return { db: nextDb, loan: returnedLoan, assignedHold };
}

export function renewLoan(
  db: LibraryDatabase,
  input: { loanId: string; actorId: string; nowIso?: string }
): { db: LibraryDatabase; loan: Loan } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const eligibility = checkRenewEligibility(db, input.loanId);
  if (!eligibility.eligible) {
    throw new CirculationError(eligibility.reasons.join(' '));
  }

  const existing = db.loans.find((l) => l.id === input.loanId)!;
  const today = toISODate(nowIso);
  const currentDue = existing.due_date ?? today;
  const baseDate = currentDue > today ? currentDue : today;

  const existingCopy = db.copies.find((c) => c.id === existing.copy_id);
  const updatedLoan: Loan = {
    ...existing,
    due_date: adjustDueDateForHolidays(
      addDays(baseDate, db.library_settings.loan_period_days),
      existingCopy?.branch ?? 'All',
      db.library_holidays ?? []
    ),
    renewal_count: existing.renewal_count + 1,
    status: 'Active',
  };

  return {
    db: {
      ...db,
      loans: db.loans.map((l) => (l.id === input.loanId ? updatedLoan : l)),
      audit_logs: appendAudit(
        db,
        input.actorId,
        'UPDATE',
        'loans',
        updatedLoan.id,
        { old: existing, new: updatedLoan },
        nowIso
      ),
    },
    loan: updatedLoan,
  };
}

export function submitBorrowRequest(
  db: LibraryDatabase,
  input: { bookId: string; memberId: string; notes?: string; nowIso?: string }
): { db: LibraryDatabase; loan: Loan } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const eligibility = checkBorrowEligibility(db, input.memberId, input.bookId);
  if (!eligibility.eligible) {
    throw new CirculationError(eligibility.reasons.join(' '));
  }

  if (
    db.loans.some(
      (l) =>
        l.member_id === input.memberId &&
        l.book_id === input.bookId &&
        l.status === 'Pending'
    )
  ) {
    throw new CirculationError('You already have a pending borrow request for this title.');
  }

  const pendingLoan: Loan = {
    id: generateUuid(),
    copy_id: null,
    book_id: input.bookId,
    member_id: input.memberId,
    issued_by: null,
    checkout_date: null,
    due_date: null,
    returned_date: null,
    renewal_count: 0,
    status: 'Pending',
    request_notes: input.notes ?? '',
    created_at: nowIso,
  };

  return {
    db: {
      ...db,
      loans: [...db.loans, pendingLoan],
      audit_logs: appendAudit(
        db,
        input.memberId,
        'INSERT',
        'loans',
        pendingLoan.id,
        { new: pendingLoan },
        nowIso
      ),
    },
    loan: pendingLoan,
  };
}

export function approveBorrowRequest(
  db: LibraryDatabase,
  input: { loanId: string; copyId?: string; actorId: string; nowIso?: string }
): { db: LibraryDatabase; loan: Loan } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const pending = db.loans.find(
    (l) => l.id === input.loanId && l.status === 'Pending'
  );
  if (!pending) {
    throw new CirculationError(`Pending borrow request ${input.loanId} not found.`);
  }

  const copy = input.copyId
    ? db.copies.find(
        (c) =>
          c.id === input.copyId &&
          c.book_id === pending.book_id &&
          c.status === 'Available'
      )
    : db.copies.find(
        (c) => c.book_id === pending.book_id && c.status === 'Available'
      );

  if (!copy) {
    throw new CirculationError('No available copy remains to fulfill this request.');
  }

  if (!pending.member_id) {
    throw new CirculationError('Pending request has no associated patron.');
  }

  const eligibility = checkBorrowEligibility(
    db,
    pending.member_id,
    pending.book_id,
    copy.id,
    pending.id
  );
  if (!eligibility.eligible) {
    throw new CirculationError(eligibility.reasons.join(' '));
  }

  const checkoutDate = toISODate(nowIso);
  const dueDate = adjustDueDateForHolidays(
    addDays(checkoutDate, db.library_settings.loan_period_days),
    copy.branch ?? 'All',
    db.library_holidays ?? []
  );
  const approvedLoan: Loan = {
    ...pending,
    copy_id: copy.id,
    issued_by: input.actorId,
    checkout_date: checkoutDate,
    due_date: dueDate,
    status: 'Active',
  };

  const book = db.books.find((b) => b.id === pending.book_id);
  const notification: PatronNotification = {
    id: generateUuid(),
    member_id: pending.member_id,
    type: 'request_update',
    title: 'Borrow Request Approved',
    message: `Your borrow request for "${book?.title ?? pending.book_id}" (${copy.copy_code}) was approved. Due date: ${dueDate}.`,
    is_read: false,
    created_at: nowIso,
  };

  return {
    db: {
      ...db,
      copies: db.copies.map((c) =>
        c.id === copy.id ? { ...c, status: 'CheckedOut' as const } : c
      ),
      loans: db.loans.map((l) => (l.id === pending.id ? approvedLoan : l)),
      notifications: [notification, ...db.notifications],
      audit_logs: appendAudit(
        db,
        input.actorId,
        'UPDATE',
        'loans',
        approvedLoan.id,
        { old: pending, new: approvedLoan },
        nowIso
      ),
    },
    loan: approvedLoan,
  };
}

export function rejectBorrowRequest(
  db: LibraryDatabase,
  input: { loanId: string; reason: string; actorId: string; nowIso?: string }
): { db: LibraryDatabase; loan: Loan } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const pending = db.loans.find(
    (l) => l.id === input.loanId && l.status === 'Pending'
  );
  if (!pending) {
    throw new CirculationError(`Pending borrow request ${input.loanId} not found.`);
  }

  const rejectedLoan: Loan = {
    ...pending,
    status: 'Rejected',
    request_notes: input.reason.trim() || pending.request_notes,
  };

  const book = db.books.find((b) => b.id === pending.book_id);
  const notifications = pending.member_id
    ? [
        {
          id: generateUuid(),
          member_id: pending.member_id,
          type: 'request_update' as const,
          title: 'Borrow Request Declined',
          message: `Your borrow request for "${book?.title ?? pending.book_id}" was declined. ${input.reason}`.trim(),
          is_read: false,
          created_at: nowIso,
        },
        ...db.notifications,
      ]
    : db.notifications;

  return {
    db: {
      ...db,
      loans: db.loans.map((l) => (l.id === pending.id ? rejectedLoan : l)),
      notifications,
      audit_logs: appendAudit(
        db,
        input.actorId,
        'UPDATE',
        'loans',
        rejectedLoan.id,
        { old: pending, new: rejectedLoan },
        nowIso
      ),
    },
    loan: rejectedLoan,
  };
}

export function placeHold(
  db: LibraryDatabase,
  input: { bookId: string; memberId: string; nowIso?: string }
): { db: LibraryDatabase; reservation: Reservation; queuePosition: number } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const eligibility = checkHoldEligibility(db, input.memberId, input.bookId);
  if (!eligibility.eligible) {
    throw new CirculationError(eligibility.reasons.join(' '));
  }

  const existingQueuedCount = db.reservations.filter(
    (r) => r.book_id === input.bookId && r.status === 'Queued'
  ).length;

  const reservation: Reservation = {
    id: generateUuid(),
    book_id: input.bookId,
    member_id: input.memberId,
    assigned_copy_id: null,
    requested_at: nowIso,
    expires_at: null,
    status: 'Queued',
  };

  return {
    db: {
      ...db,
      reservations: [...db.reservations, reservation],
      audit_logs: appendAudit(
        db,
        input.memberId,
        'INSERT',
        'reservations',
        reservation.id,
        { new: reservation },
        nowIso
      ),
    },
    reservation,
    queuePosition: existingQueuedCount + 1,
  };
}

export function cancelHold(
  db: LibraryDatabase,
  input: { reservationId: string; actorId: string; nowIso?: string }
): { db: LibraryDatabase; reservation: Reservation; promotedReservation: Reservation | null } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const target = db.reservations.find((r) => r.id === input.reservationId);
  if (!target) {
    throw new CirculationError(`Reservation ${input.reservationId} not found.`);
  }
  if (target.status !== 'Queued' && target.status !== 'ReadyForPickup') {
    throw new CirculationError(`Reservation is already ${target.status}.`);
  }

  const cancelled: Reservation = {
    ...target,
    status: 'Cancelled',
    expires_at: null,
  };

  let reservations = db.reservations.map((r) =>
    r.id === target.id ? cancelled : r
  );
  let copies = db.copies;
  let promotedReservation: Reservation | null = null;

  if (target.status === 'ReadyForPickup' && target.assigned_copy_id) {
    const nextQueued = getNextQueuedReservation(reservations, target.book_id);
    if (nextQueued) {
      promotedReservation = {
        ...nextQueued,
        status: 'ReadyForPickup',
        assigned_copy_id: target.assigned_copy_id,
        expires_at: addHoursISO(nowIso, db.library_settings.hold_expiry_hours),
      };
      reservations = reservations.map((r) =>
        r.id === promotedReservation!.id ? promotedReservation! : r
      );
    } else {
      copies = copies.map((c) =>
        c.id === target.assigned_copy_id ? { ...c, status: 'Available' } : c
      );
    }
  }

  return {
    db: {
      ...db,
      copies,
      reservations,
      audit_logs: appendAudit(
        db,
        input.actorId,
        'UPDATE',
        'reservations',
        cancelled.id,
        { old: target, new: cancelled },
        nowIso
      ),
    },
    reservation: cancelled,
    promotedReservation,
  };
}

export function expireReadyHolds(
  db: LibraryDatabase,
  nowIso: string = new Date().toISOString()
): { db: LibraryDatabase; expiredHoldIds: string[]; promotedHolds: Reservation[] } {
  let reservations = [...db.reservations];
  let copies = [...db.copies];
  const expiredHoldIds: string[] = [];
  const promotedHolds: Reservation[] = [];

  for (let i = 0; i < reservations.length; i++) {
    const res = reservations[i]!;
    if (
      res.status === 'ReadyForPickup' &&
      res.expires_at &&
      res.expires_at <= nowIso
    ) {
      expiredHoldIds.push(res.id);
      const freedCopyId = res.assigned_copy_id;
      reservations[i] = { ...res, status: 'Expired' };

      if (freedCopyId) {
        const nextQueued = getNextQueuedReservation(reservations, res.book_id);
        if (nextQueued) {
          const promoted: Reservation = {
            ...nextQueued,
            status: 'ReadyForPickup',
            assigned_copy_id: freedCopyId,
            expires_at: addHoursISO(nowIso, db.library_settings.hold_expiry_hours),
          };
          reservations = reservations.map((r) =>
            r.id === promoted.id ? promoted : r
          );
          promotedHolds.push(promoted);
        } else {
          copies = copies.map((c) =>
            c.id === freedCopyId && c.status === 'Reserved'
              ? { ...c, status: 'Available' }
              : c
          );
        }
      }
    }
  }

  return {
    db: { ...db, copies, reservations },
    expiredHoldIds,
    promotedHolds,
  };
}
