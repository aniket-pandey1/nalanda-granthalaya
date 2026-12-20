/**
 * Archival OCR, SMIL Media Overlays, WebVTT Oral Histories & IIIF Search Helpers
 * (#9 IIIF Content Search, #10 OHMS WebVTT, #12 Tesseract WASM + BiblioPage, #16 SMIL, #17 Print Page List)
 */

export interface WebVttCue {
  id: string;
  startSec: number;
  endSec: number;
  speaker?: string;
  text: string;
}

export interface SmilParSegment {
  id: string;
  textSrc: string;
  audioSrc: string;
  clipBeginSec: number;
  clipEndSec: number;
  excerpt: string;
}

export interface OcrWordBox {
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  w: number; // percentage 0..100
  h: number; // percentage 0..100
  text: string;
}

export interface OcrFolioPage {
  page: number;
  text: string;
  boxes: OcrWordBox[];
}

export function parseTimestampSec(raw: string): number {
  const clean = raw.trim().replace(/s$/i, '');
  if (/^\d+(\.\d+)?$/.test(clean)) {
    return Number.parseFloat(clean);
  }
  const parts = clean.split(':').map((p) => Number.parseFloat(p));
  if (parts.length === 3) {
    return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
  }
  if (parts.length === 2) {
    return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
  }
  return 0;
}

export function formatTimeMMSS(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Parses WebVTT transcript files for OHMS Oral History & Lecture Synchronization (#10).
 */
export function parseWebVttCues(vttContent: string): WebVttCue[] {
  const lines = vttContent.replace(/\r\n/g, '\n').split('\n');
  const cues: WebVttCue[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = (lines[i] ?? '').trim();
    if (!line || line.startsWith('WEBVTT') || line.startsWith('NOTE')) {
      i += 1;
      continue;
    }

    let id = String(cues.length + 1);
    let timingLine = line;
    if (!line.includes('-->')) {
      id = line;
      i += 1;
      timingLine = (lines[i] ?? '').trim();
    }

    if (timingLine.includes('-->')) {
      const [startStr, endStr] = timingLine.split('-->').map((s) => s.trim().split(/\s+/)[0] ?? '');
      i += 1;
      const bodyLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim() !== '') {
        bodyLines.push((lines[i] ?? '').trim());
        i += 1;
      }
      const fullText = bodyLines.join(' ').replace(/<\/?[^>]+>/g, '');
      const speakerMatch = fullText.match(/^([^:]{2,28}):\s+(.*)$/);
      cues.push({
        id,
        startSec: parseTimestampSec(startStr ?? '0'),
        endSec: parseTimestampSec(endStr ?? '0'),
        speaker: speakerMatch?.[1],
        text: speakerMatch?.[2] ?? fullText,
      });
    } else {
      i += 1;
    }
  }
  return cues;
}

/**
 * Parses EPUB 3 SMIL Media Overlay fragments binding text anchors with narration clips (#16).
 */
export function parseSmilMediaOverlays(smilXml: string): SmilParSegment[] {
  const segments: SmilParSegment[] = [];
  const parMatches = smilXml.match(/<par\b[\s\S]*?<\/par>/gi) ?? [];

  for (let idx = 0; idx < parMatches.length; idx++) {
    const block = parMatches[idx] ?? '';
    const textSrc = block.match(/<text\b[^>]*\bsrc="([^"]+)"/i)?.[1] ?? `#seg-${idx + 1}`;
    const audioTag = block.match(/<audio\b[^>]*>/i)?.[0] ?? '';
    const audioSrc = audioTag.match(/\bsrc="([^"]+)"/i)?.[1] ?? '';
    const clipBegin = parseTimestampSec(audioTag.match(/\bclipBegin="([^"]+)"/i)?.[1] ?? '0');
    const clipEnd = parseTimestampSec(audioTag.match(/\bclipEnd="([^"]+)"/i)?.[1] ?? '0');
    const id = block.match(/\bid="([^"]+)"/i)?.[1] ?? `par-${idx + 1}`;
    const excerpt = block.match(/data-excerpt="([^"]+)"/i)?.[1] ?? textSrc;

    segments.push({
      id,
      textSrc,
      audioSrc,
      clipBeginSec: clipBegin,
      clipEndSec: clipEnd > clipBegin ? clipEnd : clipBegin + 6,
      excerpt,
    });
  }
  return segments;
}

/**
 * Executes IIIF Content Search across OCR folio pages and returns matching bounding boxes (#9).
 */
export function searchOcrPages(
  pages: OcrFolioPage[],
  query: string
): Array<{ page: number; snippet: string; boxes: OcrWordBox[] }> {
  const clean = query.trim().toLowerCase();
  if (!clean) return [];
  const hits: Array<{ page: number; snippet: string; boxes: OcrWordBox[] }> = [];

  for (const page of pages) {
    const matchedBoxes = page.boxes.filter((b) => b.text.toLowerCase().includes(clean));
    if (matchedBoxes.length > 0 || page.text.toLowerCase().includes(clean)) {
      hits.push({
        page: page.page,
        snippet: page.text.slice(0, 180),
        boxes: matchedBoxes,
      });
    }
  }
  return hits;
}

/**
 * BiblioPage Historical OCR Catalog Reconciliation (#12):
 * Repairs common historical OCR degradations using verified catalog metadata dictionaries.
 */
export function reconcileOcrWithCatalog(
  rawOcrText: string,
  catalogTitlesAndAuthors: string[]
): {
  correctedText: string;
  corrections: Array<{ from: string; to: string }>;
} {
  let text = rawOcrText
    .replace(/\bfn\b/g, 'in')
    .replace(/\brn\b/g, 'm')
    .replace(/([A-Za-z])0([A-Za-z])/g, '$1o$2')
    .replace(/([A-Za-z])1([A-Za-z])/g, '$1l$2');

  const corrections: Array<{ from: string; to: string }> = [];
  const knownVocab = new Set<string>();
  for (const entry of catalogTitlesAndAuthors) {
    entry
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ''))
      .filter((w) => w.length >= 5)
      .forEach((w) => knownVocab.add(w));
  }

  const levenshtein = (a: string, b: string): number => {
    const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
      Array.from({ length: b.length + 1 }, () => 0)
    );
    for (let i = 0; i <= a.length; i++) dp[i]![0] = i;
    for (let j = 0; j <= b.length; j++) dp[0]![j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i]![j] = Math.min(
          (dp[i - 1]?.[j] ?? 0) + 1,
          (dp[i]?.[j - 1] ?? 0) + 1,
          (dp[i - 1]?.[j - 1] ?? 0) + cost
        );
      }
    }
    return dp[a.length]?.[b.length] ?? 99;
  };

  text = text.replace(/\b[A-Za-z]{5,}\b/g, (word) => {
    const lower = word.toLowerCase();
    for (const candidate of knownVocab) {
      const cLower = candidate.toLowerCase();
      if (lower === cLower) return word;
      if (Math.abs(lower.length - cLower.length) <= 1 && levenshtein(lower, cLower) === 1) {
        corrections.push({ from: word, to: candidate });
        return candidate;
      }
    }
    return word;
  });

  return { correctedText: text, corrections };
}

/**
 * Lazy browser WASM OCR runner loading Tesseract.js v5 on demand only when staff trigger OCR.
 */
export async function runBrowserTesseractOcr(
  imageFileOrUrl: File | string,
  langCode = 'eng',
  onProgress?: (pct: number) => void
): Promise<{ text: string; confidence: number }> {
  const win = window as unknown as {
    Tesseract?: {
      recognize: (
        img: File | string,
        lang: string,
        opts: { logger?: (m: { status: string; progress: number }) => void }
      ) => Promise<{ data: { text: string; confidence: number } }>;
    };
  };

  if (!win.Tesseract) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Could not load Tesseract WASM script (offline or blocked).'));
      document.head.appendChild(script);
    });
  }

  if (!win.Tesseract) {
    throw new Error('Tesseract OCR runtime unavailable in browser.');
  }

  const res = await win.Tesseract.recognize(imageFileOrUrl, langCode, {
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });

  return {
    text: res.data.text ?? '',
    confidence: Math.round(res.data.confidence ?? 0),
  };
}
