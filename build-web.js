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
  'hardware.js',
  'hardware.css',
  'theme-kit.js',
  'now.js',
  'now.css',
  'poster.js', 'poster.css',
  'situ-art.js', 'situ.js', 'situ.css',
  'concrete-art.js', 'concrete.js', 'concrete.css',
  'bauhaus-art.js', 'bauhaus.js', 'bauhaus.css',
  'zero-art.js', 'zero.js', 'zero.css',
  'dada-art.js', 'dada.js', 'dada.css',
  'glass-art.js', 'glass.js', 'glass.css',
  'destijl-art.js', 'destijl.js', 'destijl.css',
  'op-art.js', 'op.js', 'op.css',
  'futurism-art.js', 'futurism.js', 'futurism.css',
  'vorticism-art.js', 'vorticism.js', 'vorticism.css',
  'tokyo-art.js', 'tokyo.js', 'tokyo.css',
  'station-flaps.js', 'station.js', 'station.css',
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

// icons (used by the manifest + apple-touch-icon)
fs.mkdirSync(path.join(out, 'build'), { recursive: true });
for (const ic of ['icon.png', 'icon-180.png', 'icon-192.png', 'icon-512.png']) {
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
