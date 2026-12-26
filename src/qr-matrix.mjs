// Pure JS ISO/IEC 18004 QR Code Matrix generator (Byte mode, EC Level L, Versions 1-20).

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

// [version, dataCodewords, ecPerBlock, g1Count, g1Data, g2Count, g2Data, alignCenters]
const VERSION_SPEC_L = [
  null,
  [1, 19, 7, 1, 19, 0, 0, []],
  [2, 34, 10, 1, 34, 0, 0, [6, 18]],
  [3, 55, 15, 1, 55, 0, 0, [6, 22]],
  [4, 80, 20, 1, 80, 0, 0, [6, 26]],
  [5, 108, 26, 1, 108, 0, 0, [6, 30]],
  [6, 136, 18, 2, 68, 0, 0, [6, 34]],
  [7, 156, 20, 2, 78, 0, 0, [6, 22, 38]],
  [8, 194, 24, 2, 97, 0, 0, [6, 24, 42]],
  [9, 232, 30, 2, 116, 0, 0, [6, 26, 46]],
  [10, 274, 18, 2, 68, 2, 69, [6, 28, 50]],
  [11, 324, 20, 4, 81, 0, 0, [6, 30, 54]],
  [12, 370, 24, 2, 92, 2, 93, [6, 32, 58]],
  [13, 428, 26, 4, 107, 0, 0, [6, 34, 62]],
  [14, 461, 30, 3, 115, 1, 116, [6, 26, 46, 66]],
  [15, 523, 22, 5, 87, 1, 88, [6, 26, 48, 70]],
  [16, 589, 24, 5, 98, 1, 99, [6, 26, 50, 74]],
  [17, 647, 28, 1, 107, 5, 108, [6, 30, 54, 78]],
  [18, 721, 30, 5, 120, 1, 121, [6, 30, 56, 82]],
  [19, 795, 28, 3, 113, 4, 114, [6, 30, 58, 86]],
  [20, 861, 28, 3, 107, 5, 108, [6, 34, 62, 90]]
];

function selectVersion(byteLen) {
  for (let v = 1; v < VERSION_SPEC_L.length; v += 1) {
    const capBytes = VERSION_SPEC_L[v][1];
    const headerBits = 4 + (v <= 9 ? 8 : 16);
    if (headerBits + byteLen * 8 <= capBytes * 8) return v;
  }
  throw new Error('QR payload exceeds Version 20 capacity (858 bytes)');
}

function buildCodewords(bytes, spec) {
  const [ver, dataCap, ecPerBlock, g1Count, g1Data, g2Count, g2Data] = spec;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, ver <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = dataCap * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data = new Uint8Array(dataCap);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | bits[i * 8 + j];
    data[i] = b;
  }
  const pads = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < dataCap; i += 1, p ^= 1) data[i] = pads[p];

  const blocks = [];
  let offset = 0;
  for (let i = 0; i < g1Count; i += 1) {
    const slice = data.subarray(offset, offset + g1Data);
    blocks.push({ d: slice, e: rsRemainder(slice, ecPerBlock) });
    offset += g1Data;
  }
  for (let i = 0; i < g2Count; i += 1) {
    const slice = data.subarray(offset, offset + g2Data);
    blocks.push({ d: slice, e: rsRemainder(slice, ecPerBlock) });
    offset += g2Data;
  }
  const out = [];
  const maxData = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxData; i += 1) {
    for (const blk of blocks) if (i < blk.d.length) out.push(blk.d[i]);
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const blk of blocks) out.push(blk.e[i]);
  }
  return out;
}

function formatBitsL(mask) {
  let d = (0b01 << 3) | mask; // EC level L = 01
  let r = d << 10;
  for (let i = 14; i >= 10; i -= 1) if ((r >>> i) & 1) r ^= 0x537 << (i - 10);
  return ((d << 10) | r) ^ 0x5412;
}

function versionBits(ver) {
  let r = ver << 12;
  for (let i = 17; i >= 12; i -= 1) if ((r >>> i) & 1) r ^= 0x1f25 << (i - 12);
  return (ver << 12) | r;
}

export function generateQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || 'https://seal.deepfundai.com/'));
  const ver = selectVersion(bytes.length);
  const spec = VERSION_SPEC_L[ver];
  const size = ver * 4 + 17;
  const codewords = buildCodewords(bytes, spec);

  const grid = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
  const setFunc = (r, c, v) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = v ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  const drawFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const dark =
          dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(tr + dr, tc + dc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }
  setFunc(size - 8, 8, 1); // dark module

  const centers = spec[7];
  for (const r of centers) {
    for (const c of centers) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) { setFunc(8, i, 0); setFunc(i, 8, 0); }
  }
  for (let i = 0; i < 8; i += 1) setFunc(8, size - 1 - i, 0);
  for (let i = 0; i < 7; i += 1) setFunc(size - 1 - i, 8, 0);
  setFunc(size - 8, 8, 1); // fixed dark module (4*V + 9, 8)

  if (ver >= 7) {
    const vb = versionBits(ver);
    for (let i = 0; i < 18; i += 1) {
      const bit = (vb >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits (mask 0: (r + c) % 2 === 0 chosen deterministically after evaluating 0..3)
  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0
  ];
  let best = null;
  let bestScore = Infinity;

  for (let m = 0; m < maskFns.length; m += 1) {
    const cand = grid.map((row) => row.slice());
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = ((right + 1) & 2) === 0;
      for (let step = 0; step < size; step += 1) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx += 1) {
          const c = right - dx;
          if (isFunc[r][c]) continue;
          const bit = bitIdx < totalBits ? (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1 : 0;
          bitIdx += 1;
          cand[r][c] = bit ^ (maskFns[m](r, c) ? 1 : 0);
        }
      }
    }
    const fmt = formatBitsL(m);
    for (let i = 0; i < 6; i += 1) cand[8][i] = (fmt >>> (14 - i)) & 1;
    cand[8][7] = (fmt >>> 8) & 1;
    cand[8][8] = (fmt >>> 7) & 1;
    cand[7][8] = (fmt >>> 6) & 1;
    for (let i = 0; i < 6; i += 1) cand[5 - i][8] = (fmt >>> (5 - i)) & 1;
    for (let i = 0; i < 8; i += 1) cand[8][size - 1 - i] = (fmt >>> i) & 1;
    for (let i = 0; i < 7; i += 1) cand[size - 1 - i][8] = (fmt >>> (14 - i)) & 1;

    let dark = 0;
    for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) dark += cand[r][c];
    const balancePenalty = Math.abs(dark * 2 - size * size);
    if (balancePenalty < bestScore) {
      bestScore = balancePenalty;
      best = cand;
    }
  }

  return { version: ver, size, modules: best };
}
