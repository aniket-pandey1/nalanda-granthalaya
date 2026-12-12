import type { LibraryDatabase } from '../schemas/index.ts';
import { addDays, toISODate } from '../domain/dateUtils.ts';

const PALETTES = [
  ['#14532d', '#0f766e', '#ecfdf5'],
  ['#1e3a5f', '#0284c7', '#f0f9ff'],
  ['#78350f', '#b45309', '#fffbeb'],
  ['#3f3f46', '#0d9488', '#f4f4f5'],
  ['#581c87', '#7e22ce', '#faf5ff'],
  ['#7f1d1d', '#b91c1c', '#fef2f2'],
] as const;

export function makeFallbackCoverDataUrl(
  title: string,
  author: string,
  genre: string,
  callNumber: string,
  seedIndex = 0
): string {
  const palette = PALETTES[Math.abs(seedIndex) % PALETTES.length]!;
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const words = title.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 17) {
      lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);

  const tspans = lines
    .slice(0, 4)
    .map((l, i) => `<tspan x="26" dy="${i === 0 ? 0 : 28}">${esc(l)}</tspan>`)
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 380" width="260" height="380"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${palette[0]}"/><stop offset="100%" stop-color="${palette[1]}"/></linearGradient></defs><rect width="260" height="380" rx="10" fill="url(#g)"/><rect x="14" y="14" width="232" height="352" rx="6" fill="none" stroke="${palette[2]}" stroke-opacity="0.28" stroke-width="1.5"/><rect x="0" y="0" width="12" height="380" fill="#000" fill-opacity="0.18"/><text x="26" y="54" fill="${palette[2]}" fill-opacity="0.82" font-family="system-ui,sans-serif" font-size="11" font-weight="600" letter-spacing="1.4">${esc(genre.toUpperCase())}</text><line x1="26" y1="70" x2="88" y2="70" stroke="${palette[2]}" stroke-opacity="0.5" stroke-width="2"/><text x="26" y="124" fill="${palette[2]}" font-family="Georgia,serif" font-size="21" font-weight="700">${tspans}</text><text x="26" y="298" fill="${palette[2]}" fill-opacity="0.92" font-family="system-ui,sans-serif" font-size="13.5" font-weight="500">${esc(author)}</text><text x="26" y="344" fill="${palette[2]}" fill-opacity="0.65" font-family="ui-monospace,monospace" font-size="11">${esc(callNumber)}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEMO_USER_IDS = {
  admin: 'a0000000-0000-4000-8000-000000000001',
  librarian: 'a0000000-0000-4000-8000-000000000002',
  maya: 'a0000000-0000-4000-8000-000000000003',
  soren: 'a0000000-0000-4000-8000-000000000004',
  elena: 'a0000000-0000-4000-8000-000000000005',
  marcus: 'a0000000-0000-4000-8000-000000000006',
} as const;

export function createInitialDemoDatabase(referenceNowIso = new Date().toISOString()): LibraryDatabase {
  const today = toISODate(referenceNowIso);

  const books: LibraryDatabase['books'] = [
    {
      id: '11111111-1111-4111-8111-111111111101',
      isbn_13: '9780134685991',
      isbn_10: '0134685997',
      title: 'Effective Java',
      authors: ['Joshua Bloch'],
      publisher: 'Addison-Wesley Professional',
      pub_year: 2018,
      edition: '3rd Edition',
      genres: ['Computer Science', 'Software Engineering'],
      tags: ['java', 'design-patterns', 'best-practices'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'A comprehensive guide to writing clear, correct, maintainable, and reusable Java code covering generics, lambdas, concurrency, and API design.',
      cover_url: makeFallbackCoverDataUrl('Effective Java', 'Joshua Bloch', 'Computer Science', '005.133 BLO', 0),
      call_number: '005.133 BLO',
      replacement_cost: 54.99,
      is_archived: false,
      created_at: '2026-01-10T09:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111102',
      isbn_13: '9781449373320',
      isbn_10: '1449373321',
      title: 'Designing Data-Intensive Applications',
      authors: ['Martin Kleppmann'],
      publisher: "O'Reilly Media",
      pub_year: 2017,
      edition: '1st Edition',
      genres: ['Computer Science', 'Distributed Systems'],
      tags: ['databases', 'consensus', 'streaming', 'architecture'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'Deep architectural principles behind modern scalable databases, replication, partitioning, batch processing, and stream systems.',
      cover_url: makeFallbackCoverDataUrl('Designing Data-Intensive Applications', 'Martin Kleppmann', 'Distributed Systems', '005.74 KLE', 1),
      call_number: '005.74 KLE',
      replacement_cost: 59.99,
      is_archived: false,
      created_at: '2026-01-14T11:30:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      isbn_13: '9780441172719',
      isbn_10: '0441172717',
      title: 'Dune',
      authors: ['Frank Herbert'],
      publisher: 'Ace Books',
      pub_year: 1965,
      edition: "Collector's Edition",
      genres: ['Science Fiction', 'Classics'],
      tags: ['arrakis', 'ecology', 'space-opera', 'hugo-award'],
      language: 'English',
      format: 'Hardcover',
      synopsis:
        "Set on the desert planet Arrakis, young Paul Atreides navigates interstellar politics, ecology, and destiny over the galaxy's most vital resource.",
      cover_url: makeFallbackCoverDataUrl('Dune', 'Frank Herbert', 'Science Fiction', '813.54 HER', 2),
      call_number: '813.54 HER',
      replacement_cost: 32.0,
      is_archived: false,
      created_at: '2026-02-01T08:15:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      isbn_13: '9780465050659',
      isbn_10: '0465050654',
      title: 'The Design of Everyday Things',
      authors: ['Don Norman'],
      publisher: 'Basic Books',
      pub_year: 2013,
      edition: 'Revised Edition',
      genres: ['Design', 'Psychology'],
      tags: ['ux', 'affordances', 'usability'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'A foundational study of cognitive psychology and industrial design, explaining affordances, signifiers, conceptual models, and error prevention.',
      cover_url: makeFallbackCoverDataUrl('The Design of Everyday Things', 'Don Norman', 'Design', '745.2 NOR', 3),
      call_number: '745.2 NOR',
      replacement_cost: 21.99,
      is_archived: false,
      created_at: '2026-02-10T10:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111105',
      isbn_13: '9780143127550',
      isbn_10: '0143127551',
      title: 'Everything I Never Told You',
      authors: ['Celeste Ng'],
      publisher: 'Penguin Books',
      pub_year: 2014,
      edition: 'Reprint',
      genres: ['Literary Fiction', 'Mystery'],
      tags: ['family', '1970s', 'contemporary'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'A poignant portrait of an American family unraveling unspoken expectations and buried secrets in 1970s small-town Ohio.',
      cover_url: makeFallbackCoverDataUrl('Everything I Never Told You', 'Celeste Ng', 'Literary Fiction', '813.6 NG', 4),
      call_number: '813.6 NG',
      replacement_cost: 18.0,
      is_archived: false,
      created_at: '2026-03-04T14:20:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111106',
      isbn_13: '9780062316110',
      isbn_10: '0062316117',
      title: 'Sapiens: A Brief History of Humankind',
      authors: ['Yuval Noah Harari'],
      publisher: 'Harper',
      pub_year: 2015,
      edition: '1st US Edition',
      genres: ['History', 'Anthropology'],
      tags: ['evolution', 'civilization', 'cognitive-revolution'],
      language: 'English',
      format: 'Hardcover',
      synopsis:
        'An expansive exploration of how Homo sapiens moved from nomadic bands to interconnected global societies through shared myths and science.',
      cover_url: makeFallbackCoverDataUrl('Sapiens: A Brief History of Humankind', 'Yuval Noah Harari', 'History', '909 HAR', 5),
      call_number: '909 HAR',
      replacement_cost: 35.0,
      is_archived: false,
      created_at: '2026-03-20T09:45:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111107',
      isbn_13: '9780385490818',
      isbn_10: '038549081X',
      title: "The Handmaid's Tale",
      authors: ['Margaret Atwood'],
      publisher: 'Anchor Books',
      pub_year: 1998,
      edition: 'Anchor Edition',
      genres: ['Science Fiction', 'Dystopian'],
      tags: ['speculative-fiction', 'classics'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'A stark cautionary novel exploring power, memory, and resistance inside the totalitarian Republic of Gilead.',
      cover_url: makeFallbackCoverDataUrl("The Handmaid's Tale", 'Margaret Atwood', 'Dystopian', '813.54 ATW', 0),
      call_number: '813.54 ATW',
      replacement_cost: 17.0,
      is_archived: false,
      created_at: '2026-04-02T16:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111108',
      isbn_13: '9780140449334',
      isbn_10: '0140449337',
      title: 'Meditations',
      authors: ['Marcus Aurelius', 'Gregory Hays'],
      publisher: 'Penguin Classics',
      pub_year: 2006,
      edition: 'Modern Classics',
      genres: ['Philosophy', 'Classics'],
      tags: ['stoicism', 'ethics', 'ancient-rome'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'Private philosophical notebooks written by Roman Emperor Marcus Aurelius on resilience, duty, humility, and clarity of mind.',
      cover_url: makeFallbackCoverDataUrl('Meditations', 'Marcus Aurelius', 'Philosophy', '188 MAR', 1),
      call_number: '188 MAR',
      replacement_cost: 16.0,
      is_archived: false,
      created_at: '2026-04-18T12:10:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111109',
      isbn_13: '9780262033848',
      isbn_10: '0262033844',
      title: 'Introduction to Algorithms',
      authors: ['Thomas H. Cormen', 'Charles E. Leiserson', 'Ronald L. Rivest', 'Clifford Stein'],
      publisher: 'MIT Press',
      pub_year: 2009,
      edition: '3rd Edition',
      genres: ['Computer Science', 'Mathematics'],
      tags: ['algorithms', 'data-structures', 'graph-theory'],
      language: 'English',
      format: 'Reference',
      synopsis:
        'Rigorous reference text covering sorting, dynamic programming, graph algorithms, NP-completeness, and amortized analysis.',
      cover_url: makeFallbackCoverDataUrl('Introduction to Algorithms', 'Cormen et al.', 'Computer Science', '005.1 COR', 2),
      call_number: '005.1 COR',
      replacement_cost: 98.0,
      is_archived: false,
      created_at: '2026-05-05T10:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111110',
      isbn_13: '9780143130727',
      isbn_10: '0143130722',
      title: 'Ikigai: The Japanese Secret to a Long and Happy Life',
      authors: ['Héctor García', 'Francesc Miralles'],
      publisher: 'Penguin Life',
      pub_year: 2017,
      edition: '1st Edition',
      genres: ['Philosophy', 'Wellness'],
      tags: ['okinawa', 'purpose', 'longevity'],
      language: 'English',
      format: 'Audiobook',
      synopsis:
        'Field research from Okinawa examining purpose, flow, community bonds, and everyday habits associated with longevity.',
      cover_url: makeFallbackCoverDataUrl('Ikigai', 'García & Miralles', 'Wellness', '158.1 GAR', 3),
      call_number: '158.1 GAR',
      replacement_cost: 22.0,
      is_archived: false,
      created_at: '2026-06-12T13:30:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111111',
      isbn_13: '9788420471839',
      isbn_10: '8420471836',
      title: 'Cien años de soledad',
      authors: ['Gabriel García Márquez'],
      publisher: 'Alfaguara',
      pub_year: 2007,
      edition: 'Edición Conmemorativa',
      genres: ['Literary Fiction', 'Magical Realism'],
      tags: ['macondo', 'nobel-prize', 'spanish'],
      language: 'Spanish',
      format: 'Hardcover',
      synopsis:
        'La saga multigeneracional de la familia Buendía en el mítico pueblo de Macondo, obra cumbre del realismo mágico.',
      cover_url: makeFallbackCoverDataUrl('Cien años de soledad', 'Gabriel García Márquez', 'Literary Fiction', '863.64 GAR', 4),
      call_number: '863.64 GAR',
      replacement_cost: 28.5,
      is_archived: false,
      created_at: '2026-07-01T15:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111112',
      isbn_13: '9781593279509',
      isbn_10: '1593279507',
      title: 'Eloquent JavaScript',
      authors: ['Marijn Haverbeke'],
      publisher: 'No Starch Press',
      pub_year: 2018,
      edition: '3rd Edition',
      genres: ['Computer Science', 'Web Development'],
      tags: ['javascript', 'typescript', 'browser'],
      language: 'English',
      format: 'Ebook',
      synopsis:
        'A modern introduction to programming in JavaScript covering higher-order functions, asynchronous workflows, and browser APIs.',
      cover_url: makeFallbackCoverDataUrl('Eloquent JavaScript', 'Marijn Haverbeke', 'Web Development', '005.2762 HAV', 5),
      call_number: '005.2762 HAV',
      replacement_cost: 39.95,
      is_archived: false,
      created_at: '2026-08-19T11:00:00.000Z',
    },
  ];

  const copies: LibraryDatabase['copies'] = [
    { id: 'c1111111-1111-4111-8111-111111111001', copy_code: 'COPY-1001', book_id: '11111111-1111-4111-8111-111111111101', barcode: '9780134685991-01', shelf_location: 'Floor 2 · Tech Wing · A3', condition: 'Good', status: 'Available', acquired_at: '2026-01-12', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111002', copy_code: 'COPY-1002', book_id: '11111111-1111-4111-8111-111111111101', barcode: '9780134685991-02', shelf_location: 'Floor 2 · Tech Wing · A3', condition: 'New', status: 'CheckedOut', acquired_at: '2026-02-05', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111003', copy_code: 'COPY-1003', book_id: '11111111-1111-4111-8111-111111111102', barcode: '9781449373320-01', shelf_location: 'Floor 2 · Tech Wing · B1', condition: 'Good', status: 'CheckedOut', acquired_at: '2026-01-15', notes: 'High demand title' },
    { id: 'c1111111-1111-4111-8111-111111111004', copy_code: 'COPY-1004', book_id: '11111111-1111-4111-8111-111111111102', barcode: '9781449373320-02', shelf_location: 'Floor 2 · Tech Wing · B1', condition: 'Fair', status: 'Reserved', acquired_at: '2026-01-15', notes: 'Holding on desk shelf' },
    { id: 'c1111111-1111-4111-8111-111111111005', copy_code: 'COPY-1005', book_id: '11111111-1111-4111-8111-111111111103', barcode: '9780441172719-01', shelf_location: 'Floor 1 · Fiction · C4', condition: 'Good', status: 'CheckedOut', acquired_at: '2026-02-02', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111006', copy_code: 'COPY-1006', book_id: '11111111-1111-4111-8111-111111111103', barcode: '9780441172719-02', shelf_location: 'Floor 1 · Fiction · C4', condition: 'New', status: 'Available', acquired_at: '2026-03-01', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111007', copy_code: 'COPY-1007', book_id: '11111111-1111-4111-8111-111111111104', barcode: '9780465050659-01', shelf_location: 'Floor 2 · Design Studio · D2', condition: 'Good', status: 'Available', acquired_at: '2026-02-12', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111008', copy_code: 'COPY-1008', book_id: '11111111-1111-4111-8111-111111111105', barcode: '9780143127550-01', shelf_location: 'Floor 1 · Fiction · A8', condition: 'Good', status: 'Available', acquired_at: '2026-03-05', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111009', copy_code: 'COPY-1009', book_id: '11111111-1111-4111-8111-111111111106', barcode: '9780062316110-01', shelf_location: 'Floor 3 · Humanities · H2', condition: 'New', status: 'CheckedOut', acquired_at: '2026-03-21', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111010', copy_code: 'COPY-1010', book_id: '11111111-1111-4111-8111-111111111106', barcode: '9780062316110-02', shelf_location: 'Floor 3 · Humanities · H2', condition: 'Damaged', status: 'Maintenance', acquired_at: '2026-03-21', notes: 'Spine rebinding in progress' },
    { id: 'c1111111-1111-4111-8111-111111111011', copy_code: 'COPY-1011', book_id: '11111111-1111-4111-8111-111111111107', barcode: '9780385490818-01', shelf_location: 'Floor 1 · Fiction · C6', condition: 'Good', status: 'Available', acquired_at: '2026-04-03', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111012', copy_code: 'COPY-1012', book_id: '11111111-1111-4111-8111-111111111108', barcode: '9780140449334-01', shelf_location: 'Floor 3 · Philosophy · P1', condition: 'Good', status: 'Available', acquired_at: '2026-04-19', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111013', copy_code: 'COPY-1013', book_id: '11111111-1111-4111-8111-111111111109', barcode: '9780262033848-01', shelf_location: 'Floor 2 · Reference Desk · R1', condition: 'New', status: 'Available', acquired_at: '2026-05-06', notes: 'Desk copy' },
    { id: 'c1111111-1111-4111-8111-111111111014', copy_code: 'COPY-1014', book_id: '11111111-1111-4111-8111-111111111110', barcode: '9780143130727-01', shelf_location: 'Digital Vault · Audio-04', condition: 'New', status: 'Available', acquired_at: '2026-06-14', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111015', copy_code: 'COPY-1015', book_id: '11111111-1111-4111-8111-111111111111', barcode: '9788420471839-01', shelf_location: 'Floor 1 · World Literature · W3', condition: 'New', status: 'Available', acquired_at: '2026-07-02', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111016', copy_code: 'COPY-1016', book_id: '11111111-1111-4111-8111-111111111112', barcode: '9781593279509-01', shelf_location: 'Digital Vault · Ebook-12', condition: 'New', status: 'Available', acquired_at: '2026-08-20', notes: '' },
  ];

  const members: LibraryDatabase['members'] = [
    { id: DEMO_USER_IDS.admin, member_code: 'MEM-001', full_name: 'Clara Vance', email: 'admin@library.local', phone: '+1-555-0101', github_username: 'alexandria-admin', role: 'admin', status: 'Active', max_loans_override: 10, notify_email: true, joined_at: '2026-01-01T00:00:00.000Z' },
    { id: DEMO_USER_IDS.librarian, member_code: 'MEM-002', full_name: 'Julian Mercer', email: 'librarian@library.local', phone: '+1-555-0102', github_username: 'lead-librarian', role: 'librarian', status: 'Active', max_loans_override: 8, notify_email: true, joined_at: '2026-01-05T00:00:00.000Z' },
    { id: DEMO_USER_IDS.maya, member_code: 'MEM-003', full_name: 'Maya Lin', email: 'maya@library.local', phone: '+1-555-0103', github_username: 'maya-reader', role: 'patron', status: 'Active', max_loans_override: null, notify_email: true, joined_at: '2026-02-11T00:00:00.000Z' },
    { id: DEMO_USER_IDS.soren, member_code: 'MEM-004', full_name: 'Soren Patel', email: 'soren@library.local', phone: '+1-555-0104', github_username: 'dev-patron', role: 'patron', status: 'Active', max_loans_override: null, notify_email: true, joined_at: '2026-03-19T00:00:00.000Z' },
    { id: DEMO_USER_IDS.elena, member_code: 'MEM-005', full_name: 'Elena Torres', email: 'elena@library.local', phone: '+1-555-0105', github_username: 'elena-writes', role: 'patron', status: 'Active', max_loans_override: null, notify_email: true, joined_at: '2026-04-22T00:00:00.000Z' },
    { id: DEMO_USER_IDS.marcus, member_code: 'MEM-006', full_name: 'Marcus Bell', email: 'marcus@library.local', phone: '+1-555-0106', github_username: 'dormant-acct', role: 'patron', status: 'Suspended', max_loans_override: null, notify_email: false, joined_at: '2026-01-28T00:00:00.000Z' },
  ];

  const loans: LibraryDatabase['loans'] = [
    { id: '22222222-2222-4222-8222-222222222201', copy_id: 'c1111111-1111-4111-8111-111111111002', book_id: '11111111-1111-4111-8111-111111111101', member_id: DEMO_USER_IDS.maya, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -10), due_date: addDays(today, 4), returned_date: null, renewal_count: 0, status: 'Active', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222202', copy_id: 'c1111111-1111-4111-8111-111111111003', book_id: '11111111-1111-4111-8111-111111111102', member_id: DEMO_USER_IDS.soren, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -11), due_date: addDays(today, 2), returned_date: null, renewal_count: 1, status: 'Active', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222203', copy_id: 'c1111111-1111-4111-8111-111111111005', book_id: '11111111-1111-4111-8111-111111111103', member_id: DEMO_USER_IDS.elena, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -24), due_date: addDays(today, -10), returned_date: null, renewal_count: 0, status: 'Overdue', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222204', copy_id: 'c1111111-1111-4111-8111-111111111009', book_id: '11111111-1111-4111-8111-111111111106', member_id: DEMO_USER_IDS.maya, issued_by: DEMO_USER_IDS.admin, checkout_date: addDays(today, -7), due_date: addDays(today, 7), returned_date: null, renewal_count: 0, status: 'Active', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222205', copy_id: 'c1111111-1111-4111-8111-111111111001', book_id: '11111111-1111-4111-8111-111111111101', member_id: DEMO_USER_IDS.soren, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -60), due_date: addDays(today, -46), returned_date: addDays(today, -48), renewal_count: 0, status: 'Returned', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222206', copy_id: 'c1111111-1111-4111-8111-111111111007', book_id: '11111111-1111-4111-8111-111111111104', member_id: DEMO_USER_IDS.maya, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -45), due_date: addDays(today, -31), returned_date: addDays(today, -33), renewal_count: 0, status: 'Returned', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222207', copy_id: 'c1111111-1111-4111-8111-111111111012', book_id: '11111111-1111-4111-8111-111111111108', member_id: DEMO_USER_IDS.marcus, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -90), due_date: addDays(today, -76), returned_date: addDays(today, -66), renewal_count: 0, status: 'Returned', request_notes: '' },
  ];

  const reservations: LibraryDatabase['reservations'] = [
    {
      id: '33333333-3333-4333-8333-333333333301',
      book_id: '11111111-1111-4111-8111-111111111102',
      member_id: DEMO_USER_IDS.maya,
      assigned_copy_id: 'c1111111-1111-4111-8111-111111111004',
      requested_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      expires_at: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      status: 'ReadyForPickup',
    },
    {
      id: '33333333-3333-4333-8333-333333333302',
      book_id: '11111111-1111-4111-8111-111111111102',
      member_id: DEMO_USER_IDS.elena,
      assigned_copy_id: null,
      requested_at: new Date(Date.now() - 86_400_000).toISOString(),
      expires_at: null,
      status: 'Queued',
    },
  ];

  const fines: LibraryDatabase['fines'] = [
    {
      id: '44444444-4444-4444-8444-444444444401',
      loan_id: '22222222-2222-4222-8222-222222222203',
      member_id: DEMO_USER_IDS.elena,
      amount: 4.5,
      paid_amount: 0,
      currency: 'USD',
      status: 'Unpaid',
      assessed_at: referenceNowIso,
      settled_at: null,
      settled_by: null,
      notes: 'Auto-assessed overdue fine (10 days past due)',
    },
    {
      id: '44444444-4444-4444-8444-444444444402',
      loan_id: '22222222-2222-4222-8222-222222222207',
      member_id: DEMO_USER_IDS.marcus,
      amount: 4.5,
      paid_amount: 4.5,
      currency: 'USD',
      status: 'Paid',
      assessed_at: new Date(Date.now() - 65 * 86_400_000).toISOString(),
      settled_at: new Date(Date.now() - 64 * 86_400_000).toISOString(),
      settled_by: DEMO_USER_IDS.librarian,
      notes: 'Paid at desk in full.',
    },
  ];

  return {
    books,
    copies,
    members,
    loans,
    reservations,
    fines,
    reading_lists: [
      { id: '55555555-5555-4555-8555-555555555501', member_id: DEMO_USER_IDS.maya, book_id: '11111111-1111-4111-8111-111111111101', created_at: referenceNowIso },
      { id: '55555555-5555-4555-8555-555555555502', member_id: DEMO_USER_IDS.maya, book_id: '11111111-1111-4111-8111-111111111103', created_at: referenceNowIso },
    ],
    notifications: [
      {
        id: '66666666-6666-4666-8666-666666666601',
        member_id: DEMO_USER_IDS.maya,
        type: 'hold_ready',
        title: 'Hold Ready for Pickup',
        message: 'Copy COPY-1004 of "Designing Data-Intensive Applications" is waiting for pickup.',
        is_read: false,
        created_at: referenceNowIso,
      },
      {
        id: '66666666-6666-4666-8666-666666666602',
        member_id: DEMO_USER_IDS.elena,
        type: 'overdue',
        title: 'Overdue Library Item',
        message: '"Dune" (COPY-1005) is overdue by 10 day(s). Accrued fine: USD 4.50.',
        is_read: false,
        created_at: referenceNowIso,
      },
    ],
    library_settings: {
      id: 1,
      library_name: 'Alexandria Cloud Library',
      library_tagline: 'Open Community Catalog — GitHub Pages + Supabase Free-Tier PostgreSQL',
      loan_period_days: 14,
      max_active_loans: 5,
      max_renewals: 2,
      grace_period_days: 1,
      daily_fine_rate: 0.5,
      max_fine_cap: 25.0,
      max_unpaid_fine_threshold: 10.0,
      hold_expiry_hours: 48,
      reminder_days_before_due: 2,
      currency: 'USD',
      updated_at: referenceNowIso,
    },
    audit_logs: [
      {
        id: 1,
        actor_id: DEMO_USER_IDS.admin,
        action: 'INSERT',
        entity_type: 'library_settings',
        entity_id: '1',
        payload: { new: { library_name: 'Alexandria Cloud Library' } },
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 2,
        actor_id: DEMO_USER_IDS.librarian,
        action: 'INSERT',
        entity_type: 'loans',
        entity_id: '22222222-2222-4222-8222-222222222201',
        payload: { new: { copy_id: 'c1111111-1111-4111-8111-111111111002', status: 'Active' } },
        created_at: referenceNowIso,
      },
    ],
  };
}
