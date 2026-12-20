/**
 * OAIS Digital Preservation Helpers (#36 & #37):
 * - WebCrypto SHA-256 checksum computation
 * - Standards-compliant IETF RFC 8493 BagIt (.zip STORE) builder entirely offline in browser
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] ?? 0;
    crc = (CRC_TABLE[(crc ^ b) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Computes lowercase hexadecimal SHA-256 digest via WebCrypto API.
 */
export async function computeSha256Hex(data: Uint8Array | string): Promise<string> {
  const raw = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const copy = new Uint8Array(raw.length);
  copy.set(raw);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface BagItPayloadFile {
  relativePath: string; // relative inside data/, e.g. "metadata/record.json"
  content: Uint8Array | string;
}

/**
 * Builds an uncompressed standard ZIP archive containing an RFC 8493 BagIt package:
 * - bagit.txt
 * - bag-info.txt
 * - manifest-sha256.txt
 * - tagmanifest-sha256.txt
 * - data/<files>
 */
/**
 * Packs an array of arbitrary named entries into an uncompressed ZIP (STORE) archive.
 */
export function buildRawZipArchive(
  rawEntries: Array<{ name: string; content: Uint8Array | string }>
): Uint8Array {
  const encoder = new TextEncoder();
  const entries = rawEntries.map((item) => ({
    name: item.name.replace(/^\/+/, ''),
    bytes: typeof item.content === 'string' ? encoder.encode(item.content) : item.content,
  }));
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.bytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, entry.bytes.length, true);
    lv.setUint32(22, entry.bytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, entry.bytes.length, true);
    cv.setUint32(24, entry.bytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, entry.bytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + entry.bytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalZip = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalZip);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    result.set(part, cursor);
    cursor += part.length;
  }
  return result;
}

export async function buildBagItZipArchive(
  bagName: string,
  payloadFiles: BagItPayloadFile[],
  sourceOrg = 'Nalanda Open Community Library'
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const rootPrefix = bagName.replace(/[^a-zA-Z0-9_-]/g, '-');
  const entries: Array<{ name: string; content: Uint8Array }> = [];
  const manifestLines: string[] = [];
  let totalPayloadBytes = 0;

  for (const item of payloadFiles) {
    const bytes = typeof item.content === 'string' ? encoder.encode(item.content) : item.content;
    const cleanRel = item.relativePath.replace(/^\/+/, '');
    const dataPath = `data/${cleanRel}`;
    const sha = await computeSha256Hex(bytes);
    manifestLines.push(`${sha}  ${dataPath}`);
    totalPayloadBytes += bytes.length;
    entries.push({ name: `${rootPrefix}/${dataPath}`, content: bytes });
  }

  const bagitTxt = encoder.encode('BagIt-Version: 1.0\nTag-File-Character-Encoding: UTF-8\n');
  const bagInfoTxt = encoder.encode(
    `Source-Organization: ${sourceOrg}\n` +
      `Bagging-Date: ${new Date().toISOString().slice(0, 10)}\n` +
      `Payload-Oxum: ${totalPayloadBytes}.${payloadFiles.length}\n` +
      `Bag-Software-Agent: Nalanda-OAIS-BagIt/1.0\n`
  );
  const manifestTxt = encoder.encode(manifestLines.join('\n') + '\n');

  const tagFiles: Array<{ rel: string; bytes: Uint8Array }> = [
    { rel: 'bagit.txt', bytes: bagitTxt },
    { rel: 'bag-info.txt', bytes: bagInfoTxt },
    { rel: 'manifest-sha256.txt', bytes: manifestTxt },
  ];

  const tagManifestLines: string[] = [];
  for (const tf of tagFiles) {
    const sha = await computeSha256Hex(tf.bytes);
    tagManifestLines.push(`${sha}  ${tf.rel}`);
    entries.unshift({ name: `${rootPrefix}/${tf.rel}`, content: tf.bytes });
  }
  entries.splice(3, 0, {
    name: `${rootPrefix}/tagmanifest-sha256.txt`,
    content: encoder.encode(tagManifestLines.join('\n') + '\n'),
  });

  return buildRawZipArchive(entries);
}
