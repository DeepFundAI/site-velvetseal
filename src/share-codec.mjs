// Zero-backend URL Fragment (#v1=...) compression codec & XSS-safe plain-text utilities.

import { THEME_IDS } from './themes.mjs';

export const FRAGMENT_PREFIX = '#v1=';
export const MAX_FRAGMENT_LENGTH = 8192;
export const MAX_DECOMPRESSED_BYTES = 16384;
export const MAX_FIELD_LEN = 120;
export const MAX_BODY_LEN = 3500;
const ALLOWED_AMBIENT = new Set(['off', 'music-box', 'fireplace', 'rain-piano']);

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizePlainText(value, maxLen = MAX_FIELD_LEN, preserveNewlines = false) {
  const raw = String(value ?? '').replace(/\r\n?/g, '\n');
  const cleaned = preserveNewlines
    ? raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    : raw.replace(/[\x00-\x1F\x7F\n]+/g, ' ');
  return cleaned.trim().slice(0, maxLen);
}

export function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9\-_]+$/.test(str)) {
    throw new Error('Invalid base64url characters');
  }
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function hashPasscode(passcode) {
  const clean = sanitizePlainText(passcode, 64, false);
  if (!clean) return '';
  const data = new TextEncoder().encode(`velvetseal:v1:${clean.toLowerCase()}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function pipeStreamBounded(stream, inputBytes, maxOutBytes) {
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const writeDone = writer.write(inputBytes).then(() => writer.close()).catch(() => {});
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxOutBytes) {
        await reader.cancel();
        throw new Error('Decompressed payload exceeds safety limit');
      }
      chunks.push(value);
    }
    await writeDone;
  } finally {
    try { reader.releaseLock(); } catch {}
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    out.set(ch, offset);
    offset += ch.byteLength;
  }
  return out;
}

async function deflateRawBytes(inputBytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    return await pipeStreamBounded(new CompressionStream('deflate-raw'), inputBytes, MAX_DECOMPRESSED_BYTES);
  } catch {
    return null;
  }
}

async function inflateRawBytes(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable');
  }
  return pipeStreamBounded(new DecompressionStream('deflate-raw'), compressedBytes, MAX_DECOMPRESSED_BYTES);
}

export async function encodeKeepsakeFragment(payload, { forceRaw = false } = {}) {
  const theme = THEME_IDS.includes(payload?.theme) ? payload.theme : 'crimson-cream';
  const ambient = ALLOWED_AMBIENT.has(payload?.ambient) ? payload.ambient : 'music-box';
  const compact = {
    v: 1,
    th: theme,
    am: ambient,
    to: sanitizePlainText(payload?.recipient || 'Someone Special', MAX_FIELD_LEN),
    fr: sanitizePlainText(payload?.sender || 'A Secret Admirer', MAX_FIELD_LEN),
    ti: sanitizePlainText(payload?.title || 'A Sealed Keepsake Letter', MAX_FIELD_LEN),
    bo: sanitizePlainText(payload?.body || '', MAX_BODY_LEN, true)
  };
  if (Number.isFinite(payload?.unlockAtMs) && payload.unlockAtMs > 0) {
    compact.ul = Math.floor(payload.unlockAtMs);
    compact.tz = sanitizePlainText(payload?.timeZone || 'UTC', 64);
  }
  if (payload?.passcode) {
    compact.ph = await hashPasscode(payload.passcode);
    const hint = sanitizePlainText(payload?.passcodeHint || '', 80);
    if (hint) compact.pt = hint;
  } else if (payload?.passcodeHash && /^[0-9a-f]{16}$/.test(payload.passcodeHash)) {
    compact.ph = payload.passcodeHash;
    const hint = sanitizePlainText(payload?.passcodeHint || '', 80);
    if (hint) compact.pt = hint;
  }

  const rawBytes = new TextEncoder().encode(JSON.stringify(compact));
  if (rawBytes.byteLength > MAX_DECOMPRESSED_BYTES) {
    throw new Error('Letter is too long for a zero-backend fragment link');
  }
  let mode = 'r';
  let chosen = rawBytes;
  if (!forceRaw) {
    const zipped = await deflateRawBytes(rawBytes);
    if (zipped && zipped.byteLength < rawBytes.byteLength) {
      mode = 'z';
      chosen = zipped;
    }
  }
  const fragment = `${FRAGMENT_PREFIX}${mode}.${toBase64Url(chosen)}`;
  if (fragment.length > MAX_FRAGMENT_LENGTH) {
    throw new Error('Encoded fragment exceeds URL safety budget');
  }
  return { fragment, mode, byteLength: chosen.byteLength, rawBytes: rawBytes.byteLength };
}

export async function decodeKeepsakeFragment(hashOrUrl) {
  const str = String(hashOrUrl || '').trim();
  const idx = str.indexOf(FRAGMENT_PREFIX);
  if (idx < 0) return { ok: false, error: 'Missing #v1= keepsake prefix' };
  const body = str.slice(idx);
  if (body.length > MAX_FRAGMENT_LENGTH) {
    return { ok: false, error: 'Fragment exceeds maximum allowed length' };
  }
  const rest = body.slice(FRAGMENT_PREFIX.length);
  const dot = rest.indexOf('.');
  if (dot !== 1) return { ok: false, error: 'Malformed keepsake encoding header' };
  const mode = rest[0];
  const b64 = rest.slice(2);
  if ((mode !== 'z' && mode !== 'r') || !b64) {
    return { ok: false, error: 'Unsupported keepsake encoding mode' };
  }
  try {
    const bytes = fromBase64Url(b64);
    if (bytes.byteLength > MAX_DECOMPRESSED_BYTES) {
      return { ok: false, error: 'Payload exceeds byte limit' };
    }
    const plainBytes = mode === 'z' ? await inflateRawBytes(bytes) : bytes;
    const parsed = JSON.parse(new TextDecoder().decode(plainBytes));
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) {
      return { ok: false, error: 'Invalid keepsake payload version' };
    }
    return {
      ok: true,
      mode,
      data: {
        theme: THEME_IDS.includes(parsed.th) ? parsed.th : 'crimson-cream',
        ambient: ALLOWED_AMBIENT.has(parsed.am) ? parsed.am : 'music-box',
        recipient: sanitizePlainText(parsed.to || 'Someone Special', MAX_FIELD_LEN),
        sender: sanitizePlainText(parsed.fr || 'Someone Who Cares', MAX_FIELD_LEN),
        title: sanitizePlainText(parsed.ti || 'A Sealed Keepsake Letter', MAX_FIELD_LEN),
        body: sanitizePlainText(parsed.bo || '', MAX_BODY_LEN, true),
        unlockAtMs: Number.isFinite(parsed.ul) && parsed.ul > 0 ? Math.floor(parsed.ul) : null,
        timeZone: sanitizePlainText(parsed.tz || 'UTC', 64),
        passcodeHash: typeof parsed.ph === 'string' && /^[0-9a-f]{16}$/.test(parsed.ph) ? parsed.ph : '',
        passcodeHint: sanitizePlainText(parsed.pt || '', 80)
      }
    };
  } catch (err) {
    return { ok: false, error: `Corrupt keepsake link: ${err?.message || 'decode failed'}` };
  }
}
