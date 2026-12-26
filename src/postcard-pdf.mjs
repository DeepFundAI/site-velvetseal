// Pure JS %PDF-1.4 vector printable A5 & 4x6 Postcard QR Keepsake Card generator.

import { generateQrMatrix } from './qr-matrix.mjs';
import { getTheme } from './themes.mjs';
import { formatUnlockMoment } from './time-lock.mjs';

export const CARD_SIZES = Object.freeze({
  a5: { id: 'a5', label: 'A5 Portrait (148 x 210 mm)', widthPt: 419.53, heightPt: 595.28 },
  'postcard-4x6': { id: 'postcard-4x6', label: '4 x 6 in Postcard', widthPt: 288, heightPt: 432 }
});

export const MAX_QR_SHARE_URL_LEN = 820;

// Conservative Standard-14 Type1 AFM character width tables (in em units, slightly buffered +2%).
const FONT_METRICS = Object.freeze({
  F1: {
    scale: 1.02,
    wideUpper: 'MW',
    medUpper: 'ABCDGHKNOQRUVXYZ',
    narrowUpper: 'EFJLPST',
    thinUpper: 'I',
    wideLower: 'mw',
    narrowLower: 'fijlrt',
    medLower: 's',
    wWideUpper: 0.92,
    wMedUpper: 0.72,
    wNarrowUpper: 0.59,
    wThinUpper: 0.34,
    wWideLower: 0.76,
    wStdLower: 0.49,
    wMedLower: 0.40,
    wNarrowLower: 0.30,
    wDigit: 0.50,
    wSpace: 0.25,
    wNarrowPunct: 0.27,
    wStdPunct: 0.50
  },
  F2: {
    scale: 1.02,
    wideUpper: 'MW',
    medUpper: 'ABCDGHKNOQRUVXYZ',
    narrowUpper: 'EFJLPST',
    thinUpper: 'I',
    wideLower: 'mw',
    narrowLower: 'fijlt',
    medLower: 'rs',
    wWideUpper: 0.98,
    wMedUpper: 0.75,
    wNarrowUpper: 0.64,
    wThinUpper: 0.39,
    wWideLower: 0.80,
    wStdLower: 0.53,
    wMedLower: 0.42,
    wNarrowLower: 0.32,
    wDigit: 0.50,
    wSpace: 0.25,
    wNarrowPunct: 0.30,
    wStdPunct: 0.52
  },
  F3: {
    scale: 1.02,
    wideUpper: 'MW',
    medUpper: 'ABCDGHKNOQRUVXYZ',
    narrowUpper: 'EFJLPST',
    thinUpper: 'I',
    wideLower: 'mw',
    narrowLower: 'fijlt',
    medLower: 'rs',
    wWideUpper: 0.84,
    wMedUpper: 0.67,
    wNarrowUpper: 0.58,
    wThinUpper: 0.34,
    wWideLower: 0.70,
    wStdLower: 0.48,
    wMedLower: 0.39,
    wNarrowLower: 0.28,
    wDigit: 0.50,
    wSpace: 0.25,
    wNarrowPunct: 0.28,
    wStdPunct: 0.50
  },
  F4: {
    scale: 1.02,
    wideUpper: 'MW',
    medUpper: 'ABCDGHKNOQRUVXYZ',
    narrowUpper: 'EFJLPST',
    thinUpper: 'I',
    wideLower: 'mw',
    narrowLower: 'fijlrt',
    medLower: 'cs',
    wWideUpper: 0.90,
    wMedUpper: 0.72,
    wNarrowUpper: 0.63,
    wThinUpper: 0.28,
    wWideLower: 0.79,
    wStdLower: 0.55,
    wMedLower: 0.50,
    wNarrowLower: 0.27,
    wDigit: 0.56,
    wSpace: 0.28,
    wNarrowPunct: 0.28,
    wStdPunct: 0.55
  }
});

export function toPdfAscii(str) {
  return String(str ?? '')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[\u00B7\u2022]/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function pdfEsc(str) {
  return toPdfAscii(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fmt(n) {
  return Number(n).toFixed(2);
}

export function estimateTextWidthPt(font, fontSize, text) {
  const m = FONT_METRICS[font] || FONT_METRICS.F1;
  const s = toPdfAscii(text);
  let em = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === ' ') em += m.wSpace;
    else if (ch >= '0' && ch <= '9') em += m.wDigit;
    else if (m.wideUpper.includes(ch)) em += m.wWideUpper;
    else if (m.thinUpper.includes(ch)) em += m.wThinUpper;
    else if (m.narrowUpper.includes(ch)) em += m.wNarrowUpper;
    else if (m.medUpper.includes(ch)) em += m.wMedUpper;
    else if (m.wideLower.includes(ch)) em += m.wWideLower;
    else if (m.narrowLower.includes(ch)) em += m.wNarrowLower;
    else if (m.medLower.includes(ch)) em += m.wMedLower;
    else if (ch >= 'a' && ch <= 'z') em += m.wStdLower;
    else if ('.,:;|\'!()/-'.includes(ch)) em += m.wNarrowPunct;
    else if (ch === '@' || ch === '&' || ch === '%') em += m.wWideUpper;
    else em += m.wStdPunct;
  }
  return em * fontSize * m.scale;
}

function truncateToMaxWidth(font, fontSize, text, maxWidth) {
  let clean = toPdfAscii(text);
  if (estimateTextWidthPt(font, fontSize, clean) <= maxWidth) return clean;
  const ell = '...';
  while (clean.length > 1 && estimateTextWidthPt(font, fontSize, `${clean}${ell}`) > maxWidth) {
    clean = clean.slice(0, -1).trimEnd();
  }
  return `${clean}${ell}`;
}

function wrapTextToWidth(font, fontSize, text, maxWidth, maxLines = 2) {
  const words = toPdfAscii(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (!cur || estimateTextWidthPt(font, fontSize, candidate) <= maxWidth) {
      cur = candidate;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) {
    lines.push(cur);
  }
  if (lines.length === maxLines) {
    const consumed = lines.join(' ').split(/\s+/).length;
    if (consumed < words.length) {
      lines[maxLines - 1] = truncateToMaxWidth(font, fontSize, `${lines[maxLines - 1]} ${words.slice(consumed).join(' ')}`, maxWidth);
    }
  }
  return lines;
}

function drawCirclePath(cx, cy, r) {
  const k = r * 0.55228475;
  return [
    `${fmt(cx + r)} ${fmt(cy)} m`,
    `${fmt(cx + r)} ${fmt(cy + k)} ${fmt(cx + k)} ${fmt(cy + r)} ${fmt(cx)} ${fmt(cy + r)} c`,
    `${fmt(cx - k)} ${fmt(cy + r)} ${fmt(cx - r)} ${fmt(cy + k)} ${fmt(cx - r)} ${fmt(cy)} c`,
    `${fmt(cx - r)} ${fmt(cy - k)} ${fmt(cx - k)} ${fmt(cy - r)} ${fmt(cx)} ${fmt(cy - r)} c`,
    `${fmt(cx + k)} ${fmt(cy - r)} ${fmt(cx + r)} ${fmt(cy - k)} ${fmt(cx + r)} ${fmt(cy)} c`
  ].join('\n');
}

function assembleSinglePagePdf(widthPt, heightPt, stream) {
  const objects = [];
  const addObj = (body) => { objects.push(body); return objects.length; };
  const fSerif = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>');
  const fSerifB = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');
  const fSerifI = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic >>');
  const fSans = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontRes = `<< /F1 ${fSerif} 0 R /F2 ${fSerifB} 0 R /F3 ${fSerifI} 0 R /F4 ${fSans} 0 R >>`;

  const byteLen = new TextEncoder().encode(stream).length;
  const contentId = addObj(`<< /Length ${byteLen} >>\nstream\n${stream}\nendstream`);
  const pagesObjNum = objects.length + 1;
  objects.push('');
  const pageId = addObj(
    `<< /Type /Page /Parent ${pagesObjNum} 0 R /MediaBox [0 0 ${fmt(widthPt)} ${fmt(heightPt)}] /Resources << /Font ${fontRes} >> /Contents ${contentId} 0 R >>`
  );
  objects[pagesObjNum - 1] = `<< /Type /Pages /Kids [${pageId} 0 R] /Count 1 >>`;
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesObjNum} 0 R >>`);

  const enc = new TextEncoder();
  const chunks = [];
  let offset = 0;
  const pushStr = (s) => {
    const bytes = enc.encode(s);
    chunks.push(bytes);
    offset += bytes.length;
  };
  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  const xref = [0];
  for (let i = 0; i < objects.length; i += 1) {
    xref.push(offset);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }
  const xrefStart = offset;
  pushStr(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i < xref.length; i += 1) {
    pushStr(`${String(xref[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const ch of chunks) { out.set(ch, pos); pos += ch.length; }
  return out;
}

export function buildPostcardPdf({
  size = 'a5',
  themeId = 'crimson-cream',
  recipient = 'Someone Special',
  sender = 'With Love',
  title = 'A Sealed Keepsake Letter',
  unlockAtMs = null,
  timeZone = 'UTC',
  shareUrl = 'https://seal.deepfundai.com/',
  previewWatermark = true
} = {}) {
  const spec = CARD_SIZES[size] || CARD_SIZES.a5;
  const theme = getTheme(themeId);
  const W = spec.widthPt;
  const H = spec.heightPt;
  const isSmall = size === 'postcard-4x6';
  const rawShareUrl = String(shareUrl || 'https://seal.deepfundai.com/');
  const qrFallbackToHome = rawShareUrl.length > MAX_QR_SHARE_URL_LEN;
  const qrEncodedUrl = qrFallbackToHome ? 'https://seal.deepfundai.com/' : rawShareUrl;
  const qr = generateQrMatrix(qrEncodedUrl);

  const [ar, ag, ab] = theme.pdfAccentRgb;
  const [pr, pg, pb] = theme.pdfPaperRgb;
  const cmds = [];

  // Warm paper background
  cmds.push(`${fmt(pr)} ${fmt(pg)} ${fmt(pb)} rg 0 0 ${fmt(W)} ${fmt(H)} re f`);

  // Corner print crop marks (6 pt inset)
  const cm = 10;
  const cOff = 14;
  cmds.push('0.45 0.45 0.45 RG 0.4 w');
  const corners = [[cOff, cOff], [W - cOff, cOff], [cOff, H - cOff], [W - cOff, H - cOff]];
  for (const [cx, cy] of corners) {
    const sx = cx < W / 2 ? -1 : 1;
    const sy = cy < H / 2 ? -1 : 1;
    cmds.push(`${fmt(cx)} ${fmt(cy)} m ${fmt(cx - sx * cm)} ${fmt(cy)} l S`);
    cmds.push(`${fmt(cx)} ${fmt(cy)} m ${fmt(cx)} ${fmt(cy - sy * cm)} l S`);
  }

  // Ornamental double frame
  const mOuter = isSmall ? 20 : 28;
  const mInner = mOuter + 5;
  const safePad = mInner + 12;
  const maxWidth = W - safePad * 2;
  cmds.push(`${fmt(ar)} ${fmt(ag)} ${fmt(ab)} RG 1.1 w ${fmt(mOuter)} ${fmt(mOuter)} ${fmt(W - mOuter * 2)} ${fmt(H - mOuter * 2)} re S`);
  cmds.push(`0.4 w ${fmt(mInner)} ${fmt(mInner)} ${fmt(W - mInner * 2)} ${fmt(H - mInner * 2)} re S`);

  // Wax seal vector medallion near top center
  const sealR = isSmall ? 18 : 24;
  const sealY = H - (isSmall ? 56 : 74);
  cmds.push(`${fmt(ar)} ${fmt(ag)} ${fmt(ab)} rg`);
  cmds.push(`${drawCirclePath(W / 2, sealY, sealR)} f`);
  cmds.push('1 1 1 RG 0.7 w');
  cmds.push(`${drawCirclePath(W / 2, sealY, sealR - 4)} S`);
  cmds.push(`BT /F2 ${isSmall ? 12 : 16} Tf 1 1 1 rg 1 0 0 1 ${fmt(W / 2 - (isSmall ? 4.35 : 5.8))} ${fmt(sealY - (isSmall ? 4 : 5.5))} Tm (V) Tj ET`);

  // Header & salutation with conservative AFM width centering & auto-shrink frame guard
  const drawCentered = (font, fontSize, y, text, rgb = '0.16 0.12 0.11 rg', minFontSize = 6) => {
    let clean = toPdfAscii(text).slice(0, 96);
    if (!clean) return;
    let usedSize = fontSize;
    let estWidth = estimateTextWidthPt(font, usedSize, clean);
    if (estWidth > maxWidth) {
      const scaled = Math.floor((fontSize * (maxWidth / estWidth)) * 4) / 4;
      usedSize = Math.max(minFontSize, scaled);
      estWidth = estimateTextWidthPt(font, usedSize, clean);
      if (estWidth > maxWidth) {
        clean = truncateToMaxWidth(font, usedSize, clean, maxWidth);
        estWidth = estimateTextWidthPt(font, usedSize, clean);
      }
    }
    const x = Math.max(safePad, Math.min((W - estWidth) / 2, W - safePad - estWidth));
    cmds.push(`BT /${font} ${fmt(usedSize)} Tf ${rgb} 1 0 0 1 ${fmt(x)} ${fmt(y)} Tm (${pdfEsc(clean)}) Tj ET`);
  };

  drawCentered('F4', isSmall ? 7.5 : 8.5, sealY - sealR - 18, 'A WAX-SEALED DIGITAL KEEPSAKE FOR', `${fmt(ar)} ${fmt(ag)} ${fmt(ab)} rg`, 6);
  drawCentered('F2', isSmall ? 17 : 22, sealY - sealR - (isSmall ? 38 : 44), recipient || 'Someone Special', '0.16 0.12 0.11 rg', isSmall ? 8.5 : 10);

  const titleFontSize = isSmall ? 10.5 : 12.5;
  const titleLines = wrapTextToWidth('F3', titleFontSize, title || 'A Sealed Keepsake Letter', maxWidth, 2);
  let curY = sealY - sealR - (isSmall ? 58 : 70);
  for (const line of titleLines) {
    drawCentered('F3', titleFontSize, curY, line, '0.28 0.23 0.22 rg', 7.5);
    curY -= isSmall ? 14 : 17;
  }

  // QR code block with crisp white quiet zone (>= 4 modules)
  const qrBoxSize = isSmall ? 132 : 186;
  const totalMods = qr.size + 8; // 4-module quiet zone on every side
  const modPt = qrBoxSize / totalMods;
  const qrX = (W - qrBoxSize) / 2;
  const qrY = isSmall ? 96 : 148;

  cmds.push(`1 1 1 rg ${fmt(qrX)} ${fmt(qrY)} ${fmt(qrBoxSize)} ${fmt(qrBoxSize)} re f`);
  cmds.push(`${fmt(ar)} ${fmt(ag)} ${fmt(ab)} RG 0.5 w ${fmt(qrX)} ${fmt(qrY)} ${fmt(qrBoxSize)} ${fmt(qrBoxSize)} re S`);
  cmds.push('0 0 0 rg');
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        const mx = qrX + (c + 4) * modPt;
        const my = qrY + qrBoxSize - (r + 5) * modPt;
        cmds.push(`${fmt(mx)} ${fmt(my)} ${fmt(modPt + 0.08)} ${fmt(modPt + 0.08)} re f`);
      }
    }
  }

  // Instructions, unlock moment & sender signature
  drawCentered('F4', isSmall ? 8 : 9, qrY - 16, 'Scan with your phone camera to break the wax seal', '0.22 0.19 0.18 rg', 6);
  const unlockText = unlockAtMs ? `Unlocks: ${formatUnlockMoment(unlockAtMs, timeZone)}` : 'Ready to unseal anytime';
  drawCentered('F3', isSmall ? 8 : 9.5, qrY - 31, unlockText, `${fmt(ar)} ${fmt(ag)} ${fmt(ab)} rg`, 6.5);
  drawCentered('F1', isSmall ? 10 : 12, qrY - (isSmall ? 50 : 62), `From ${sender || 'With Love'}`, '0.16 0.12 0.11 rg', 7.5);

  if (previewWatermark) {
    drawCentered('F4', 7, mInner + 9, 'Crafted with VelvetSeal | seal.deepfundai.com (Free Preview Card)', '0.52 0.48 0.46 rg', 5.5);
  } else {
    drawCentered('F4', 7, mInner + 9, 'VelvetSeal Keepsake Edition', '0.55 0.52 0.50 rg', 5.5);
  }

  return {
    bytes: assembleSinglePagePdf(W, H, cmds.join('\n')),
    widthPt: W,
    heightPt: H,
    qrVersion: qr.version,
    qrSize: qr.size,
    qrFallbackToHome,
    qrEncodedUrl
  };
}
