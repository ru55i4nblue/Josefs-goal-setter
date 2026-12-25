// Generates the app icons (pure Node + zlib, no deps): the JAID badge from the
// corner of the Hardware theme, cream pixel letters in a cream ring on ink.
//   build/icon.png               (256)  - Electron / source-of-truth
//   build/icon-180.png           (180)  - iOS apple-touch-icon, no clear corners
//   build/icon-192.png           (192)  - PWA home-screen icon
//   build/icon-512.png           (512)  - PWA home-screen icon
//   build/icon-maskable-512.png  (512)  - Android, which cuts its own shape out of it
//   build/icon-1024.png         (1024)  - macOS
// build-ico.js asks this file for the small Windows sizes too.
// Run: `node build-icon.js`
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const INK = [11, 11, 9], CREAM = [251, 251, 233];
// the letters exactly as the theme draws them
const WORD = [
  '..#######......####......########..#########..',
  '..#######.....######.....########..###########',
  '.....####.....######.......####....####...#####',
  '.....####.....######.......####....####.....###',
  '.....####....########......####....####.....####',
  '.....####....###..###......####....####.....####',
  '.....####....###..###......####....####.....####',
  '.....####...####..####.....####....####.....####',
  '.....####...##########.....####....####.....####',
  '.....####..############....####....####.....###',
  '....####...####....####....####....####...#####',
  '########...###......###..########..###########',
  '######....####......####.########..#########'
];
// the same word for icons too small to hold it
const SMALL = [
  '..#.###.#.##.',
  '..#.#.#.#.#.#',
  '..#.#.#.#.#.#',
  '..#.###.#.#.#',
  '..#.#.#.#.#.#',
  '#.#.#.#.#.#.#',
  '###.#.#.#.##.'
];

function insideRound(x, y, x0, y0, x1, y1, rad) {
  if (x < x0 || x >= x1 || y < y0 || y >= y1) return false;
  const nx = Math.max(x0 + rad, Math.min(x1 - rad, x)), ny = Math.max(y0 + rad, Math.min(y1 - rad, y));
  return (x - nx) ** 2 + (y - ny) ** 2 <= rad * rad;
}

// shape: 'app' (rounded, clear corners), 'full' (ink to the edges) or 'mask'
// (ink to the edges, the badge inside the circle Android may cut)
function render(S, shape = 'app') {
  const small = S < 64, rows = small ? SMALL : WORD;
  const cols = Math.max(...rows.map((r) => r.length));
  const line = small ? (S < 20 ? 0 : S < 48 ? 1 : 2) : Math.max(2, Math.round(S * .036));
  const inset = small ? (S < 48 ? 0 : 1) : Math.round(S * (shape === 'mask' ? .17 : shape === 'full' ? .075 : .05));
  const rad = small ? S * .16 : S * (shape === 'mask' ? .13 : .17);
  const room = S - 2 * (inset + line);
  const px = small ? Math.max(1, Math.floor((S - 2 * (inset + line) - 2) / cols) || 1) : room * .83 / cols;
  const py = small ? px : px * 1.7;
  const x0 = small ? Math.floor((S - cols * px) / 2) : (S - cols * px) / 2;
  const y0 = small ? Math.floor((S - rows.length * py) / 2) : (S - rows.length * py) / 2;
  const colourAt = (x, y) => {
    if (shape === 'app' && !insideRound(x, y, 0, 0, S, S, small ? S * .19 : S * .215)) return null;
    if (line && insideRound(x, y, inset, inset, S - inset, S - inset, rad)
      && !insideRound(x, y, inset + line, inset + line, S - inset - line, S - inset - line, Math.max(1, rad - line))) return CREAM;
    const row = rows[Math.floor((y - y0) / py)];
    return row && row[Math.floor((x - x0) / px)] === '#' ? CREAM : INK;
  };
  const N = 4, buf = Buffer.alloc(S * S * 4);          // sixteen looks at each pixel, for smooth curves
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const sum = [0, 0, 0];
      let hit = 0;
      for (let i = 0; i < N * N; i++) {
        const c = colourAt(x + (i % N + .5) / N, y + (Math.floor(i / N) + .5) / N);
        if (c) { hit++; c.forEach((v, k) => { sum[k] += v; }); }
      }
      if (hit) buf.set([...sum.map((v) => Math.round(v / hit)), Math.round(255 * hit / (N * N))], (y * S + x) * 4);
    }
  }
  return { S, buf };
}

// ---- PNG encode ----
const crcTable = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function toPng({ S, buf }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(S * (S * 4 + 1));
  for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; buf.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4); }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function write() {
  const dir = path.join(__dirname, 'build');
  fs.mkdirSync(dir, { recursive: true });
  // icon-1024 is used by electron-builder to make the macOS .icns
  const files = {
    'icon.png': [256], 'icon-180.png': [180, 'full'], 'icon-192.png': [192], 'icon-512.png': [512],
    'icon-maskable-512.png': [512, 'mask'], 'icon-1024.png': [1024]
  };
  for (const [name, args] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), toPng(render(...args)));
  console.log('Wrote icons: ' + Object.keys(files).join(', '));
}
module.exports = { render, toPng };
if (require.main === module) write();
