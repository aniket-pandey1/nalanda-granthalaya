import type { Fine, LibraryDatabase, Loan } from '../schemas/index.ts';
import { roundCurrency } from './dateUtils.ts';

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}

export function getMemberUnpaidFineTotal(memberId: string, fines: Fine[]): number {
  const total = fines
    .filter((fine) => fine.member_id === memberId && fine.status === 'Unpaid')
    .reduce((sum, fine) => sum + Math.max(0, fine.amount - (fine.paid_amount ?? 0)), 0);
  return roundCurrency(total);
}

export function getMemberActiveLoans(memberId: string, loans: Loan[]): Loan[] {
  return loans.filter(
    (loan) =>
      loan.member_id === memberId &&
      (loan.status === 'Active' || loan.status === 'Overdue')
  );
}

export function checkBorrowEligibility(
  db: LibraryDatabase,
  memberId: string,
  bookId: string,
  copyId?: string,
  excludeLoanId?: string
): EligibilityResult {
  const reasons: string[] = [];
  const member = db.members.find((m) => m.id === memberId);

  if (!member) {
    reasons.push(`Member ${memberId} does not exist.`);
    return { eligible: false, reasons };
  }

  if (member.status !== 'Active') {
    reasons.push(`Member account ${member.member_code} is ${member.status}.`);
  }

  const book = db.books.find((b) => b.id === bookId);
  if (!book) {
    reasons.push(`Book ${bookId} does not exist.`);
  } else if (book.is_archived) {
    reasons.push(`Book "${book.title}" is archived and cannot be checked out.`);
  }

  const countedLoans = db.loans.filter(
    (l) =>
      l.member_id === memberId &&
      l.id !== excludeLoanId &&
      (l.status === 'Active' || l.status === 'Overdue' || l.status === 'Pending')
  );
  const maxAllowed = member.max_loans_override ?? db.library_settings.max_active_loans;
  if (countedLoans.length >= maxAllowed) {
    reasons.push(
      `Borrowing limit reached (${countedLoans.length}/${maxAllowed} active or pending loans).`
    );
  }

  const overdueLoans = countedLoans.filter((loan) => loan.status === 'Overdue');
  if (overdueLoans.length > 0) {
    reasons.push(
      `Member has ${overdueLoans.length} overdue loan(s) that must be returned first.`
    );
  }

  const unpaidFines = getMemberUnpaidFineTotal(memberId, db.fines);
  if (unpaidFines > db.library_settings.max_unpaid_fine_threshold) {
    reasons.push(
      `Unpaid fine balance (${db.library_settings.currency} ${unpaidFines.toFixed(2)}) exceeds threshold (${db.library_settings.currency} ${db.library_settings.max_unpaid_fine_threshold.toFixed(2)}).`
    );
  }

  if (
    countedLoans.some(
      (loan) => loan.book_id === bookId && (loan.status === 'Active' || loan.status === 'Overdue')
    )
  ) {
    reasons.push('Member already has an active loan for this title.');
  }

  if (copyId) {
    const copy = db.copies.find((c) => c.id === copyId);
    if (!copy) {
      reasons.push(`Copy ${copyId} does not exist.`);
    } else if (copy.book_id !== bookId) {
      reasons.push(`Copy ${copy.copy_code} does not belong to this book.`);
    } else if (copy.status === 'Reserved') {
      const matchingHold = db.reservations.find(
        (r) =>
          r.book_id === bookId &&
          r.member_id === memberId &&
          r.status === 'ReadyForPickup' &&
          r.assigned_copy_id === copyId
      );
      if (!matchingHold) {
        reasons.push(`Copy ${copy.copy_code} is reserved for another patron.`);
      }
    } else if (copy.status !== 'Available') {
      reasons.push(`Copy ${copy.copy_code} is currently ${copy.status}.`);
    }
  } else if (book) {
    const hasAvailableOrAssignedCopy = db.copies.some(
      (c) =>
        c.book_id === bookId &&
        (c.status === 'Available' ||
          (c.status === 'Reserved' &&
            db.reservations.some(
              (r) =>
                r.book_id === bookId &&
                r.member_id === memberId &&
                r.status === 'ReadyForPickup' &&
                r.assigned_copy_id === c.id
            )))
    );
    if (!hasAvailableOrAssignedCopy) {
      reasons.push('No available copies right now. Join the waitlist instead.');
    }
  }

  return { eligible: reasons.length === 0, reasons };
}

export function checkRenewEligibility(
  db: LibraryDatabase,
  loanId: string
): EligibilityResult {
  const reasons: string[] = [];
  const loan = db.loans.find((l) => l.id === loanId);

  if (!loan) {
    reasons.push(`Loan ${loanId} does not exist.`);
    return { eligible: false, reasons };
  }

  if (loan.status !== 'Active' && loan.status !== 'Overdue') {
    reasons.push(`Only active loans can be renewed (status: ${loan.status}).`);
  }

  const member = loan.member_id ? db.members.find((m) => m.id === loan.member_id) : undefined;
  if (!loan.member_id) {
    reasons.push('Loan record has been privacy-anonymized and cannot be renewed.');
  } else if (!member) {
    reasons.push(`Member ${loan.member_id} does not exist.`);
  } else if (member.status !== 'Active') {
    reasons.push(`Member account ${member.member_code} is ${member.status}.`);
  }

  if (loan.renewal_count >= db.library_settings.max_renewals) {
    reasons.push(
      `Maximum renewals reached (${loan.renewal_count}/${db.library_settings.max_renewals}).`
    );
  }

  const unpaidFines = loan.member_id ? getMemberUnpaidFineTotal(loan.member_id, db.fines) : 0;
  if (unpaidFines > db.library_settings.max_unpaid_fine_threshold) {
    reasons.push(
      `Unpaid fine balance (${db.library_settings.currency} ${unpaidFines.toFixed(2)}) exceeds renewal threshold.`
    );
  }

  const pendingHoldByOtherPatron = db.reservations.some(
    (r) =>
      r.book_id === loan.book_id &&
      r.member_id !== loan.member_id &&
      (r.status === 'Queued' || r.status === 'ReadyForPickup')
  );
  if (pendingHoldByOtherPatron) {
    reasons.push('Renewal blocked: another patron holds a pending reservation on this title.');
  }

  return { eligible: reasons.length === 0, reasons };
}

export function checkHoldEligibility(
  db: LibraryDatabase,
  memberId: string,
  bookId: string
): EligibilityResult {
  const reasons: string[] = [];
  const member = db.members.find((m) => m.id === memberId);

  if (!member) {
    reasons.push(`Member ${memberId} does not exist.`);
    return { eligible: false, reasons };
  }

  if (member.status !== 'Active') {
    reasons.push(`Member account ${member.member_code} is ${member.status}.`);
  }

  const book = db.books.find((b) => b.id === bookId);
  if (!book) {
    reasons.push(`Book ${bookId} does not exist.`);
  } else if (book.is_archived) {
    reasons.push('Archived titles cannot be placed on hold.');
  }

  const bookCopies = db.copies.filter((c) => c.book_id === bookId);
  const hasAvailableCopy = bookCopies.some((c) => c.status === 'Available');
  const hasCirculatingCopy = bookCopies.some(
    (c) => c.status === 'CheckedOut' || c.status === 'Reserved'
  );

  if (hasAvailableCopy) {
    reasons.push('At least one copy is currently available; request or borrow directly instead.');
  } else if (!hasCirculatingCopy) {
    reasons.push('No circulating copies exist for this title.');
  }

  const activeLoans = getMemberActiveLoans(memberId, db.loans);
  if (activeLoans.some((l) => l.book_id === bookId)) {
    reasons.push('Member already has an active loan for this title.');
  }

  const existingHold = db.reservations.find(
    (r) =>
      r.book_id === bookId &&
      r.member_id === memberId &&
      (r.status === 'Queued' || r.status === 'ReadyForPickup')
  );
  if (existingHold) {
    reasons.push('Member already has an active reservation for this title.');
  }

  const unpaidFines = getMemberUnpaidFineTotal(memberId, db.fines);
  if (unpaidFines > db.library_settings.max_unpaid_fine_threshold) {
    reasons.push(
      `Unpaid fine balance (${db.library_settings.currency} ${unpaidFines.toFixed(2)}) exceeds threshold.`
    );
  }

  return { eligible: reasons.length === 0, reasons };
}
