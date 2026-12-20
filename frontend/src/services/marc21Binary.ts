import type { Book } from '../schemas/index.ts';

export interface ParsedIso2709Record {
  controlNumber: string;
  isbn13: string;
  title: string;
  authors: string[];
  publisher: string;
  pubYear: number;
  callNumber: string;
  subjects: string[];
  edition: string;
  language: string;
}

const FIELD_TERMINATOR = 0x1e;
const SUBFIELD_DELIMITER = 0x1f;
const RECORD_TERMINATOR = 0x1d;

function parseSubfields(rawField: Uint8Array): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  // Skip 2 indicator bytes
  let i = 2;
  while (i < rawField.length) {
    if (rawField[i] === SUBFIELD_DELIMITER && i + 1 < rawField.length) {
      const code = String.fromCharCode(rawField[i + 1] ?? 0);
      i += 2;
      const start = i;
      while (i < rawField.length && rawField[i] !== SUBFIELD_DELIMITER && rawField[i] !== FIELD_TERMINATOR) {
        i += 1;
      }
      const val = decoder.decode(rawField.slice(start, i)).trim();
      const existing = map.get(code) ?? [];
      if (val) existing.push(val);
      map.set(code, existing);
    } else {
      i += 1;
    }
  }
  return map;
}

/**
 * Parses binary ISO 2709 MARC21 (.mrc) buffers completely offline in the browser (#26).
 */
export function parseIso2709BinaryRecords(buffer: Uint8Array): ParsedIso2709Record[] {
  const records: ParsedIso2709Record[] = [];
  const asciiDecoder = new TextDecoder('ascii');
  const utfDecoder = new TextDecoder('utf-8', { fatal: false });
  let offset = 0;

  while (offset + 24 <= buffer.length) {
    const termIdx = buffer.indexOf(RECORD_TERMINATOR, offset);
    const recEnd = termIdx >= offset ? termIdx + 1 : buffer.length;
    const rec = buffer.slice(offset, recEnd);
    offset = recEnd;
    if (rec.length < 25) continue;

    const leader = asciiDecoder.decode(rec.slice(0, 24));
    const baseAddr = Number.parseInt(leader.slice(12, 17), 10);
    if (!Number.isFinite(baseAddr) || baseAddr < 24 || baseAddr >= rec.length) continue;

    const dirBytes = rec.slice(24, baseAddr - 1);
    let controlNumber = '';
    let isbn13 = '';
    let title = '';
    const authors: string[] = [];
    let publisher = '';
    let pubYear = new Date().getFullYear();
    let callNumber = '';
    const subjects: string[] = [];
    let edition = '';
    let language = 'English';

    for (let d = 0; d + 12 <= dirBytes.length; d += 12) {
      const entry = asciiDecoder.decode(dirBytes.slice(d, d + 12));
      const tag = entry.slice(0, 3);
      const len = Number.parseInt(entry.slice(3, 7), 10);
      const start = Number.parseInt(entry.slice(7, 12), 10);
      if (!Number.isFinite(len) || !Number.isFinite(start)) continue;
      const absStart = baseAddr + start;
      const absEnd = Math.min(rec.length, absStart + len);
      const rawField = rec.slice(absStart, absEnd);

      if (tag === '001') {
        controlNumber = utfDecoder.decode(rawField).replace(/\x1e/g, '').trim();
        continue;
      }
      if (tag.startsWith('00')) continue;

      const sf = parseSubfields(rawField);
      if (tag === '020') {
        const rawIsbn = (sf.get('a')?.[0] ?? '').replace(/[^\dX]/gi, '');
        if (/^\d{13}$/.test(rawIsbn) && !isbn13) isbn13 = rawIsbn;
      } else if (tag === '082' || tag === '050' || tag === '090') {
        const c = [sf.get('a')?.[0], sf.get('b')?.[0]].filter(Boolean).join(' ');
        if (c && !callNumber) callNumber = c;
      } else if (tag === '245') {
        title = [sf.get('a')?.[0], sf.get('b')?.[0]]
          .filter(Boolean)
          .join(' ')
          .replace(/\s*[/:;]\s*$/, '')
          .trim();
      } else if (tag === '100' || tag === '110' || tag === '700') {
        const a = (sf.get('a')?.[0] ?? '').replace(/,\s*$/, '').trim();
        if (a && !authors.includes(a)) authors.push(a);
      } else if (tag === '250') {
        edition = sf.get('a')?.[0] ?? edition;
      } else if (tag === '264' || tag === '260') {
        publisher = (sf.get('b')?.[0] ?? publisher).replace(/,\s*$/, '').trim();
        const yearMatch = (sf.get('c')?.[0] ?? '').match(/\d{4}/);
        if (yearMatch) {
          const parsedY = Number.parseInt(yearMatch[0], 10);
          if (parsedY >= 1000 && parsedY <= 2100) pubYear = parsedY;
        }
      } else if (tag === '650' || tag === '653') {
        const subj = (sf.get('a')?.[0] ?? '').replace(/\.\s*$/, '').trim();
        if (subj && !subjects.includes(subj)) subjects.push(subj);
      } else if (tag === '041') {
        const langCode = (sf.get('a')?.[0] ?? '').toLowerCase();
        if (langCode.startsWith('hin')) language = 'Hindi';
        else if (langCode.startsWith('san')) language = 'Sanskrit';
        else if (langCode.startsWith('ben')) language = 'Bengali';
        else if (langCode.startsWith('tam')) language = 'Tamil';
        else if (langCode.startsWith('mar')) language = 'Marathi';
      }
    }

    if (title) {
      records.push({
        controlNumber: controlNumber || `MRC-${records.length + 1}`,
        isbn13,
        title,
        authors: authors.length > 0 ? authors : ['Unknown Author'],
        publisher: publisher || 'Independent Press',
        pubYear,
        callNumber: callNumber || '000 GEN',
        subjects: subjects.length > 0 ? subjects : ['General Works'],
        edition,
        language,
      });
    }
  }

  return records;
}

/**
 * Serializes one or more Nalanda books into strict ISO 2709 binary MARC21 (.mrc) bytes.
 */
export function serializeBooksToIso2709(books: Book[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];

  for (const book of books) {
    const fields: Array<{ tag: string; data: Uint8Array }> = [];
    const pushControl = (tag: string, text: string) => {
      const b = encoder.encode(`${text}`);
      const out = new Uint8Array(b.length + 1);
      out.set(b, 0);
      out[b.length] = FIELD_TERMINATOR;
      fields.push({ tag, data: out });
    };
    const pushData = (tag: string, subfields: Array<[string, string]>) => {
      const parts: number[] = [0x20, 0x20];
      for (const [code, val] of subfields) {
        if (!val) continue;
        parts.push(SUBFIELD_DELIMITER, code.charCodeAt(0));
        encoder.encode(val).forEach((byte) => parts.push(byte));
      }
      parts.push(FIELD_TERMINATOR);
      fields.push({ tag, data: new Uint8Array(parts) });
    };

    pushControl('001', book.id.slice(0, 12));
    if (book.isbn_13) pushData('020', [['a', book.isbn_13]]);
    pushData('082', [['a', book.call_number]]);
    if (book.authors[0]) pushData('100', [['a', book.authors[0]]]);
    pushData('245', [['a', book.title]]);
    if (book.edition) pushData('250', [['a', book.edition]]);
    pushData('264', [
      ['b', book.publisher || 'Nalanda Press'],
      ['c', String(book.pub_year)],
    ]);
    for (const genre of book.genres.slice(0, 3)) {
      pushData('650', [['a', genre]]);
    }

    let dirStr = '';
    let dataLen = 0;
    for (const f of fields) {
      dirStr +=
        f.tag.padStart(3, '0').slice(0, 3) +
        String(f.data.length).padStart(4, '0') +
        String(dataLen).padStart(5, '0');
      dataLen += f.data.length;
    }

    const dirBytes = encoder.encode(dirStr);
    const baseAddr = 24 + dirBytes.length + 1;
    const totalLen = baseAddr + dataLen + 1;
    const leader =
      String(totalLen).padStart(5, '0') +
      'nam a22' +
      String(baseAddr).padStart(5, '0') +
      ' a 4500';
    const leaderBytes = encoder.encode(leader.slice(0, 24));

    const record = new Uint8Array(totalLen);
    record.set(leaderBytes, 0);
    record.set(dirBytes, 24);
    record[baseAddr - 1] = FIELD_TERMINATOR;
    let cursor = baseAddr;
    for (const f of fields) {
      record.set(f.data, cursor);
      cursor += f.data.length;
    }
    record[totalLen - 1] = RECORD_TERMINATOR;
    chunks.push(record);
  }

  const grandTotal = chunks.reduce((acc, c) => acc + c.length, 0);
  const combined = new Uint8Array(grandTotal);
  let pos = 0;
  for (const c of chunks) {
    combined.set(c, pos);
    pos += c.length;
  }
  return combined;
}
