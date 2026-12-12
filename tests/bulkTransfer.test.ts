import { describe, expect, it } from 'vitest';
import {
  exportCatalogToCsv,
  getSampleCatalogCsv,
  parseBulkCatalogFile,
} from '../frontend/src/services/bulkTransfer.ts';
import { createInitialDemoDatabase } from '../frontend/src/services/demoSeed.ts';

describe('Bulk CSV / JSON Catalog Import & Export', () => {
  it('exports catalog and copy availability to CSV', () => {
    const db = createInitialDemoDatabase('2026-12-12T10:00:00.000Z');
    const csv = exportCatalogToCsv(db.books, db.copies);
    expect(csv).toContain('Effective Java');
    expect(csv).toContain('9780134685991');
    expect(csv).toContain('available_copies');
  });

  it('validates imported CSV rows and catches schema errors cleanly', async () => {
    const csvContent = [
      'title,authors,pub_year,genres,call_number,isbn_13,format,language',
      'Clean Code,Robert C. Martin,2008,Software Engineering;Computer Science,005.1 MAR,9780132350884,Paperback,English',
      ',Unknown Author,2020,Fiction,800 UNK,123,Hardcover,English',
    ].join('\n');

    const file = new File([csvContent], 'import.csv', { type: 'text/csv' });
    const rows = await parseBulkCatalogFile(file);

    expect(rows).toHaveLength(2);
    expect(rows[0]?.valid).toBe(true);
    expect(rows[0]?.book?.title).toBe('Clean Code');
    expect(rows[0]?.book?.genres).toEqual(['Software Engineering', 'Computer Science']);

    expect(rows[1]?.valid).toBe(false);
    expect(rows[1]?.errors.length).toBeGreaterThan(0);
  });

  it('parses initial_copies and shelf_location from sample CSV template', async () => {
    const sample = getSampleCatalogCsv();
    const file = new File([sample], 'sample.csv', { type: 'text/csv' });
    const rows = await parseBulkCatalogFile(file);

    expect(rows).toHaveLength(2);
    expect(rows[0]?.valid).toBe(true);
    expect(rows[0]?.initialCopies).toBe(2);
    expect(rows[0]?.shelfLocation).toContain('Floor 2');
  });
});
