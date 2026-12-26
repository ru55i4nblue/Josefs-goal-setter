// Assembles the web assets into www/ — the deployable folder for the mobile PWA.
// The same files power the Electron desktop app from the project root.
const fs = require('fs');
const path = require('path');

const root = __dirname;
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const files = [
  'index.html',
  'styles.css',
  'renderer.js',
  'model.js',
  'pages.js',
  'hardware-opening.js', 'hardware.js',
  'hardware.css',
  'theme-kit.js',
  'now.js',
  'newproject.js',
  'skeleton.js',
  'now.css',
  'poster.js', 'poster.css',
  'zero.js', 'zero.css',
  'glass-art.js', 'glass.js', 'glass.css',
  'isfahan-art.js', 'isfahan-rug.js', 'isfahan-wear.js', 'isfahan.js', 'isfahan.css',
  'needle-art.js', 'needle.js', 'needle.css',
  'dune.js', 'dune.css',
  'tokyo-art.js', 'tokyo.js', 'tokyo.css',
  'station-flaps.js', 'station.js', 'station.css',
  'platform.js', 'platform.css', 'airport.js', 'airport.css',
  'store.js',
  'supabase-config.js',
  'supabase-backend.js',
  'manifest.webmanifest',
  'sw.js'
];
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));

// vendor dir (supabase client)
fs.cpSync(path.join(root, 'vendor'), path.join(out, 'vendor'), { recursive: true });

// the Poster theme's font, licence, pictures and words
fs.cpSync(path.join(root, 'poster'), path.join(out, 'poster'), { recursive: true });
// the Needle theme's font, licence, felt and metal
fs.cpSync(path.join(root, 'needle'), path.join(out, 'needle'), { recursive: true });

// icons (used by the manifest + apple-touch-icon)
fs.mkdirSync(path.join(out, 'build'), { recursive: true });
for (const ic of ['icon.png', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
  fs.copyFileSync(path.join(root, 'build', ic), path.join(out, 'build', ic));
}

// Stamp the version in from the one place that holds it. The PWA has no Electron
// to ask, and a hand-written copy here would be one more thing to forget at
// release time.
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const indexPath = path.join(out, 'index.html');
const html = fs.readFileSync(indexPath, 'utf8');
const marker = '<script src="model.js"></script>';
if (!html.includes(marker)) throw new Error('build-web: version stamp anchor missing from index.html');
fs.writeFileSync(indexPath,
  html.replace(marker, `<script>window.__APP_VERSION=${JSON.stringify(version)};</script>
  ${marker}`));

console.log('Assembled www/ (PWA build) — version ' + version + '.');
