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
}

export function normalizeIsbn(raw: string): string {
  return raw.replace(/[^0-9X]/gi, '').toUpperCase();
}

export async function lookupBookByIsbn(rawIsbn: string): Promise<IsbnLookupResult> {
  const isbn = normalizeIsbn(rawIsbn);
  if (isbn.length !== 10 && isbn.length !== 13) {
    throw new Error('Enter a valid 10-digit or 13-digit ISBN.');
  }

  const endpoint = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`;
  const response = await fetch(endpoint);
  if (!response.ok) {
    throw new Error(`Open Library lookup failed (HTTP ${response.status}).`);
  }

  const payload = (await response.json()) as Record<
    string,
    {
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
  >;

  const record = payload[`ISBN:${isbn}`];
  if (!record || !record.title) {
    throw new Error(`No Open Library entry found for ISBN ${isbn}. You can fill fields manually.`);
  }

  const yearMatch = record.publish_date?.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  const pubYear = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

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
    isbn_13:
      record.identifiers?.isbn_13?.[0] ?? (isbn.length === 13 ? isbn : ''),
    isbn_10:
      record.identifiers?.isbn_10?.[0] ?? (isbn.length === 10 ? isbn : ''),
    title: record.title,
    authors: authors.length > 0 ? authors : ['Unknown Author'],
    publisher: record.publishers?.[0]?.name ?? '',
    pub_year: pubYear,
    synopsis: noteText || excerptText || '',
    cover_url: record.cover?.large ?? record.cover?.medium ?? record.cover?.small ?? '',
    genres: genres.length > 0 ? genres : ['General'],
  };
}
