import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(root, 'build');
const publicDir = path.join(root, 'public');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const BG_TOP = [0x7f, 0x3b, 0xff];
const BG_BOTTOM = [0x60, 0x12, 0xf0];
const FG = [0xff, 0xff, 0xff];

function roundedRectInside(x, y) {
  const half = 0.48;
  const radius = 0.22;
  const dx = Math.abs(x - 0.5) - (half - radius);
  const dy = Math.abs(y - 0.5) - (half - radius);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  const outside = Math.hypot(ox, oy);
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - radius <= 0;
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

const RING_RADIUS = 0.245;
const RING_HALF = 0.03;
const HOUR_HAND = { ax: 0.5, ay: 0.5, bx: 0.5 - 0.145, by: 0.5 - 0.085, half: 0.04 };
const MINUTE_HAND = { ax: 0.5, ay: 0.5, bx: 0.5 + 0.15, by: 0.5 - 0.095, half: 0.031 };
const CENTER_RADIUS = 0.046;

function shade(x, y) {
  // returns null (transparent) or [r,g,b]
  if (!roundedRectInside(x, y)) return null;
  const d = Math.hypot(x - 0.5, y - 0.5);
  const onRing = Math.abs(d - RING_RADIUS) <= RING_HALF;
  const onHour =
    segmentDistance(x, y, HOUR_HAND.ax, HOUR_HAND.ay, HOUR_HAND.bx, HOUR_HAND.by) <= HOUR_HAND.half;
  const onMinute =
    segmentDistance(x, y, MINUTE_HAND.ax, MINUTE_HAND.ay, MINUTE_HAND.bx, MINUTE_HAND.by) <=
    MINUTE_HAND.half;
  const onCenter = d <= CENTER_RADIUS;
  if (onRing || onHour || onMinute || onCenter) return FG;
  return [0, 1, 2]; // marker for background
}

function render(size) {
  const supersample = Math.max(4, Math.ceil(1024 / size));
  const work = size * supersample;
  const out = Buffer.alloc(size * size * 4);
  const samples = supersample * supersample;
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let alpha = 0;
      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const x = (px * supersample + sx + 0.5) / work;
          const y = (py * supersample + sy + 0.5) / work;
          const color = shade(x, y);
          if (!color) continue;
          let cr;
          let cg;
          let cb;
          if (color[0] === 0 && color[1] === 1 && color[2] === 2) {
            const t = Math.min(1, Math.max(0, (y - 0.02) / 0.96));
            cr = BG_TOP[0] + (BG_BOTTOM[0] - BG_TOP[0]) * t;
            cg = BG_TOP[1] + (BG_BOTTOM[1] - BG_TOP[1]) * t;
            cb = BG_TOP[2] + (BG_BOTTOM[2] - BG_TOP[2]) * t;
          } else {
            [cr, cg, cb] = color;
          }
          r += cr;
          g += cg;
          b += cb;
          alpha += 1;
        }
      }
      const index = (py * size + px) * 4;
      if (alpha > 0) {
        out[index] = Math.round(r / alpha);
        out[index + 1] = Math.round(g / alpha);
        out[index + 2] = Math.round(b / alpha);
        out[index + 3] = Math.round((alpha / samples) * 255);
      }
    }
  }
  return out;
}

function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + images.length * 16;
  for (const image of images) {
    const entry = Buffer.alloc(16);
    entry[0] = image.size >= 256 ? 0 : image.size;
    entry[1] = image.size >= 256 ? 0 : image.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(image.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += image.data.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)]);
}

const icoSizes = [256, 128, 64, 48, 32, 24, 16];
const rendered = new Map();
for (const size of [...icoSizes, 512]) rendered.set(size, render(size));

fs.mkdirSync(buildDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

const icoImages = icoSizes.map((size) => ({
  size,
  data: encodePng(size, size, rendered.get(size)),
}));
const ico = encodeIco(icoImages);
const png256 = encodePng(256, 256, rendered.get(256));
const png512 = encodePng(512, 512, rendered.get(512));

fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
fs.writeFileSync(path.join(buildDir, 'icon.png'), png256);
fs.writeFileSync(path.join(buildDir, 'icon-512.png'), png512);
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), ico);
console.log(`icons generated: ico ${ico.length} bytes, png256 ${png256.length} bytes, png512 ${png512.length} bytes`);
