import { getSupabaseClient } from './supabaseClient.ts';

const MAX_COVER_BYTES = 150 * 1024; // 150 KB ceiling per SRS FR-05 & Section 6

export interface CompressedCoverResult {
  blob: Blob;
  mimeType: string;
  originalBytes: number;
  compressedBytes: number;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode selected image file.'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressCoverImage(file: File): Promise<CompressedCoverResult> {
  const img = await loadImageElement(file);
  let maxDimension = 640;
  let mimeType = 'image/webp';

  for (let pass = 0; pass < 4; pass++) {
    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of [0.82, 0.68, 0.54, 0.42]) {
      let blob = await canvasToBlob(canvas, mimeType, quality);
      if (!blob || blob.type !== mimeType) {
        mimeType = 'image/jpeg';
        blob = await canvasToBlob(canvas, mimeType, quality);
      }
      if (blob && blob.size <= MAX_COVER_BYTES) {
        return {
          blob,
          mimeType,
          originalBytes: file.size,
          compressedBytes: blob.size,
        };
      }
    }

    maxDimension = Math.round(maxDimension * 0.72);
  }

  throw new Error('Unable to compress image below 150 KB. Please choose a simpler cover image.');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to encode compressed image.'));
    reader.readAsDataURL(blob);
  });
}

async function compressAndUploadImage(
  file: File,
  bucket: 'book-covers' | 'copy-condition-photos',
  path: string,
  useSupabase: boolean
): Promise<{ url: string; originalBytes: number; compressedBytes: number }> {
  const compressed = await compressCoverImage(file);

  if (useSupabase) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error('Supabase client is not configured.');
    }
    const ext = compressed.mimeType === 'image/webp' ? 'webp' : 'jpg';
    const fullPath = `${path}.${ext}`;
    const { error } = await supabase.storage
      .from(bucket)
      .upload(fullPath, compressed.blob, {
        contentType: compressed.mimeType,
        upsert: true,
      });
    if (error) {
      throw new Error(`Storage upload failed: ${error.message}`);
    }
    const { data } = supabase.storage.from(bucket).getPublicUrl(fullPath);
    return {
      url: data.publicUrl,
      originalBytes: compressed.originalBytes,
      compressedBytes: compressed.compressedBytes,
    };
  }

  const dataUrl = await blobToDataUrl(compressed.blob);
  return {
    url: dataUrl,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
  };
}

export async function uploadBookCover(
  file: File,
  bookId: string,
  useSupabase: boolean
): Promise<{ url: string; originalBytes: number; compressedBytes: number }> {
  return compressAndUploadImage(file, 'book-covers', `covers/${bookId}-${Date.now()}`, useSupabase);
}

export async function uploadCopyConditionPhoto(
  file: File,
  copyId: string,
  useSupabase: boolean
): Promise<{ url: string; originalBytes: number; compressedBytes: number }> {
  return compressAndUploadImage(
    file,
    'copy-condition-photos',
    `conditions/${copyId}-${Date.now()}`,
    useSupabase
  );
}

const MAX_EBOOK_BYTES = 5 * 1024 * 1024;

/** Uploads an open-access PDF or EPUB file (<= 5 MB) to Supabase Storage or small sandbox data URL. */
export async function uploadDigitalBookFile(
  file: File,
  bookId: string,
  useSupabase: boolean
): Promise<{ url: string; bytes: number }> {
  const lower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
  const isEpub = file.type === 'application/epub+zip' || lower.endsWith('.epub');
  if (!isPdf && !isEpub) {
    throw new Error('Select a valid PDF (.pdf) or EPUB (.epub) file.');
  }
  if (file.size > MAX_EBOOK_BYTES) {
    throw new Error('Digital book file must be 5 MB or smaller.');
  }

  if (useSupabase) {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase client is not configured.');
    const ext = isPdf ? 'pdf' : 'epub';
    const contentType = isPdf ? 'application/pdf' : 'application/epub+zip';
    const path = `ebooks/${bookId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('book-files')
      .upload(path, file, { contentType, upsert: true });
    if (error) throw new Error(`Digital upload failed: ${error.message}`);
    const { data } = supabase.storage.from('book-files').getPublicUrl(path);
    return { url: data.publicUrl, bytes: file.size };
  }

  if (file.size > 512 * 1024) {
    throw new Error('Demo Sandbox stores uploads in browser storage (max 512 KB). Paste an external PDF/EPUB URL or switch to Supabase Live.');
  }

  const dataUrl = await blobToDataUrl(file);
  return { url: dataUrl, bytes: file.size };
}
