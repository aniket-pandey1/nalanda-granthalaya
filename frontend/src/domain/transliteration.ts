/**
 * Algorithmic Indic & Cross-Script Phonetic Transliteration Engine (#30).
 * Supports Devanagari, Bengali, and Tamil script normalization to IAST/Latin
 * so search queries retrieve cross-script editions regardless of input script.
 */

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', ङ: 'n',
  च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ञ: 'n',
  ट: 't', ठ: 'th', ड: 'd', ढ: 'dh', ण: 'n',
  त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n',
  प: 'p', फ: 'ph', ब: 'b', भ: 'bh', म: 'm',
  य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh',
  ष: 'sh', स: 's', ह: 'h', ळ: 'l',
  क़: 'q', ख़: 'kh', ग़: 'gh', ज़: 'z', फ़: 'f',
};

const DEVANAGARI_VOWELS: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u',
  ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
};

const DEVANAGARI_MATRAS: Record<string, string> = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ः': 'h', 'ँ': 'n', '्': '',
};

const BENGALI_MAP: Record<string, string> = {
  অ: 'o', আ: 'a', ই: 'i', ঈ: 'i', উ: 'u', ঊ: 'u', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou',
  ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', চ: 'ch', ছ: 'chh', জ: 'j', ঝ: 'jh',
  ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n',
  প: 'p', ফ: 'ph', ব: 'b', ভ: 'bh', ম: 'm', য: 'j', র: 'r', ল: 'l', শ: 'sh', ষ: 'sh', স: 's', হ: 'h',
  য়: 'y', ড়: 'r', ঢ়: 'rh',
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
  'ং': 'ng', 'ঃ': 'h', 'ঁ': 'n', '্': '',
};

const TAMIL_MAP: Record<string, string> = {
  அ: 'a', ஆ: 'aa', இ: 'i', ஈ: 'i', உ: 'u', ஊ: 'u', எ: 'e', ஏ: 'e', ஐ: 'ai', ஒ: 'o', ஓ: 'o', ஔ: 'au',
  க: 'k', ங: 'ng', ச: 'ch', ஞ: 'nj', ட: 't', ண: 'n', த: 'th', ந: 'n', ப: 'p', ம: 'm',
  ய: 'y', ர: 'r', ல: 'l', வ: 'v', ழ: 'zh', ள: 'l', ற: 'r', ன: 'n', ஜ: 'j', ஷ: 'sh', ஸ: 's', ஹ: 'h',
  'ா': 'aa', 'ி': 'i', 'ீ': 'i', 'ு': 'u', 'ூ': 'u', 'ெ': 'e', 'ே': 'e', 'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'au',
  '்': '',
};

const PHONETIC_EQUIVALENTS: ReadonlyArray<[string, string[]]> = [
  ['ramayan', ['रामायण', 'राम', 'রামায়ণ', 'இராமாயணம்']],
  ['mahabharat', ['महाभारत', 'মহাভারত', 'மகாபாரதம்']],
  ['gitanjali', ['गीतांजलि', 'গীতাঞ্জলি']],
  ['arthashastra', ['अर्थशास्त्र', 'কৌটিল্য', 'कौटिल्य', 'अर्थशास्त्रम्']],
  ['kautilya', ['कौटिल्य', 'चाणक्य', 'chanakya', 'vishnugupta']],
  ['chanakya', ['चाणक्य', 'कौटिल्य', 'kautilya']],
  ['thirukkural', ['திருக்குறள்', 'तिरुकुरल', 'tirukkural']],
  ['nalanda', ['नालंदा', 'নালন্দা', 'நாளந்தா']],
  ['godan', ['गोदान', 'गबन']],
  ['panchatantra', ['पञ्चतन्त्र', 'पंचतंत्र', 'পঞ্চতন্ত্র']],
  ['constitution', ['संविधान', 'india']],
  ['malgudi', ['मालगुडी']],
  ['discovery', ['भारत एक खोज']],
];

function transliterateDevanagari(text: string): string {
  const chars = Array.from(text);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (!ch) continue;
    const next = chars[i + 1];
    if (ch in DEVANAGARI_CONSONANTS) {
      out += DEVANAGARI_CONSONANTS[ch];
      if (!next || (!(next in DEVANAGARI_MATRAS) && /[\u0900-\u097F]/.test(next))) {
        out += 'a';
      }
    } else if (ch in DEVANAGARI_VOWELS) {
      out += DEVANAGARI_VOWELS[ch];
    } else if (ch in DEVANAGARI_MATRAS) {
      out += DEVANAGARI_MATRAS[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

function transliterateSimpleScript(text: string, table: Record<string, string>, rangeRe: RegExp): string {
  const chars = Array.from(text);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (!ch) continue;
    if (ch in table) {
      out += table[ch];
      const next = chars[i + 1];
      const isConsonant = rangeRe.test(ch) && !/[া-ৌংঃঁ্ா-்]/.test(ch);
      if (isConsonant && (!next || (!/[া-ৌংঃঁ্ா-்]/.test(next) && rangeRe.test(next)))) {
        out += 'a';
      }
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Normalizes Indic Unicode (Devanagari / Bengali / Tamil) & accented IAST characters into ASCII phonetic Latin.
 */
export function transliterateIndicToLatin(input: string): string {
  let result = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/[\u0900-\u097F]/.test(result)) {
    result = transliterateDevanagari(result);
  }
  if (/[\u0980-\u09FF]/.test(result)) {
    result = transliterateSimpleScript(result, BENGALI_MAP, /[\u0980-\u09FF]/);
  }
  if (/[\u0B80-\u0BFF]/.test(result)) {
    result = transliterateSimpleScript(result, TAMIL_MAP, /[\u0B80-\u0BFF]/);
  }
  return result.toLowerCase().replace(/\s+/g, ' ').trim();
}

const PRECOMPUTED_PHONETIC_EQUIVALENTS: ReadonlyArray<{
  latinKey: string;
  variants: string[];
  romanizedVariants: string[];
}> = PHONETIC_EQUIVALENTS.map(([latinKey, variants]) => ({
  latinKey,
  variants,
  romanizedVariants: variants.map((v) => transliterateIndicToLatin(v)),
}));

/**
 * Expands a search string across Indic scripts & Roman phonetic equivalents so non-Latin queries
 * retrieve Latin/Romanized holdings and vice-versa.
 */
export function expandCrossScriptQueries(query: string): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const results = new Set<string>([trimmed]);
  const romanized = transliterateIndicToLatin(trimmed);
  if (romanized && romanized !== trimmed.toLowerCase()) {
    results.add(romanized);
    // Also add vowel-relaxed stem for short schwa differences ("ramayana" -> "ramayan")
    if (romanized.endsWith('a') && romanized.length > 4) {
      results.add(romanized.slice(0, -1));
    }
  }

  const lower = trimmed.toLowerCase();
  for (const entry of PRECOMPUTED_PHONETIC_EQUIVALENTS) {
    const hitsLatin = lower.includes(entry.latinKey) || romanized.includes(entry.latinKey);
    const hitsVariant =
      entry.variants.some((v) => trimmed.includes(v)) ||
      (romanized.length > 0 && entry.romanizedVariants.some((rv) => rv.includes(romanized)));
    if (hitsLatin || hitsVariant) {
      results.add(entry.latinKey);
      entry.variants.forEach((v) => results.add(v));
    }
  }

  return Array.from(results);
}
