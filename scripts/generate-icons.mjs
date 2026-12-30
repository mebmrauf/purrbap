import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function hex(s) {
  return [
    parseInt(s.slice(1, 3), 16),
    parseInt(s.slice(3, 5), 16),
    parseInt(s.slice(5, 7), 16)
  ];
}

function blend(buf, idx, r, g, b, a) {
  const srcA = a / 255;
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA === 0) return;
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
  const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
  return !(hasNeg && hasPos);
}

function inRoundedRect(x, y, cx, cy, hw, hh, r) {
  const dx = Math.max(Math.abs(x - cx) - (hw - r), 0);
  const dy = Math.max(Math.abs(y - cy) - (hh - r), 0);
  return dx * dx + dy * dy <= r * r;
}

function inEllipse(x, y, cx, cy, rx, ry) {
  const dx = (x - cx) / rx;
  const dy = (y - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

const C = {
  bg: hex('#2C2623'),
  cream: hex('#FAF3E7'),
  ginger: hex('#E78A3E'),
  charcoal: hex('#3A332F'),
  pink: hex('#E88EA0'),
  glasses: hex('#5B4A3E'),
  lens: hex('#DDEFE2'),
  pupil: hex('#2D3A30'),
  bow: hex('#E57A8E'),
  outline: hex('#3B2F28')
};

function renderIcon(size) {
  const ss = 4; // 4x supersampling for crisp anti-aliasing
  const rgba = Buffer.alloc(size * size * 4);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let accR = 0, accG = 0, accB = 0, accA = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const u = (px + (sx + 0.5) / ss) / size;
          const v = (py + (sy + 0.5) / ss) / size;

          const tmp = [0, 0, 0, 0];
          const put = (col, a = 255) => blend(tmp, 0, col[0], col[1], col[2], a);

          // Rounded warm dark badge
          if (inRoundedRect(u, v, 0.5, 0.5, 0.46, 0.46, 0.22)) {
            put(C.bg);
          } else {
            accA += 0;
            continue;
          }

          // Ears
          const leftEar = inTriangle(u, v, 0.20, 0.48, 0.24, 0.17, 0.43, 0.34);
          const rightEar = inTriangle(u, v, 0.80, 0.48, 0.76, 0.17, 0.57, 0.34);
          if (leftEar) {
            put(C.ginger);
            if (inTriangle(u, v, 0.25, 0.40, 0.27, 0.24, 0.37, 0.33)) {
              put(C.pink, 210);
            }
          }
          if (rightEar) {
            put(C.charcoal);
            if (inTriangle(u, v, 0.75, 0.40, 0.73, 0.24, 0.63, 0.33)) {
              put(C.pink, 190);
            }
          }

          // Head
          if (inEllipse(u, v, 0.5, 0.56, 0.32, 0.27)) {
            put(C.cream);
            // Ginger calico patch (left)
            if (inEllipse(u, v, 0.29, 0.41, 0.19, 0.17)) {
              put(C.ginger);
            }
            // Charcoal calico patch (right)
            if (inEllipse(u, v, 0.71, 0.42, 0.18, 0.16)) {
              put(C.charcoal);
            }
            // Cheeks
            if (inEllipse(u, v, 0.30, 0.63, 0.055, 0.032)) put(C.pink, 115);
            if (inEllipse(u, v, 0.70, 0.63, 0.055, 0.032)) put(C.pink, 115);
          }

          // Round glasses
          const lDist = Math.hypot(u - 0.38, v - 0.54);
          const rDist = Math.hypot(u - 0.62, v - 0.54);
          if (lDist < 0.095) {
            put(C.lens, 165);
          }
          if (rDist < 0.095) {
            put(C.lens, 165);
          }
          // Pupils
          if (inEllipse(u, v, 0.38, 0.545, 0.038, 0.044)) put(C.pupil);
          if (inEllipse(u, v, 0.62, 0.545, 0.038, 0.044)) put(C.pupil);
          // Eye highlights
          if (inEllipse(u, v, 0.365, 0.525, 0.015, 0.015)) put([255, 255, 255]);
          if (inEllipse(u, v, 0.605, 0.525, 0.015, 0.015)) put([255, 255, 255]);
          // Glasses rims & bridge
          if ((lDist >= 0.092 && lDist <= 0.114) || (rDist >= 0.092 && rDist <= 0.114)) {
            put(C.glasses);
          }
          if (u >= 0.47 && u <= 0.53 && v >= 0.53 && v <= 0.555) {
            put(C.glasses);
          }

          // Nose
          if (inTriangle(u, v, 0.475, 0.625, 0.525, 0.625, 0.5, 0.655)) {
            put(C.pink);
          }

          // Tiny bow tie
          if (inTriangle(u, v, 0.39, 0.77, 0.39, 0.86, 0.50, 0.815)) put(C.bow);
          if (inTriangle(u, v, 0.61, 0.77, 0.61, 0.86, 0.50, 0.815)) put(C.bow);
          if (inEllipse(u, v, 0.50, 0.815, 0.032, 0.032)) put(hex('#D16377'));

          accR += tmp[0];
          accG += tmp[1];
          accB += tmp[2];
          accA += tmp[3];
        }
      }
      const n = ss * ss;
      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(accR / n);
      rgba[idx + 1] = Math.round(accG / n);
      rgba[idx + 2] = Math.round(accB / n);
      rgba[idx + 3] = Math.round(accA / n);
    }
  }

  return encodePng(size, size, rgba);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), renderIcon(size));
}
console.log('Generated PurrBap PNG icons (16, 32, 48, 128)');
