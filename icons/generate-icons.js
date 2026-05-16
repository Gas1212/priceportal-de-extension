/**
 * PricePortal DE — icons/generate-icons.js
 * Zero dependencies — Node.js built-in modules only.
 * Run: node icons/generate-icons.js
 * Generates: icons/16.png  icons/48.png  icons/128.png
 *
 * Design: Amazon orange rounded square + two white arrows (redirect/swap symbol)
 */
'use strict';
const zlib = require('zlib');
const fs   = require('fs');
const path = require('path');

// ── CRC32 ─────────────────────────────────────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf  = Buffer.alloc(4); lenBuf.writeUInt32BE(data.length);
  const crcIn   = Buffer.concat([typeBuf, data]);
  const crcBuf  = Buffer.alloc(4); crcBuf.writeUInt32BE(crc32(crcIn));
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function buildPNG(width, height, rgba) {
  const sig  = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = y * (1 + width * 4) + 1 + x * 4;
      raw[dst] = rgba[src]; raw[dst+1] = rgba[src+1];
      raw[dst+2] = rgba[src+2]; raw[dst+3] = rgba[src+3];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))]);
}

// ── Render: orange rounded square + two white horizontal arrows ────────────
function renderIcon(size) {
  const rgba = new Uint8Array(size * size * 4);
  const half = size / 2;
  const ss   = size >= 48 ? 4 : 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let R = 0, G = 0, B = 0, A = 0;

      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const nx = ((px + (sx + 0.5) / ss) - half) / (half * 0.88);
          const ny = ((py + (sy + 0.5) / ss) - half) / (half * 0.88);

          // Rounded square background (superellipse)
          const inBg = Math.pow(Math.abs(nx), 3.5) + Math.pow(Math.abs(ny), 3.5) < 1.0;
          if (!inBg) continue;

          // Arrow 1: top-left to top-right (→) at ny ≈ -0.22
          const arrowBar = Math.abs(ny + 0.22) < 0.10 && nx > -0.50 && nx < 0.35;
          const arrowHead1 = (ny + 0.22 + (nx - 0.35) * 1.1) > -0.10 &&
                             (ny + 0.22 - (nx - 0.35) * 1.1) > -0.10 &&
                              nx > 0.20 && nx < 0.55;

          // Arrow 2: bottom-right to bottom-left (←) at ny ≈ +0.22
          const arrowBar2 = Math.abs(ny - 0.22) < 0.10 && nx > -0.35 && nx < 0.50;
          const arrowHead2 = (ny - 0.22 + (nx + 0.35) * 1.1) < 0.10 &&
                             (ny - 0.22 - (nx + 0.35) * 1.1) < 0.10 &&
                              nx > -0.55 && nx < -0.20;

          if (arrowBar || arrowHead1 || arrowBar2 || arrowHead2) {
            R += 255; G += 255; B += 255;
          } else {
            R += 0xFF; G += 0x99; B += 0x00; // #FF9900 Amazon orange
          }
          A += 255;
        }
      }

      const n = ss * ss;
      const i = (py * size + px) * 4;
      rgba[i]   = Math.round(R / n); rgba[i+1] = Math.round(G / n);
      rgba[i+2] = Math.round(B / n); rgba[i+3] = Math.round(A / n);
    }
  }
  return rgba;
}

[16, 48, 128].forEach(size => {
  const rgba    = renderIcon(size);
  const png     = buildPNG(size, size, rgba);
  const outPath = path.join(__dirname, `${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`✓  icons/${size}.png  (${png.length} bytes)`);
});
console.log('\nDone — load the extension in chrome://extensions');
