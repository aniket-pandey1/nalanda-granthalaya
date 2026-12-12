export interface IsbnLookupResult {
  isbn_13: string;
  isbn_10: string;
  title: string;
  authors: string[];
  publisher: string;
  pub_year: number;
  synopsis: string;
  cover_url: string;
  genres: string[];
  source: 'Open Library' | 'Google Books' | 'Merged';
}

export function normalizeIsbn(raw: string): string {
  return raw.replace(/[^0-9X]/gi, '').toUpperCase();
}

const GENRE_DEWEY_PREFIX: Array<[RegExp, string]> = [
  [/computer|software|program|algorithm|data|ai|machine/i, '005'],
  [/philosoph|ethics|logic|psycholog/i, '100'],
  [/relig|spirit|myth/i, '200'],
  [/econom|politic|law|sociolog|finance|business/i, '330'],
  [/language|grammar|hindi|sanskrit|english|linguist/i, '400'],
  [/math|physics|chemistry|biology|science/i, '500'],
  [/engineer|aerospace|medicine|tech/i, '620'],
  [/art|music|design|photo|cinema/i, '700'],
  [/fiction|novel|poetry|drama|classic|literat/i, '823'],
  [/history|biograph|travel|geography|civiliz/i, '900'],
];

/** Suggests a compact Dewey-style shelf call number from genres and primary author. */
export function suggestCallNumber(genres: string[], authors: string[]): string {
  const joinedGenres = genres.join(' ');
  const prefix =
    GENRE_DEWEY_PREFIX.find(([pattern]) => pattern.test(joinedGenres))?.[1] ?? '000';
  const lastToken =
    authors[0]?.trim().split(/\s+/).pop()?.replace(/[^A-Za-z]/g, '') ?? 'GEN';
  const authorCode = (lastToken.slice(0, 3) || 'GEN').toUpperCase();
  return `${prefix} ${authorCode}`;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseYear(raw: string | undefined): number {
  const match = raw?.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return match ? Number(match[1]) : new Date().getFullYear();
}

function normalizeCoverUrl(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/^http:\/\//i, 'https://');
}

interface GoogleBooksVolume {
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    categories?: string[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
  };
}

function mapGoogleVolume(vol: GoogleBooksVolume, fallbackIsbn = ''): IsbnLookupResult | null {
  const info = vol.volumeInfo;
  if (!info?.title) return null;
  const isbn13 =
    info.industryIdentifiers?.find((i) => i.type === 'ISBN_13')?.identifier ??
    (fallbackIsbn.length === 13 ? fallbackIsbn : '');
  const isbn10 =
    info.industryIdentifiers?.find((i) => i.type === 'ISBN_10')?.identifier ??
    (fallbackIsbn.length === 10 ? fallbackIsbn : '');

  const rawCover = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
  const coverUrl = rawCover
    ? normalizeCoverUrl(rawCover).replace('&edge=curl', '')
    : isbn13 || isbn10
      ? `https://covers.openlibrary.org/b/isbn/${isbn13 || isbn10}-M.jpg`
      : '';

  return {
    isbn_13: normalizeIsbn(isbn13).slice(0, 13),
    isbn_10: normalizeIsbn(isbn10).slice(0, 10),
    title: info.title.trim(),
    authors: info.authors?.map((a) => a.trim()).filter(Boolean) ?? ['Unknown Author'],
    publisher: info.publisher?.trim() ?? '',
    pub_year: parseYear(info.publishedDate),
    synopsis: info.description?.trim() ?? '',
    cover_url: coverUrl,
    genres:
      info.categories?.map((c) => c.trim()).filter(Boolean).slice(0, 3) ?? ['General'],
    source: 'Google Books',
  };
}

interface OpenLibraryBookRecord {
  title?: string;
  authors?: Array<{ name?: string }>;
  publishers?: Array<{ name?: string }>;
  publish_date?: string;
  notes?: string | { value?: string };
  excerpts?: Array<{ text?: string }>;
  subjects?: Array<{ name?: string }>;
  cover?: { large?: string; medium?: string; small?: string };
  identifiers?: { isbn_10?: string[]; isbn_13?: string[] };
}

async function fetchOpenLibraryByIsbn(isbn: string): Promise<IsbnLookupResult | null> {
  const endpoint = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`;
  const payload = await fetchJsonWithTimeout<Record<string, OpenLibraryBookRecord>>(endpoint);
  const record = payload?.[`ISBN:${isbn}`];
  if (!record?.title) return null;

  const authors =
    record.authors?.map((a) => a.name?.trim()).filter((n): n is string => Boolean(n)) ?? [];
  const genres =
    record.subjects
      ?.map((s) => s.name?.trim())
      .filter((n): n is string => typeof n === 'string' && n.length > 0 && n.length <= 40)
      .slice(0, 3) ?? [];

  const noteText =
    typeof record.notes === 'string' ? record.notes : record.notes?.value ?? '';
  const excerptText = record.excerpts?.[0]?.text ?? '';

  return {
    isbn_13: record.identifiers?.isbn_13?.[0] ?? (isbn.length === 13 ? isbn : ''),
    isbn_10: record.identifiers?.isbn_10?.[0] ?? (isbn.length === 10 ? isbn : ''),
    title: record.title.trim(),
    authors: authors.length > 0 ? authors : ['Unknown Author'],
    publisher: record.publishers?.[0]?.name?.trim() ?? '',
    pub_year: parseYear(record.publish_date),
    synopsis: noteText || excerptText || '',
    cover_url: normalizeCoverUrl(
      record.cover?.large ?? record.cover?.medium ?? record.cover?.small
    ),
    genres: genres.length > 0 ? genres : ['General'],
    source: 'Open Library',
  };
}

async function fetchGoogleByIsbn(isbn: string): Promise<IsbnLookupResult | null> {
  const endpoint = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn)}&maxResults=1`;
  const payload = await fetchJsonWithTimeout<{ items?: GoogleBooksVolume[] }>(endpoint);
  const first = payload?.items?.[0];
  return first ? mapGoogleVolume(first, isbn) : null;
}

/** Looks up metadata by ISBN using Open Library with Google Books merge/fallback. */
export async function lookupBookByIsbn(rawIsbn: string): Promise<IsbnLookupResult> {
  const isbn = normalizeIsbn(rawIsbn);
  if (isbn.length !== 10 && isbn.length !== 13) {
    throw new Error('Enter a valid 10-digit or 13-digit ISBN.');
  }

  const [ol, gb] = await Promise.all([
    fetchOpenLibraryByIsbn(isbn),
    fetchGoogleByIsbn(isbn),
  ]);

  if (!ol && !gb) {
    throw new Error(
      `No Open Library or Google Books entry found for ISBN ${isbn}. You can search by Title/Author or fill fields manually.`
    );
  }

  if (ol && !gb) return ol;
  if (!ol && gb) return gb;

  // Merge non-empty details from both sources
  const primary = ol!;
  const secondary = gb!;
  return {
    isbn_13: primary.isbn_13 || secondary.isbn_13,
    isbn_10: primary.isbn_10 || secondary.isbn_10,
    title: primary.title || secondary.title,
    authors:
      primary.authors[0] !== 'Unknown Author' ? primary.authors : secondary.authors,
    publisher: primary.publisher || secondary.publisher,
    pub_year: primary.pub_year || secondary.pub_year,
    synopsis: primary.synopsis || secondary.synopsis,
    cover_url: primary.cover_url || secondary.cover_url,
    genres:
      primary.genres[0] !== 'General' ? primary.genres : secondary.genres,
    source: 'Merged',
  };
}

interface OpenLibrarySearchDoc {
  title?: string;
  author_name?: string[];
  publisher?: string[];
  first_publish_year?: number;
  isbn?: string[];
  subject?: string[];
  cover_i?: number;
}

/** Searches Open Library & Google Books by title, author, or keywords for books without ISBN handy. */
export async function searchExternalBooks(query: string): Promise<IsbnLookupResult[]> {
  const clean = query.trim();
  if (clean.length < 2) {
    throw new Error('Enter at least 2 characters to search by title or author.');
  }

  const [gbRes, olRes] = await Promise.all([
    fetchJsonWithTimeout<{ items?: GoogleBooksVolume[] }>(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(clean)}&maxResults=6`
    ),
    fetchJsonWithTimeout<{ docs?: OpenLibrarySearchDoc[] }>(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(clean)}&limit=6`
    ),
  ]);

  const results: IsbnLookupResult[] = [];
  const seenKeys = new Set<string>();

  for (const item of gbRes?.items ?? []) {
    const mapped = mapGoogleVolume(item);
    if (!mapped) continue;
    const key = mapped.isbn_13 || `${mapped.title.toLowerCase()}::${mapped.authors[0]?.toLowerCase() ?? ''}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    results.push(mapped);
  }

  for (const doc of olRes?.docs ?? []) {
    if (!doc.title) continue;
    const isbns = doc.isbn?.map((x) => normalizeIsbn(x)) ?? [];
    const isbn13 = isbns.find((x) => x.length === 13) ?? '';
    const isbn10 = isbns.find((x) => x.length === 10) ?? '';
    const authors = doc.author_name?.slice(0, 3) ?? ['Unknown Author'];
    const key = isbn13 || `${doc.title.trim().toLowerCase()}::${authors[0]?.toLowerCase() ?? ''}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    results.push({
      isbn_13: isbn13,
      isbn_10: isbn10,
      title: doc.title.trim(),
      authors,
      publisher: doc.publisher?.[0] ?? '',
      pub_year: doc.first_publish_year ?? new Date().getFullYear(),
      synopsis: '',
      cover_url: doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
        : isbn13
          ? `https://covers.openlibrary.org/b/isbn/${isbn13}-M.jpg`
          : '',
      genres:
        doc.subject?.filter((s) => s.length > 0 && s.length <= 40).slice(0, 3) ?? ['General'],
      source: 'Open Library',
    });
  }

  return results.slice(0, 8);
}
