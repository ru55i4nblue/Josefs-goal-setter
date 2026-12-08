/* sRGB <-> OKLCH, plus gamut search. Used to derive the category palette. */
const srgbToLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const linToSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

function hexToRgb(h) {
  h = h.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)].map((x) => x / 255);
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
function rgbToOklab([r, g, b]) {
  const R = srgbToLin(r), G = srgbToLin(g), B = srgbToLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  ];
}
function oklabToRgb([L, a, bb]) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * bb, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * bb, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * bb, 3);
  return [
    linToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
  ];
}
const toLCH = (hex) => { const [L, a, b] = rgbToOklab(hexToRgb(hex));
  return { L, C: Math.hypot(a, b), H: ((Math.atan2(b, a) * 180 / Math.PI) + 360) % 360 }; };
const fromLCH = (L, C, H) => { const r = H * Math.PI / 180;
  return oklabToRgb([L, C * Math.cos(r), C * Math.sin(r)]); };
const inGamut = (rgb) => rgb.every((v) => v >= -0.0001 && v <= 1.0001);
// largest chroma that still fits in sRGB for this L and hue
function maxChroma(L, H) {
  let lo = 0, hi = 0.4;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2;
    if (inGamut(fromLCH(L, mid, H))) lo = mid; else hi = mid; }
  return lo;
}
module.exports = { toLCH, fromLCH, maxChroma, rgbToHex, inGamut };


/* ---------------------------------------------------------------
   Regenerate the category palette. `node scripts/palette.js --emit`
   prints the CSS block used in styles.css and widget.css.
   Uniform lightness per theme family is the whole point: nudging one
   value by eye puts that category out of step with the other seven.
   --------------------------------------------------------------- */
if (require.main === module && process.argv.includes('--emit')) {
  const HUES = { purple:292.7, neon:154.1, blue:259.8, amber:69.5,
                 pink:354.3, teal:182.1, red:25.3 };
  const CEIL = 0.19, SAFE = 0.93;
  const line = (sel, L, C, H) => `${sel} { --c: oklch(${L.toFixed(3)} ${C.toFixed(3)} ${H}); }`;
  const emit = (prefix, L) => Object.entries(HUES).map(([k, H]) =>
    line(`${prefix}.tint-${k}`, L, Math.min(CEIL, maxChroma(L, H) * SAFE), H)).join('\n');
  console.log('/* light family */');
  console.log(emit('', 0.55));
  console.log(line('.tint-gray', 0.55, 0.005, 91.5));
  console.log('\n/* dark family */');
  console.log(emit('body.dark ', 0.75));
  console.log(line('body.dark .tint-gray', 0.75, 0.005, 91.5));
  console.log('\n/* pond keeps the light family, tinting only its neutral */');
  console.log(line('body.pond .tint-gray', 0.55, 0.020, 179));
}
