import {
  BooksCollectionSchema,
  CopiesCollectionSchema,
  FinesCollectionSchema,
  LibrarySettingsSchema,
  LoansCollectionSchema,
  MembersCollectionSchema,
  ReservationsCollectionSchema,
  type LibraryDatabase,
} from '../schemas/index.ts';

export interface IntegrityIssue {
  level: 'error' | 'warning';
  table: string;
  message: string;
}

export interface IntegrityReport {
  valid: boolean;
  issues: IntegrityIssue[];
}

export function validateDatabaseIntegrity(rawDb: unknown): IntegrityReport {
  const issues: IntegrityIssue[] = [];
  if (!rawDb || typeof rawDb !== 'object') {
    return {
      valid: false,
      issues: [{ level: 'error', table: 'database', message: 'Database payload is not an object.' }],
    };
  }

  const c = rawDb as Record<string, unknown>;
  const checks = [
    ['books', BooksCollectionSchema.safeParse(c.books)],
    ['copies', CopiesCollectionSchema.safeParse(c.copies)],
    ['members', MembersCollectionSchema.safeParse(c.members)],
    ['loans', LoansCollectionSchema.safeParse(c.loans)],
    ['reservations', ReservationsCollectionSchema.safeParse(c.reservations)],
    ['fines', FinesCollectionSchema.safeParse(c.fines)],
    ['library_settings', LibrarySettingsSchema.safeParse(c.library_settings)],
  ] as const;

  let schemaFailed = false;
  for (const [table, parsed] of checks) {
    if (!parsed.success) {
      schemaFailed = true;
      parsed.error.issues.forEach((iss) =>
        issues.push({
          level: 'error',
          table,
          message: `${iss.path.join('.')}: ${iss.message}`,
        })
      );
    }
  }

  if (schemaFailed) {
    return { valid: false, issues };
  }

  const db = rawDb as LibraryDatabase;

  const bookMap = new Map<string, (typeof db.books)[number]>();
  for (const b of db.books) {
    if (bookMap.has(b.id)) {
      issues.push({ level: 'error', table: 'books', message: `Duplicate book id: ${b.id}` });
    }
    bookMap.set(b.id, b);
  }

  const copyMap = new Map<string, (typeof db.copies)[number]>();
  const barcodes = new Set<string>();
  const copyCodes = new Set<string>();
  for (const copy of db.copies) {
    if (copyMap.has(copy.id)) {
      issues.push({ level: 'error', table: 'copies', message: `Duplicate copy id: ${copy.id}` });
    }
    copyMap.set(copy.id, copy);

    if (copyCodes.has(copy.copy_code)) {
      issues.push({ level: 'error', table: 'copies', message: `Duplicate copy_code: ${copy.copy_code}` });
    }
    copyCodes.add(copy.copy_code);

    if (barcodes.has(copy.barcode)) {
      issues.push({ level: 'error', table: 'copies', message: `Duplicate barcode: ${copy.barcode}` });
    }
    barcodes.add(copy.barcode);

    if (!bookMap.has(copy.book_id)) {
      issues.push({ level: 'error', table: 'copies', message: `Copy ${copy.copy_code} references missing book_id ${copy.book_id}` });
    }
  }

  const memberMap = new Map<string, (typeof db.members)[number]>();
  for (const m of db.members) {
    if (memberMap.has(m.id)) {
      issues.push({ level: 'error', table: 'members', message: `Duplicate member id: ${m.id}` });
    }
    memberMap.set(m.id, m);
  }

  const loanMap = new Map<string, (typeof db.loans)[number]>();
  const activeCopyLoans = new Map<string, string>();

  for (const l of db.loans) {
    if (loanMap.has(l.id)) {
      issues.push({ level: 'error', table: 'loans', message: `Duplicate loan id: ${l.id}` });
    }
    loanMap.set(l.id, l);

    if (!bookMap.has(l.book_id)) {
      issues.push({ level: 'error', table: 'loans', message: `Loan ${l.id} references missing book_id ${l.book_id}` });
    }
    if (!l.is_anonymized && l.member_id && !memberMap.has(l.member_id)) {
      issues.push({ level: 'error', table: 'loans', message: `Loan ${l.id} references missing member_id ${l.member_id}` });
    }

    if (l.status === 'Active' || l.status === 'Overdue') {
      if (!l.copy_id) {
        issues.push({ level: 'error', table: 'loans', message: `Active/Overdue loan ${l.id} missing copy_id` });
      } else {
        const copy = copyMap.get(l.copy_id);
        if (!copy) {
          issues.push({ level: 'error', table: 'loans', message: `Loan ${l.id} references missing copy_id ${l.copy_id}` });
        } else {
          if (copy.book_id !== l.book_id) {
            issues.push({ level: 'error', table: 'loans', message: `Loan ${l.id} book mismatch with copy ${copy.copy_code}` });
          }
          if (copy.status !== 'CheckedOut') {
            issues.push({ level: 'error', table: 'copies', message: `Copy ${copy.copy_code} has active loan but status is ${copy.status}` });
          }
        }
        if (activeCopyLoans.has(l.copy_id)) {
          issues.push({ level: 'error', table: 'loans', message: `Copy ${l.copy_id} has duplicate active/overdue loans` });
        }
        activeCopyLoans.set(l.copy_id, l.id);
      }
    }
  }

  const readyCopies = new Set<string>();
  for (const r of db.reservations) {
    if (!bookMap.has(r.book_id)) {
      issues.push({ level: 'error', table: 'reservations', message: `Reservation ${r.id} references missing book_id` });
    }
    if (!memberMap.has(r.member_id)) {
      issues.push({ level: 'error', table: 'reservations', message: `Reservation ${r.id} references missing member_id` });
    }
    if (r.assigned_copy_id) {
      const copy = copyMap.get(r.assigned_copy_id);
      if (!copy) {
        issues.push({ level: 'error', table: 'reservations', message: `Reservation ${r.id} references missing assigned_copy_id` });
      }
      if (r.status === 'ReadyForPickup') {
        if (readyCopies.has(r.assigned_copy_id)) {
          issues.push({ level: 'error', table: 'reservations', message: `Multiple ReadyForPickup holds on copy ${r.assigned_copy_id}` });
        }
        readyCopies.add(r.assigned_copy_id);
      }
    }
  }

  for (const f of db.fines) {
    if (!loanMap.has(f.loan_id)) {
      issues.push({ level: 'error', table: 'fines', message: `Fine ${f.id} references missing loan_id` });
    }
    if (!memberMap.has(f.member_id)) {
      issues.push({ level: 'error', table: 'fines', message: `Fine ${f.id} references missing member_id` });
    }
  }

  return {
    valid: !issues.some((i) => i.level === 'error'),
    issues,
  };
}
