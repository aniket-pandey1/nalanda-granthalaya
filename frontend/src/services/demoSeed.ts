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
  ananya: 'a0000000-0000-4000-8000-000000000003',
  vikram: 'a0000000-0000-4000-8000-000000000004',
  meera: 'a0000000-0000-4000-8000-000000000005',
  kabir: 'a0000000-0000-4000-8000-000000000006',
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
      cover_url: makeFallbackCoverDataUrl('Effective Java', 'Joshua Bloch', 'Tantragyan', '005.133 BLO', 0),
      call_number: '005.133 BLO',
      replacement_cost: 650.0,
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
      replacement_cost: 799.0,
      is_archived: false,
      created_at: '2026-01-14T11:30:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111103',
      isbn_13: '9788173711466',
      isbn_10: '8173711461',
      title: 'Wings of Fire: An Autobiography',
      authors: ['A.P.J. Abdul Kalam', 'Arun Tiwari'],
      publisher: 'Universities Press India',
      pub_year: 1999,
      edition: '1st Edition',
      genres: ['Jeevani (Biography)', 'Vigyan (Science)'],
      tags: ['isro', 'aerospace', 'rameswaram', 'inspiration'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'Dr. A.P.J. Abdul Kalam chronicles his journey from Rameswaram to leading India’s indigenous space and missile programmes.',
      cover_url: makeFallbackCoverDataUrl('Wings of Fire', 'A.P.J. Abdul Kalam', 'Jeevani', '629.4 KAL', 2),
      call_number: '629.4 KAL',
      replacement_cost: 350.0,
      is_archived: false,
      created_at: '2026-02-01T08:15:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111104',
      isbn_13: '9788185986173',
      isbn_10: '8185986177',
      title: 'Malgudi Days',
      authors: ['R.K. Narayan'],
      publisher: 'Indian Thought Publications',
      pub_year: 1943,
      edition: 'Classic Edition',
      genres: ['Sahitya (Fiction)', 'Classics'],
      tags: ['malgudi', 'short-stories', 'swami', 'indian-literature'],
      language: 'English',
      format: 'Paperback',
      synopsis:
        'Beloved collection of short stories set in the fictional South Indian town of Malgudi, capturing everyday humor, warmth, and humanity.',
      cover_url: makeFallbackCoverDataUrl('Malgudi Days', 'R.K. Narayan', 'Sahitya', '823.912 NAR', 3),
      call_number: '823.912 NAR',
      replacement_cost: 295.0,
      is_archived: false,
      created_at: '2026-02-10T10:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111105',
      isbn_13: '9788126711581',
      isbn_10: '8126711582',
      title: 'Godaan (गोदान)',
      authors: ['Munshi Premchand'],
      publisher: 'Rajkamal Prakashan',
      pub_year: 1936,
      edition: 'Samagra Sanskaran',
      genres: ['Sahitya (Fiction)', 'Classics'],
      tags: ['hindi', 'upanyas', 'hori', 'gramin-bharat'],
      language: 'Hindi',
      format: 'Hardcover',
      synopsis:
        'Munshi Premchand ka kaljayi Hindi upanyas, jo kisan Hori ke sangharsh, maryada aur samajik yatharth ki marmik katha prastut karta hai.',
      cover_url: makeFallbackCoverDataUrl('Godaan', 'Munshi Premchand', 'Hindi Sahitya', '891.433 PRE', 4),
      call_number: '891.433 PRE',
      replacement_cost: 320.0,
      is_archived: false,
      created_at: '2026-03-04T14:20:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111106',
      isbn_13: '9780143031031',
      isbn_10: '0143031031',
      title: 'The Discovery of India',
      authors: ['Jawaharlal Nehru'],
      publisher: 'Penguin India',
      pub_year: 1946,
      edition: 'Centenary Edition',
      genres: ['Itihas (History)', 'Darshan (Philosophy)'],
      tags: ['bharat', 'civilization', 'heritage', 'history'],
      language: 'English',
      format: 'Hardcover',
      synopsis:
        'Written during imprisonment at Ahmednagar Fort, exploring India’s philosophical traditions, cultural synthesis, and historical continuity.',
      cover_url: makeFallbackCoverDataUrl('The Discovery of India', 'Jawaharlal Nehru', 'Itihas', '954 NEH', 5),
      call_number: '954 NEH',
      replacement_cost: 599.0,
      is_archived: false,
      created_at: '2026-03-20T09:45:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111107',
      isbn_13: '9788171673407',
      isbn_10: '8171673406',
      title: 'Gitanjali (गीतांजलि)',
      authors: ['Rabindranath Tagore'],
      publisher: 'Rupa Publications',
      pub_year: 1912,
      edition: 'Nobel Edition',
      genres: ['Kavya (Poetry)', 'Darshan (Philosophy)'],
      tags: ['bengali', 'nobel-prize', 'santiniketan', 'songs'],
      language: 'Bengali',
      format: 'Paperback',
      synopsis:
        'Song offerings of devotion, nature, and inner freedom by Gurudev Rabindranath Tagore, winner of the 1913 Nobel Prize in Literature.',
      cover_url: makeFallbackCoverDataUrl('Gitanjali', 'Rabindranath Tagore', 'Kavya', '891.441 TAG', 0),
      call_number: '891.441 TAG',
      replacement_cost: 250.0,
      is_archived: false,
      created_at: '2026-04-02T16:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111108',
      isbn_13: '9780140446036',
      isbn_10: '0140446036',
      title: 'The Arthashastra (अर्थशास्त्र)',
      authors: ['Kautilya', 'L.N. Rangarajan'],
      publisher: 'Penguin Classics India',
      pub_year: 1992,
      edition: 'Annotated Edition',
      genres: ['Arthashastra (Economics)', 'Darshan (Philosophy)'],
      tags: ['statecraft', 'sanskrit', 'governance', 'maurya'],
      language: 'Sanskrit',
      format: 'Paperback',
      synopsis:
        'Ancient Indian treatise on statecraft, public finance, law, diplomacy, and economic policy attributed to Acharya Kautilya (Chanakya).',
      cover_url: makeFallbackCoverDataUrl('The Arthashastra', 'Kautilya', 'Arthashastra', '320.5 KAU', 1),
      call_number: '320.5 KAU',
      replacement_cost: 499.0,
      is_archived: false,
      created_at: '2026-04-18T12:10:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111109',
      isbn_13: '9780262033848',
      isbn_10: '0262033844',
      title: 'Introduction to Algorithms',
      authors: ['Thomas H. Cormen', 'Charles E. Leiserson', 'Ronald L. Rivest', 'Clifford Stein'],
      publisher: 'MIT Press (Eastern Economy Edition)',
      pub_year: 2009,
      edition: '3rd Edition',
      genres: ['Computer Science', 'Ganit (Mathematics)'],
      tags: ['algorithms', 'data-structures', 'graph-theory'],
      language: 'English',
      format: 'Reference',
      synopsis:
        'Rigorous reference text covering sorting, dynamic programming, graph algorithms, NP-completeness, and amortized analysis.',
      cover_url: makeFallbackCoverDataUrl('Introduction to Algorithms', 'Cormen et al.', 'Tantragyan', '005.1 COR', 2),
      call_number: '005.1 COR',
      replacement_cost: 950.0,
      is_archived: false,
      created_at: '2026-05-05T10:00:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111110',
      isbn_13: '9780143417248',
      isbn_10: '014341724X',
      title: 'Train to Pakistan',
      authors: ['Khushwant Singh'],
      publisher: 'Penguin Books India',
      pub_year: 1956,
      edition: 'Golden Jubilee Edition',
      genres: ['Sahitya (Fiction)', 'Itihas (History)'],
      tags: ['punjab', '1947', 'historical-fiction'],
      language: 'English',
      format: 'Audiobook',
      synopsis:
        'Set in the quiet border village of Mano Majra in 1947, exploring human courage and compassion amidst the Partition.',
      cover_url: makeFallbackCoverDataUrl('Train to Pakistan', 'Khushwant Singh', 'Itihas Katha', '823.914 SIN', 3),
      call_number: '823.914 SIN',
      replacement_cost: 340.0,
      is_archived: false,
      created_at: '2026-06-12T13:30:00.000Z',
    },
    {
      id: '11111111-1111-4111-8111-111111111111',
      isbn_13: '9788183220057',
      isbn_10: '8183220053',
      title: 'Chanakya Neeti (चाणक्य नीति)',
      authors: ['Acharya Chanakya'],
      publisher: 'Diamond Pocket Books',
      pub_year: 2005,
      edition: 'Bilingual Sanskrit-Hindi',
      genres: ['Darshan (Philosophy)', 'Niti Shastra'],
      tags: ['wisdom', 'ethics', 'leadership', 'hindi'],
      language: 'Hindi',
      format: 'Hardcover',
      synopsis:
        'Aphorisms on practical wisdom, disciplined conduct, governance, and ethical decision-making with Sanskrit shlokas and Hindi commentary.',
      cover_url: makeFallbackCoverDataUrl('Chanakya Neeti', 'Acharya Chanakya', 'Niti Shastra', '181.4 CHA', 4),
      call_number: '181.4 CHA',
      replacement_cost: 275.0,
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
      replacement_cost: 550.0,
      is_archived: false,
      created_at: '2026-08-19T11:00:00.000Z',
    },
  ];

  const copies: LibraryDatabase['copies'] = [
    { id: 'c1111111-1111-4111-8111-111111111001', copy_code: 'PRATI-1001', book_id: '11111111-1111-4111-8111-111111111101', barcode: '9780134685991-01', shelf_location: 'Manzil 2 · Tantragyan Kaksh · A3', condition: 'Good', status: 'Available', acquired_at: '2026-01-12', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111002', copy_code: 'PRATI-1002', book_id: '11111111-1111-4111-8111-111111111101', barcode: '9780134685991-02', shelf_location: 'Manzil 2 · Tantragyan Kaksh · A3', condition: 'New', status: 'CheckedOut', acquired_at: '2026-02-05', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111003', copy_code: 'PRATI-1003', book_id: '11111111-1111-4111-8111-111111111102', barcode: '9781449373320-01', shelf_location: 'Manzil 2 · Tantragyan Kaksh · B1', condition: 'Good', status: 'CheckedOut', acquired_at: '2026-01-15', notes: 'Adhik maang wali pustak' },
    { id: 'c1111111-1111-4111-8111-111111111004', copy_code: 'PRATI-1004', book_id: '11111111-1111-4111-8111-111111111102', barcode: '9781449373320-02', shelf_location: 'Manzil 2 · Tantragyan Kaksh · B1', condition: 'Fair', status: 'Reserved', acquired_at: '2026-01-15', notes: 'Granthpal patal par surakshit' },
    { id: 'c1111111-1111-4111-8111-111111111005', copy_code: 'PRATI-1005', book_id: '11111111-1111-4111-8111-111111111103', barcode: '9788173711466-01', shelf_location: 'Manzil 1 · Jeevani Khand · C4', condition: 'Good', status: 'CheckedOut', acquired_at: '2026-02-02', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111006', copy_code: 'PRATI-1006', book_id: '11111111-1111-4111-8111-111111111103', barcode: '9788173711466-02', shelf_location: 'Manzil 1 · Jeevani Khand · C4', condition: 'New', status: 'Available', acquired_at: '2026-03-01', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111007', copy_code: 'PRATI-1007', book_id: '11111111-1111-4111-8111-111111111104', barcode: '9788185986173-01', shelf_location: 'Manzil 1 · Bharatiya Sahitya · D2', condition: 'Good', status: 'Available', acquired_at: '2026-02-12', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111008', copy_code: 'PRATI-1008', book_id: '11111111-1111-4111-8111-111111111105', barcode: '9788126711581-01', shelf_location: 'Manzil 1 · Hindi Sahitya · A8', condition: 'Good', status: 'Available', acquired_at: '2026-03-05', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111009', copy_code: 'PRATI-1009', book_id: '11111111-1111-4111-8111-111111111106', barcode: '9780143031031-01', shelf_location: 'Manzil 3 · Itihas Vibhag · H2', condition: 'New', status: 'CheckedOut', acquired_at: '2026-03-21', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111010', copy_code: 'PRATI-1010', book_id: '11111111-1111-4111-8111-111111111106', barcode: '9780143031031-02', shelf_location: 'Manzil 3 · Itihas Vibhag · H2', condition: 'Damaged', status: 'Maintenance', acquired_at: '2026-03-21', notes: 'Jild marammat chal rahi hai' },
    { id: 'c1111111-1111-4111-8111-111111111011', copy_code: 'PRATI-1011', book_id: '11111111-1111-4111-8111-111111111107', barcode: '9788171673407-01', shelf_location: 'Manzil 1 · Kavya Sangrah · C6', condition: 'Good', status: 'Available', acquired_at: '2026-04-03', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111012', copy_code: 'PRATI-1012', book_id: '11111111-1111-4111-8111-111111111108', barcode: '9780140446036-01', shelf_location: 'Manzil 3 · Darshan Khand · P1', condition: 'Good', status: 'Available', acquired_at: '2026-04-19', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111013', copy_code: 'PRATI-1013', book_id: '11111111-1111-4111-8111-111111111109', barcode: '9780262033848-01', shelf_location: 'Manzil 2 · Sandarbh Patal · R1', condition: 'New', status: 'Available', acquired_at: '2026-05-06', notes: 'Pathan kaksh prati' },
    { id: 'c1111111-1111-4111-8111-111111111014', copy_code: 'PRATI-1014', book_id: '11111111-1111-4111-8111-111111111110', barcode: '9780143417248-01', shelf_location: 'Digital Sangrah · Shravya-04', condition: 'New', status: 'Available', acquired_at: '2026-06-14', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111015', copy_code: 'PRATI-1015', book_id: '11111111-1111-4111-8111-111111111111', barcode: '9788183220057-01', shelf_location: 'Manzil 3 · Niti Khand · W3', condition: 'New', status: 'Available', acquired_at: '2026-07-02', notes: '' },
    { id: 'c1111111-1111-4111-8111-111111111016', copy_code: 'PRATI-1016', book_id: '11111111-1111-4111-8111-111111111112', barcode: '9781593279509-01', shelf_location: 'Digital Sangrah · E-Pustak-12', condition: 'New', status: 'Available', acquired_at: '2026-08-20', notes: '' },
  ];

  const members: LibraryDatabase['members'] = [
    { id: DEMO_USER_IDS.admin, member_code: 'SADASYA-001', full_name: 'Arundhati Deshmukh', email: 'arundhati@nalanda.in', phone: '+91-98201-10101', github_username: 'arundhati-admin', role: 'admin', status: 'Active', max_loans_override: 10, notify_email: true, joined_at: '2026-01-01T00:00:00.000Z' },
    { id: DEMO_USER_IDS.librarian, member_code: 'SADASYA-002', full_name: 'Raghavendra Kulkarni', email: 'raghav@nalanda.in', phone: '+91-98201-10102', github_username: 'raghav-granthpal', role: 'librarian', status: 'Active', max_loans_override: 8, notify_email: true, joined_at: '2026-01-05T00:00:00.000Z' },
    { id: DEMO_USER_IDS.ananya, member_code: 'SADASYA-003', full_name: 'Ananya Iyer', email: 'ananya@nalanda.in', phone: '+91-98201-10103', github_username: 'ananya-pathak', role: 'patron', status: 'Active', max_loans_override: null, notify_email: true, joined_at: '2026-02-11T00:00:00.000Z' },
    { id: DEMO_USER_IDS.vikram, member_code: 'SADASYA-004', full_name: 'Vikramaditya Rao', email: 'vikram@nalanda.in', phone: '+91-98201-10104', github_username: 'vikram-pathak', role: 'patron', status: 'Active', max_loans_override: null, notify_email: true, joined_at: '2026-03-19T00:00:00.000Z' },
    { id: DEMO_USER_IDS.meera, member_code: 'SADASYA-005', full_name: 'Meera Chatterjee', email: 'meera@nalanda.in', phone: '+91-98201-10105', github_username: 'meera-lekhika', role: 'patron', status: 'Active', max_loans_override: null, notify_email: true, joined_at: '2026-04-22T00:00:00.000Z' },
    { id: DEMO_USER_IDS.kabir, member_code: 'SADASYA-006', full_name: 'Kabir Malhotra', email: 'kabir@nalanda.in', phone: '+91-98201-10106', github_username: 'kabir-sadasya', role: 'patron', status: 'Suspended', max_loans_override: null, notify_email: false, joined_at: '2026-01-28T00:00:00.000Z' },
  ];

  const loans: LibraryDatabase['loans'] = [
    { id: '22222222-2222-4222-8222-222222222201', copy_id: 'c1111111-1111-4111-8111-111111111002', book_id: '11111111-1111-4111-8111-111111111101', member_id: DEMO_USER_IDS.ananya, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -10), due_date: addDays(today, 4), returned_date: null, renewal_count: 0, status: 'Active', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222202', copy_id: 'c1111111-1111-4111-8111-111111111003', book_id: '11111111-1111-4111-8111-111111111102', member_id: DEMO_USER_IDS.vikram, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -11), due_date: addDays(today, 2), returned_date: null, renewal_count: 1, status: 'Active', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222203', copy_id: 'c1111111-1111-4111-8111-111111111005', book_id: '11111111-1111-4111-8111-111111111103', member_id: DEMO_USER_IDS.meera, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -24), due_date: addDays(today, -10), returned_date: null, renewal_count: 0, status: 'Overdue', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222204', copy_id: 'c1111111-1111-4111-8111-111111111009', book_id: '11111111-1111-4111-8111-111111111106', member_id: DEMO_USER_IDS.ananya, issued_by: DEMO_USER_IDS.admin, checkout_date: addDays(today, -7), due_date: addDays(today, 7), returned_date: null, renewal_count: 0, status: 'Active', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222205', copy_id: 'c1111111-1111-4111-8111-111111111001', book_id: '11111111-1111-4111-8111-111111111101', member_id: DEMO_USER_IDS.vikram, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -60), due_date: addDays(today, -46), returned_date: addDays(today, -48), renewal_count: 0, status: 'Returned', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222206', copy_id: 'c1111111-1111-4111-8111-111111111007', book_id: '11111111-1111-4111-8111-111111111104', member_id: DEMO_USER_IDS.ananya, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -45), due_date: addDays(today, -31), returned_date: addDays(today, -33), renewal_count: 0, status: 'Returned', request_notes: '' },
    { id: '22222222-2222-4222-8222-222222222207', copy_id: 'c1111111-1111-4111-8111-111111111012', book_id: '11111111-1111-4111-8111-111111111108', member_id: DEMO_USER_IDS.kabir, issued_by: DEMO_USER_IDS.librarian, checkout_date: addDays(today, -90), due_date: addDays(today, -76), returned_date: addDays(today, -66), renewal_count: 0, status: 'Returned', request_notes: '' },
  ];

  const reservations: LibraryDatabase['reservations'] = [
    {
      id: '33333333-3333-4333-8333-333333333301',
      book_id: '11111111-1111-4111-8111-111111111102',
      member_id: DEMO_USER_IDS.ananya,
      assigned_copy_id: 'c1111111-1111-4111-8111-111111111004',
      requested_at: new Date(Date.now() - 2 * 86_400_000).toISOString(),
      expires_at: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      status: 'ReadyForPickup',
    },
    {
      id: '33333333-3333-4333-8333-333333333302',
      book_id: '11111111-1111-4111-8111-111111111102',
      member_id: DEMO_USER_IDS.meera,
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
      member_id: DEMO_USER_IDS.meera,
      amount: 45,
      paid_amount: 0,
      currency: 'INR',
      status: 'Unpaid',
      assessed_at: referenceNowIso,
      settled_at: null,
      settled_by: null,
      notes: 'Vilambit shulk (10 din vilamb, 1 din chhoot)',
    },
    {
      id: '44444444-4444-4444-8444-444444444402',
      loan_id: '22222222-2222-4222-8222-222222222207',
      member_id: DEMO_USER_IDS.kabir,
      amount: 45,
      paid_amount: 45,
      currency: 'INR',
      status: 'Paid',
      assessed_at: new Date(Date.now() - 65 * 86_400_000).toISOString(),
      settled_at: new Date(Date.now() - 64 * 86_400_000).toISOString(),
      settled_by: DEMO_USER_IDS.librarian,
      notes: 'Granthpal patal par poora bhugtan.',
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
      { id: '55555555-5555-4555-8555-555555555501', member_id: DEMO_USER_IDS.ananya, book_id: '11111111-1111-4111-8111-111111111101', created_at: referenceNowIso },
      { id: '55555555-5555-4555-8555-555555555502', member_id: DEMO_USER_IDS.ananya, book_id: '11111111-1111-4111-8111-111111111103', created_at: referenceNowIso },
    ],
    notifications: [
      {
        id: '66666666-6666-4666-8666-666666666601',
        member_id: DEMO_USER_IDS.ananya,
        type: 'hold_ready',
        title: 'Aarakshit Pustak Taiyar Hai',
        message: 'Prati PRATI-1004 ("Designing Data-Intensive Applications") sangrah ke liye taiyar hai.',
        is_read: false,
        created_at: referenceNowIso,
      },
      {
        id: '66666666-6666-4666-8666-666666666602',
        member_id: DEMO_USER_IDS.meera,
        type: 'overdue',
        title: 'Vilambit Pustak Suchna',
        message: '"Wings of Fire" (PRATI-1005) 10 din vilambit hai. Kul shulk: INR 45.00.',
        is_read: false,
        created_at: referenceNowIso,
      },
    ],
    library_settings: {
      id: 1,
      library_name: 'Nalanda Granthalaya',
      library_tagline: 'Sarva-Janata Gyan Sangrah · GitHub + Supabase PostgreSQL',
      loan_period_days: 14,
      max_active_loans: 5,
      max_renewals: 2,
      grace_period_days: 1,
      daily_fine_rate: 5,
      max_fine_cap: 250,
      max_unpaid_fine_threshold: 100,
      hold_expiry_hours: 48,
      reminder_days_before_due: 2,
      currency: 'INR',
      updated_at: referenceNowIso,
    },
    audit_logs: [
      {
        id: 1,
        actor_id: DEMO_USER_IDS.admin,
        action: 'INSERT',
        entity_type: 'library_settings',
        entity_id: '1',
        payload: { new: { library_name: 'Nalanda Granthalaya' } },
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
