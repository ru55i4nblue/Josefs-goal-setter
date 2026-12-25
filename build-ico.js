// Writes build/icon.ico: the badge drawn for each size Windows asks for, so the
// taskbar never has to shrink the big one (PNG-in-ICO, supported on Vista+).
const fs = require('fs');
const path = require('path');
const { render, toPng } = require('./build-icon.js');

const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const pngs = sizes.map((s) => toPng(render(s)));

const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2);            // type 1 = icon
header.writeUInt16LE(sizes.length, 4);

let at = 6 + 16 * sizes.length;
const entries = sizes.map((s, i) => {
  const entry = Buffer.alloc(16);
  entry[0] = entry[1] = s % 256;       // 0 means 256
  entry.writeUInt16LE(1, 4);           // color planes
  entry.writeUInt16LE(32, 6);          // bits per pixel
  entry.writeUInt32LE(pngs[i].length, 8);
  entry.writeUInt32LE(at, 12);         // offset to image data
  at += pngs[i].length;
  return entry;
});

fs.writeFileSync(path.join(__dirname, 'build', 'icon.ico'), Buffer.concat([header, ...entries, ...pngs]));
console.log('Wrote build/icon.ico: ' + sizes.join(', '));
