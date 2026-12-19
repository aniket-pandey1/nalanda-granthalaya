import Papa from 'papaparse';
import type { Book, ReadingShelf } from '../schemas';

export interface GoodreadsMatchedRow {
  book: Book;
  shelf: ReadingShelf;
  rating: number | null;
  reviewText: string;
  matchedBy: 'isbn13' | 'isbn10' | 'title_author';
}

export interface GoodreadsUnmatchedRow {
  title: string;
  author: string;
  isbn: string;
  shelf: ReadingShelf;
  rating: number | null;
}

export interface GoodreadsImportPreview {
  totalRows: number;
  matched: GoodreadsMatchedRow[];
  unmatched: GoodreadsUnmatchedRow[];
}

export function cleanGoodreadsIsbn(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/^="?/, '')
    .replace(/"$/, '')
    .replace(/[^0-9Xx]/g, '')
    .toUpperCase();
}

export function mapGoodreadsShelf(rawShelf: unknown): ReadingShelf {
  const normalized = String(rawShelf ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'read' || normalized === 'finished') return 'finished';
  if (normalized === 'currently-reading' || normalized === 'reading') return 'reading';
  return 'want_to_read';
}

function normalizeTitleKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function parseGoodreadsExportCsv(
  csvText: string,
  catalogBooks: Book[]
): GoodreadsImportPreview {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const isbn13Map = new Map<string, Book>();
  const isbn10Map = new Map<string, Book>();
  const titleMap = new Map<string, Book>();

  for (const book of catalogBooks) {
    if (book.is_archived) continue;
    if (book.isbn_13) isbn13Map.set(cleanGoodreadsIsbn(book.isbn_13), book);
    if (book.isbn_10) isbn10Map.set(cleanGoodreadsIsbn(book.isbn_10), book);
    titleMap.set(normalizeTitleKey(book.title), book);
  }

  const matched: GoodreadsMatchedRow[] = [];
  const unmatched: GoodreadsUnmatchedRow[] = [];
  const seenBookIds = new Set<string>();

  for (const row of parsed.data) {
    const title = String(row['Title'] ?? row['title'] ?? '').trim();
    if (!title) continue;

    const author = String(row['Author'] ?? row['Author l-f'] ?? row['author'] ?? '').trim();
    const isbn13 = cleanGoodreadsIsbn(row['ISBN13'] ?? row['isbn13']);
    const isbn10 = cleanGoodreadsIsbn(row['ISBN'] ?? row['isbn']);
    const shelf = mapGoodreadsShelf(row['Exclusive Shelf'] ?? row['Bookshelves']);
    const ratingNum = Number(row['My Rating'] ?? row['rating'] ?? 0);
    const rating = Number.isFinite(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? Math.round(ratingNum) : null;
    const reviewText = String(row['My Review'] ?? '').trim().slice(0, 2000);

    let matchedBook: Book | undefined;
    let matchedBy: GoodreadsMatchedRow['matchedBy'] | undefined;

    if (isbn13 && isbn13Map.has(isbn13)) {
      matchedBook = isbn13Map.get(isbn13);
      matchedBy = 'isbn13';
    } else if (isbn10 && isbn10Map.has(isbn10)) {
      matchedBook = isbn10Map.get(isbn10);
      matchedBy = 'isbn10';
    } else {
      const normalized = normalizeTitleKey(title);
      const byTitle = titleMap.get(normalized);
      if (
        byTitle &&
        (!author ||
          byTitle.authors.some((a) =>
            a.toLowerCase().includes(author.split(/\s+/)[0]?.toLowerCase() ?? '')
          ))
      ) {
        matchedBook = byTitle;
        matchedBy = 'title_author';
      }
    }

    if (matchedBook && matchedBy) {
      if (!seenBookIds.has(matchedBook.id)) {
        seenBookIds.add(matchedBook.id);
        matched.push({
          book: matchedBook,
          shelf,
          rating,
          reviewText,
          matchedBy,
        });
      }
    } else {
      unmatched.push({
        title,
        author,
        isbn: isbn13 || isbn10,
        shelf,
        rating,
      });
    }
  }

  return {
    totalRows: matched.length + unmatched.length,
    matched,
    unmatched,
  };
}
