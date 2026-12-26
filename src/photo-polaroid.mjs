// Local Polaroid photo budget validator & browser Canvas WebP compressor (zero server upload).

export const MAX_PHOTOS = 5;
export const MAX_SINGLE_PHOTO_BYTES = 500 * 1024; // 500 KB per Polaroid
export const MAX_TOTAL_PHOTO_BYTES = 2.5 * 1024 * 1024; // 2.5 MB total bundle
export const ALLOWED_IMAGE_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif'
]);

export function validatePhotoBudget(items) {
  const list = Array.isArray(items) ? items : [];
  const errors = [];
  if (list.length > MAX_PHOTOS) {
    errors.push(`Maximum ${MAX_PHOTOS} Polaroid photos allowed (received ${list.length}).`);
  }
  let totalBytes = 0;
  for (let i = 0; i < list.length; i += 1) {
    const p = list[i] || {};
    const size = Number(p.bytes ?? p.size ?? 0);
    const mime = String(p.mime || p.type || 'image/webp').toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.includes(mime)) {
      errors.push(`Photo #${i + 1} has unsupported media type (${mime}).`);
    }
    if (!Number.isFinite(size) || size <= 0) {
      errors.push(`Photo #${i + 1} has invalid byte size.`);
    } else if (size > MAX_SINGLE_PHOTO_BYTES) {
      errors.push(`Photo #${i + 1} exceeds 500 KB limit (${Math.ceil(size / 1024)} KB).`);
    }
    totalBytes += Math.max(0, Number.isFinite(size) ? size : 0);
  }
  if (totalBytes > MAX_TOTAL_PHOTO_BYTES) {
    errors.push(`Total bundle exceeds 2.5 MB limit (${(totalBytes / (1024 * 1024)).toFixed(2)} MB).`);
  }
  return {
    ok: errors.length === 0,
    count: list.length,
    totalBytes,
    remainingBytes: Math.max(0, MAX_TOTAL_PHOTO_BYTES - totalBytes),
    remainingSlots: Math.max(0, MAX_PHOTOS - list.length),
    errors
  };
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

/**
 * Browser-only: compress an image File/Blob into a <=500KB WebP (or JPEG fallback) ObjectURL.
 */
export async function compressFileToPolaroid(file, { caption = '', maxDim = 1280 } = {}) {
  if (!file || !ALLOWED_IMAGE_TYPES.includes(String(file.type || '').toLowerCase())) {
    throw new Error('Please choose a JPEG, PNG, or WebP photo.');
  }
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = srcUrl;
    });
    let width = img.naturalWidth || img.width || 800;
    let height = img.naturalHeight || img.height || 800;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    let chosenBlob = null;
    let curW = width;
    let curH = height;

    for (let pass = 0; pass < 4; pass += 1) {
      canvas.width = curW;
      canvas.height = curH;
      ctx.clearRect(0, 0, curW, curH);
      ctx.drawImage(img, 0, 0, curW, curH);
      for (const q of [0.84, 0.72, 0.58, 0.45]) {
        const blob = (await canvasToBlob(canvas, 'image/webp', q)) || (await canvasToBlob(canvas, 'image/jpeg', q));
        if (blob) {
          chosenBlob = blob;
          if (blob.size <= MAX_SINGLE_PHOTO_BYTES) break;
        }
      }
      if (chosenBlob && chosenBlob.size <= MAX_SINGLE_PHOTO_BYTES) break;
      curW = Math.max(320, Math.round(curW * 0.76));
      curH = Math.max(320, Math.round(curH * 0.76));
    }

    if (!chosenBlob || chosenBlob.size > MAX_SINGLE_PHOTO_BYTES) {
      throw new Error('Photo still exceeded 500 KB after compression.');
    }
    const objectUrl = URL.createObjectURL(chosenBlob);
    const defaultCap = String(file.name || 'Memory').replace(/\.[^.]+$/, '').slice(0, 48);
    return {
      id: `pol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      objectUrl,
      bytes: chosenBlob.size,
      mime: chosenBlob.type || 'image/webp',
      width: canvas.width,
      height: canvas.height,
      caption: caption || defaultCap
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

/**
 * Browser-only: synthesize 3 warm editorial sample Polaroids purely in RAM via Canvas ObjectURL.
 */
export async function createSamplePolaroids() {
  const scenes = [
    { caption: 'Midnight sparklers · Dec 31', bg1: '#1c2541', bg2: '#3a506b', orb: '#f5d061', accent: '#f9e5a7' },
    { caption: 'Window seat coffee · Paris', bg1: '#5e2c33', bg2: '#a65a5e', orb: '#f3d7c3', accent: '#ffeede' },
    { caption: 'Autumn pine trail · Sunday', bg1: '#264234', bg2: '#557a62', orb: '#e8d8b0', accent: '#f4ecd8' }
  ];
  const out = [];
  for (let i = 0; i < scenes.length; i += 1) {
    const s = scenes[i];
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 480;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 480, 480);
    grad.addColorStop(0, s.bg1);
    grad.addColorStop(1, s.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 480);

    ctx.fillStyle = s.orb;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(320 - i * 45, 165, 58, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#0c0d10';
    ctx.beginPath();
    ctx.moveTo(0, 360);
    ctx.quadraticCurveTo(150, 275 + i * 18, 290, 345);
    ctx.quadraticCurveTo(395, 390, 480, 315);
    ctx.lineTo(480, 480);
    ctx.lineTo(0, 480);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.9;
    ctx.fillStyle = s.accent;
    for (let k = 0; k < 14; k += 1) {
      const sx = (k * 79 + i * 41) % 440 + 20;
      const sy = (k * 53 + i * 29) % 210 + 25;
      ctx.beginPath();
      ctx.arc(sx, sy, (k % 3) + 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const blob = (await canvasToBlob(c, 'image/webp', 0.82)) || (await canvasToBlob(c, 'image/png', 0.9));
    if (blob) {
      out.push({
        id: `sample_${i + 1}`,
        objectUrl: URL.createObjectURL(blob),
        bytes: blob.size,
        mime: blob.type || 'image/webp',
        width: 480,
        height: 480,
        caption: s.caption
      });
    }
  }
  return out;
}
