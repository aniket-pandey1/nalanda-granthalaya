import Papa from 'papaparse';
import {
  BookFormatSchema,
  BookSchema,
  type Book,
  type Copy,
} from '../schemas/index.ts';
import { generateUuid } from '../domain/dateUtils.ts';

export interface ParsedImportRow {
  rowNumber: number;
  title: string;
  valid: boolean;
  book?: Book;
  initialCopies?: number;
  shelfLocation?: string;
  errors: string[];
}

export interface BulkBookImportItem {
  book: Book;
  initialCopies?: number;
  shelfLocation?: string;
}

function splitList(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeCandidateRow(raw: Record<string, unknown>, rowNumber: number): ParsedImportRow {
  const now = new Date().toISOString();
  const formatVal = BookFormatSchema.safeParse(raw.format || 'Paperback');
  const rawCopyCount =
    raw.initial_copies !== undefined && raw.initial_copies !== null && String(raw.initial_copies).trim() !== ''
      ? Math.max(0, Math.min(50, Math.floor(Number(raw.initial_copies))))
      : 0;
  const shelfLocation =
    typeof raw.shelf_location === 'string' && raw.shelf_location.trim()
      ? raw.shelf_location.trim()
      : 'Floor 1 · General · A1';

  const candidate = {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateUuid(),
    isbn_13: raw.isbn_13 ? String(raw.isbn_13).replace(/[^0-9]/g, '') : '',
    isbn_10: raw.isbn_10 ? String(raw.isbn_10).replace(/[^0-9X]/gi, '') : '',
    title: String(raw.title ?? '').trim(),
    authors: splitList(raw.authors),
    publisher: String(raw.publisher ?? '').trim(),
    pub_year: Number(raw.pub_year ?? raw.year ?? new Date().getFullYear()),
    edition: String(raw.edition ?? '').trim(),
    genres: splitList(raw.genres),
    tags: splitList(raw.tags),
    language: String(raw.language ?? 'English').trim() || 'English',
    format: formatVal.success ? formatVal.data : 'Paperback',
    synopsis: String(raw.synopsis ?? '').trim(),
    cover_url: String(raw.cover_url ?? '').trim(),
    digital_url: String(raw.digital_url ?? '').trim(),
    call_number: String(raw.call_number ?? '').trim(),
    replacement_cost:
      raw.replacement_cost !== undefined &&
      raw.replacement_cost !== null &&
      String(raw.replacement_cost).trim() !== ''
        ? Number(raw.replacement_cost)
        : null,
    is_archived:
      raw.is_archived === true ||
      String(raw.is_archived).toLowerCase() === 'true',
    created_at:
      typeof raw.created_at === 'string' && raw.created_at.length >= 10
        ? raw.created_at
        : now,
  };

  const parsed = BookSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      rowNumber,
      title: candidate.title || `(Row ${rowNumber})`,
      valid: false,
      errors: parsed.error.issues.map(
        (i) => `${i.path.join('.') || 'row'}: ${i.message}`
      ),
    };
  }

  return {
    rowNumber,
    title: parsed.data.title,
    valid: true,
    book: parsed.data,
    initialCopies: Number.isFinite(rawCopyCount) ? rawCopyCount : 0,
    shelfLocation,
    errors: [],
  };
}

export async function parseBulkCatalogFile(file: File): Promise<ParsedImportRow[]> {
  const text = await file.text();
  if (file.name.toLowerCase().endsWith('.json')) {
    const data = JSON.parse(text) as unknown;
    const rows = Array.isArray(data) ? data : [data];
    return rows.map((row, idx) =>
      normalizeCandidateRow((row ?? {}) as Record<string, unknown>, idx + 1)
    );
  }

  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(`CSV parse error: ${parsed.errors[0]?.message ?? 'Invalid CSV'}`);
  }

  return parsed.data.map((row, idx) => normalizeCandidateRow(row, idx + 1));
}

export function getSampleCatalogCsv(): string {
  return Papa.unparse([
    {
      title: 'Clean Code',
      authors: 'Robert C. Martin',
      pub_year: 2008,
      genres: 'Computer Science; Software Engineering',
      tags: 'clean-code; refactoring',
      call_number: '005.1 MAR',
      isbn_13: '9780132350884',
      format: 'Paperback',
      language: 'English',
      initial_copies: 2,
      shelf_location: 'Floor 2 · Technology Wing · A4',
      digital_url: '',
    },
    {
      title: 'Train to Pakistan',
      authors: 'Khushwant Singh',
      pub_year: 1956,
      genres: 'Fiction; Classics',
      tags: 'history; indian-literature',
      call_number: '823.914 SIN',
      isbn_13: '9780143065883',
      format: 'Paperback',
      language: 'English',
      initial_copies: 1,
      shelf_location: 'Floor 1 · Indian Literature · D3',
      digital_url: '',
    },
  ]);
}

export function exportCatalogToCsv(books: Book[], copies: Copy[]): string {
  const copyCounts = new Map<string, { total: number; available: number }>();
  for (const c of copies) {
    const cur = copyCounts.get(c.book_id) ?? { total: 0, available: 0 };
    cur.total += 1;
    if (c.status === 'Available') cur.available += 1;
    copyCounts.set(c.book_id, cur);
  }

  const rows = books.map((b) => {
    const counts = copyCounts.get(b.id) ?? { total: 0, available: 0 };
    return {
      id: b.id,
      isbn_13: b.isbn_13,
      isbn_10: b.isbn_10,
      title: b.title,
      authors: b.authors.join('; '),
      publisher: b.publisher,
      pub_year: b.pub_year,
      edition: b.edition,
      genres: b.genres.join('; '),
      tags: b.tags.join('; '),
      language: b.language,
      format: b.format,
      call_number: b.call_number,
      replacement_cost: b.replacement_cost ?? '',
      digital_url: b.digital_url ?? '',
      total_copies: counts.total,
      available_copies: counts.available,
      is_archived: b.is_archived,
    };
  });

  return Papa.unparse(rows);
}

export function triggerFileDownload(
  filename: string,
  content: string | Blob | Uint8Array,
  mimeType: string
): void {
  const blob =
    content instanceof Blob
      ? content
      : new Blob([content instanceof Uint8Array ? new Uint8Array(content) : content], {
          type: mimeType,
        });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
