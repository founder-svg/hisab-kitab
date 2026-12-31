const OPTIONAL_DROP_COLLECTIONS = ['cashbook', 'bills', 'drive_files'];

function compactObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  Object.keys(obj).forEach((key) => {
    const val = obj[key];
    if (val === undefined || val === null || val === '') return;
    if (val === false && (key === 'is_deleted' || key === 'is_archived' || key === 'attachment_local_only')) {
      return;
    }
    if (key === 'opening_balance' && Number(val) === 0) return;
    if (key === 'credit_limit' && Number(val) === 0) return;
    out[key] = val;
  });
  return out;
}

/**
 * Removes empty/unused fields and empty legacy collections so the JSON payload
 * is as small as possible before gzip compression.
 */
export function compactDatabase(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {
    version: raw.version || 3,
    ...(raw.owner_key ? { owner_key: raw.owner_key } : {}),
    exported_at: raw.exported_at || new Date().toISOString(),
  };

  ['businesses', 'parties', 'transactions'].forEach((col) => {
    if (Array.isArray(raw[col])) {
      out[col] = raw[col].map(compactObject);
    }
  });

  OPTIONAL_DROP_COLLECTIONS.forEach((col) => {
    if (Array.isArray(raw[col]) && raw[col].length > 0) {
      out[col] = raw[col].map(compactObject);
    }
  });

  return out;
}

export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 2 : 1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * Compacts and compresses a database object into a `.json.gz` Blob using the
 * browser's native CompressionStream('gzip') (zero external dependencies).
 * Falls back to minified `.json` if CompressionStream is unavailable.
 */
export async function compressToGzipBlob(data) {
  const compact = compactDatabase(data);
  const json = JSON.stringify(compact);
  const rawBytes = new TextEncoder().encode(json).byteLength;

  if (typeof globalThis.CompressionStream === 'function') {
    try {
      const stream = new Blob([json]).stream().pipeThrough(new globalThis.CompressionStream('gzip'));
      const blob = await new Response(stream, {
        headers: { 'Content-Type': 'application/gzip' },
      }).blob();
      return {
        blob,
        ext: 'json.gz',
        mimeType: 'application/gzip',
        compressed: true,
        rawBytes,
        compressedBytes: blob.size,
      };
    } catch {
      // Fall through to minified JSON if gzip fails on a constrained runtime.
    }
  }

  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  return {
    blob,
    ext: 'json',
    mimeType: 'application/json',
    compressed: false,
    rawBytes,
    compressedBytes: blob.size,
  };
}

/**
 * Reads either a `.json.gz` (gzipped) or plain `.json` backup File/Blob
 * and returns the parsed database object.
 */
export async function decompressBackupFile(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const looksGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  const isGzName = /\.gz$/i.test(file?.name || '');

  let text;
  if (looksGzip || isGzName) {
    if (typeof globalThis.DecompressionStream !== 'function') {
      throw new Error('This browser does not support compressed .json.gz backups.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new globalThis.DecompressionStream('gzip'));
    text = await new Response(stream).text();
  } else {
    text = new TextDecoder().decode(bytes);
  }

  return JSON.parse(text);
}

export function isValidBackup(parsed) {
  return Boolean(
    parsed &&
      typeof parsed === 'object' &&
      ['businesses', 'parties', 'transactions', 'cashbook', 'bills'].some((key) =>
        Array.isArray(parsed[key])
      )
  );
}
