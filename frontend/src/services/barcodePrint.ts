import QRCode from 'qrcode';
import type { Book } from '../schemas/index.ts';

// Code 128B encoding table (ISO/IEC 15417) for printable ASCII 32..126 + Start B (104) + Stop (106)
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

/** Renders a scannable Code 128B vector barcode as an SVG data URL. */
export function generateCode128DataUrl(rawValue: string, height = 44): string {
  const safe = rawValue.replace(/[^\x20-\x7e]/g, '').slice(0, 32) || 'COPY-0001';
  const codes: number[] = [104]; // Start B
  for (let i = 0; i < safe.length; i++) {
    codes.push(safe.charCodeAt(i) - 32);
  }
  let checksum = codes[0]!;
  for (let i = 1; i < codes.length; i++) {
    checksum += codes[i]! * i;
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 8; // quiet zone
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] ?? CODE128_PATTERNS[0]!;
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]);
      if (i % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
  }
  const totalWidth = cursor + 8;
  const rects = bars
    .map((b) => `<rect x="${b.x}" y="2" width="${b.w}" height="${height}" fill="#111827"/>`)
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${height + 4}" width="${totalWidth}" height="${height + 4}"><rect width="${totalWidth}" height="${height + 4}" fill="#ffffff"/>${rects}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Generates a crisp PNG QR code data URL for member cards, UPI payment links, or catalog links. */
export async function generateQrDataUrl(text: string, width = 180): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    color: { dark: '#111827', light: '#ffffff' },
  });
}

/** Builds an NPCI standard UPI deep link for library fine settlement QR codes. */
export function buildUpiPaymentUri(input: {
  upiId: string;
  payeeName: string;
  amount: number;
  note: string;
}): string {
  const params = new URLSearchParams({
    pa: input.upiId.trim(),
    pn: input.payeeName.trim() || 'Nalanda Library',
    am: Math.max(0, input.amount).toFixed(2),
    cu: 'INR',
    tn: input.note.slice(0, 60),
  });
  return `upi://pay?${params.toString()}`;
}

export function formatCitation(book: Book, style: 'APA' | 'MLA' | 'BibTeX'): string {
  const authorsJoined = book.authors.join(', ');
  const pub = book.publisher || 'Unknown Publisher';
  const isbn = book.isbn_13 || book.isbn_10;

  if (style === 'APA') {
    return `${authorsJoined} (${book.pub_year}). ${book.title}${book.edition ? ` (${book.edition})` : ''}. ${pub}.${isbn ? ` ISBN: ${isbn}` : ''}`;
  }
  if (style === 'MLA') {
    return `${authorsJoined}. ${book.title}. ${book.edition ? `${book.edition}, ` : ''}${pub}, ${book.pub_year}.`;
  }
  const keyBase =
    (book.authors[0]?.split(/\s+/).pop()?.replace(/[^A-Za-z0-9]/g, '') ?? 'book').toLowerCase() +
    String(book.pub_year);
  return [
    `@book{${keyBase},`,
    `  author    = {${book.authors.join(' and ')}},`,
    `  title     = {${book.title}},`,
    `  year      = {${book.pub_year}},`,
    `  publisher = {${pub}}${isbn ? ',' : ''}`,
    isbn ? `  isbn      = {${isbn}}` : null,
    `}`,
  ]
    .filter(Boolean)
    .join('\n');
}
