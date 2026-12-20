import type {
  Fine,
  LibraryDatabase,
  LibraryHoliday,
  LibrarySettings,
  Loan,
  PatronNotification,
} from '../schemas/index.ts';
import {
  diffDays,
  generateUuid,
  roundCurrency,
  toISODate,
} from './dateUtils.ts';
import { appendAudit, expireReadyHolds } from './circulation.ts';
import { countOpenLateDays } from './phase8Governance.ts';

export interface FineComputation {
  daysOverdue: number;
  billableDays: number;
  amount: number;
}

export function calculateFineAmount(
  dueDate: string,
  scanDate: string,
  settings: LibrarySettings,
  replacementCost?: number | null,
  holidayCtx?: { branch?: string; holidays?: LibraryHoliday[] }
): FineComputation {
  const daysOverdue =
    holidayCtx?.holidays && holidayCtx.holidays.length > 0
      ? countOpenLateDays(
          dueDate,
          scanDate,
          holidayCtx.branch ?? 'All',
          holidayCtx.holidays
        )
      : Math.max(0, diffDays(scanDate, dueDate));
  const billableDays = Math.max(0, daysOverdue - settings.grace_period_days);
  const raw = roundCurrency(billableDays * settings.daily_fine_rate);
  const cap =
    replacementCost !== null && replacementCost !== undefined
      ? Math.min(settings.max_fine_cap, replacementCost)
      : settings.max_fine_cap;
  const amount = roundCurrency(Math.min(raw, cap));
  return { daysOverdue, billableDays, amount };
}

export interface OverdueScanResult {
  db: LibraryDatabase;
  newlyOverdueLoanIds: string[];
  createdFineIds: string[];
  updatedFineIds: string[];
  expiredHoldIds: string[];
  notifications: PatronNotification[];
  hasChanges: boolean;
}

export function runDailyOverdueScan(
  db: LibraryDatabase,
  nowIso: string = new Date().toISOString()
): OverdueScanResult {
  const scanDate = toISODate(nowIso);
  const holdSweep = expireReadyHolds(db, nowIso);
  let workingDb = holdSweep.db;

  const newlyOverdueLoanIds: string[] = [];
  const createdFineIds: string[] = [];
  const updatedFineIds: string[] = [];
  const generatedNotifications: PatronNotification[] = [];

  const updatedLoans: Loan[] = [];
  let updatedFines = [...workingDb.fines];

  for (const loan of workingDb.loans) {
    if (loan.status !== 'Active' && loan.status !== 'Overdue') {
      updatedLoans.push(loan);
      continue;
    }

    const book = workingDb.books.find((b) => b.id === loan.book_id);
    const copy = workingDb.copies.find((c) => c.id === loan.copy_id);
    const bookTitle = book?.title ?? loan.book_id;
    const dueDate = loan.due_date ? toISODate(loan.due_date) : scanDate;
    const isPastDue = scanDate > dueDate;

    if (isPastDue) {
      let currentLoan = loan;
      if (loan.status === 'Active') {
        currentLoan = { ...loan, status: 'Overdue' };
        newlyOverdueLoanIds.push(loan.id);
      }
      updatedLoans.push(currentLoan);

      const { daysOverdue, amount } = calculateFineAmount(
        dueDate,
        scanDate,
        workingDb.library_settings,
        book?.replacement_cost,
        { branch: copy?.branch ?? 'All', holidays: workingDb.library_holidays ?? [] }
      );

      if (amount > 0 && loan.member_id) {
        const existingFineIdx = updatedFines.findIndex(
          (f) => f.loan_id === loan.id
        );
        if (existingFineIdx >= 0) {
          const existingFine = updatedFines[existingFineIdx]!;
          if (existingFine.status === 'Unpaid' && existingFine.amount !== amount) {
            const nextAmount = Math.max(existingFine.paid_amount, amount);
            updatedFines[existingFineIdx] = {
              ...existingFine,
              amount: nextAmount,
              assessed_at: nowIso,
            };
            updatedFineIds.push(existingFine.id);
          }
        } else {
          const newFine: Fine = {
            id: generateUuid(),
            loan_id: loan.id,
            member_id: loan.member_id,
            amount,
            paid_amount: 0,
            currency: workingDb.library_settings.currency,
            status: 'Unpaid',
            assessed_at: nowIso,
            settled_at: null,
            settled_by: null,
            notes: `Auto-assessed overdue fine (${daysOverdue} day(s) past due ${dueDate})`,
          };
          updatedFines = [...updatedFines, newFine];
          createdFineIds.push(newFine.id);
        }
      }

      if (loan.member_id) {
        generatedNotifications.push({
          id: generateUuid(),
          member_id: loan.member_id,
          type: 'overdue',
          title: 'Overdue Library Item',
          message: `"${bookTitle}" (${copy?.copy_code ?? loan.copy_id}) is overdue by ${daysOverdue} day(s). Accrued fine: ${workingDb.library_settings.currency} ${amount.toFixed(2)}.`,
          is_read: false,
          created_at: nowIso,
        });
      }
    } else {
      updatedLoans.push(loan);
      const daysUntilDue = diffDays(dueDate, scanDate);
      if (
        loan.member_id &&
        daysUntilDue >= 0 &&
        daysUntilDue <= workingDb.library_settings.reminder_days_before_due
      ) {
        generatedNotifications.push({
          id: generateUuid(),
          member_id: loan.member_id,
          type: 'upcoming_due',
          title: 'Upcoming Due Date Reminder',
          message: `"${bookTitle}" (${copy?.copy_code ?? loan.copy_id}) is due in ${daysUntilDue} day(s) on ${dueDate}.`,
          is_read: false,
          created_at: nowIso,
        });
      }
    }
  }

  for (const promoted of holdSweep.promotedHolds) {
    const book = workingDb.books.find((b) => b.id === promoted.book_id);
    generatedNotifications.push({
      id: generateUuid(),
      member_id: promoted.member_id,
      type: 'hold_ready',
      title: 'Hold Ready for Pickup',
      message: `Your reserved title "${book?.title ?? promoted.book_id}" is ready for pickup until ${promoted.expires_at}.`,
      is_read: false,
      created_at: nowIso,
    });
  }

  const hasChanges =
    newlyOverdueLoanIds.length > 0 ||
    createdFineIds.length > 0 ||
    updatedFineIds.length > 0 ||
    holdSweep.expiredHoldIds.length > 0;

  workingDb = {
    ...workingDb,
    loans: updatedLoans,
    fines: updatedFines,
    notifications: [...generatedNotifications, ...workingDb.notifications],
  };

  return {
    db: workingDb,
    newlyOverdueLoanIds,
    createdFineIds,
    updatedFineIds,
    expiredHoldIds: holdSweep.expiredHoldIds,
    notifications: generatedNotifications,
    hasChanges,
  };
}

export function recordFinePayment(
  db: LibraryDatabase,
  input: {
    fineId: string;
    paymentAmount: number;
    actorId: string;
    notes: string;
    nowIso?: string;
  }
): { db: LibraryDatabase; fine: Fine } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const fine = db.fines.find((f) => f.id === input.fineId);
  if (!fine) throw new Error(`Fine ${input.fineId} not found.`);
  if (fine.status !== 'Unpaid') {
    throw new Error(`Fine ${input.fineId} is already ${fine.status}.`);
  }
  if (!input.notes.trim()) {
    throw new Error('A mandatory reason or receipt note is required.');
  }
  if (input.paymentAmount <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const remaining = roundCurrency(fine.amount - fine.paid_amount);
  if (input.paymentAmount > remaining + 0.001) {
    throw new Error(`Payment exceeds remaining balance (${remaining.toFixed(2)}).`);
  }

  const nextPaid = roundCurrency(
    Math.min(fine.amount, fine.paid_amount + input.paymentAmount)
  );
  const fullyPaid = nextPaid >= fine.amount - 0.001;
  const noteEntry = `[${toISODate(nowIso)}] Payment ${fine.currency} ${input.paymentAmount.toFixed(2)}: ${input.notes.trim()}`;

  const updatedFine: Fine = {
    ...fine,
    paid_amount: nextPaid,
    status: fullyPaid ? 'Paid' : 'Unpaid',
    settled_at: fullyPaid ? nowIso : null,
    settled_by: fullyPaid ? input.actorId : null,
    notes: fine.notes ? `${fine.notes}\n${noteEntry}` : noteEntry,
  };

  return {
    db: {
      ...db,
      fines: db.fines.map((f) => (f.id === input.fineId ? updatedFine : f)),
      audit_logs: appendAudit(
        db,
        input.actorId,
        'UPDATE',
        'fines',
        updatedFine.id,
        { old: fine, new: updatedFine },
        nowIso
      ),
    },
    fine: updatedFine,
  };
}

export function waiveFine(
  db: LibraryDatabase,
  input: { fineId: string; actorId: string; notes: string; nowIso?: string }
): { db: LibraryDatabase; fine: Fine } {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const fine = db.fines.find((f) => f.id === input.fineId);
  if (!fine) throw new Error(`Fine ${input.fineId} not found.`);
  if (fine.status !== 'Unpaid') {
    throw new Error(`Fine ${input.fineId} is already ${fine.status}.`);
  }
  if (!input.notes.trim()) {
    throw new Error('A mandatory reason note is required to waive a fine.');
  }

  const noteEntry = `[${toISODate(nowIso)}] Waived: ${input.notes.trim()}`;
  const updatedFine: Fine = {
    ...fine,
    status: 'Waived',
    settled_at: nowIso,
    settled_by: input.actorId,
    notes: fine.notes ? `${fine.notes}\n${noteEntry}` : noteEntry,
  };

  return {
    db: {
      ...db,
      fines: db.fines.map((f) => (f.id === input.fineId ? updatedFine : f)),
      audit_logs: appendAudit(
        db,
        input.actorId,
        'UPDATE',
        'fines',
        updatedFine.id,
        { old: fine, new: updatedFine },
        nowIso
      ),
    },
    fine: updatedFine,
  };
}
