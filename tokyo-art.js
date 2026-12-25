'use strict';
/* Tokyo Underground artwork, drawn for this app. Every picture is one small SVG
   per status, reused by every card, so a card costs two elements instead of 150.
     TokyoArt.rise(label)   sky, rays and sun: one tall layer that slides up
     TokyoArt.water(label)  Fuji, sea and waves: background layers, any card size
     TokyoArt.flowers(1..3) what grows on an untouched card
   Works in the browser. */
const TokyoArt = (() => {
  const INK = '#1f1d1c', CO = '#f44b57', GO = '#f3a712', CR = '#f5e7cb', BL = '#4f8fb4', DB = '#1f5673', PK = '#f7b3b6';
  // label: [height of the sea, 0 to 1.12, then sky, ray and sun colours]
  const STATUS = {
    'Behind':           [1.12, INK, CO, GO],
    'No time to spare': [.86, CR, GO, CO],
    'Start now':        [.70, CR, CO, GO],
    'Do today':         [.70, CR, CO, GO],
    'Due':              [.50, CR, '#f3b62a', CO],
    'Starts soon':      [.34, PK, CR, CO],
    'On track':         [.18, CR, '#a9d3da', CO],
    'Starts later':     [.10, '#2f6a86', BL, CR],
    'No dates':         [.06, '#e6d3ad', '#d8c194', CR],
    'Done':             [.06, CO, CR, GO]
  };
  const url = (w, h, inner, fit = 'xMidYMid meet') => 'url("data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="${fit}">${inner}</svg>`) + '")';
  const made = new Map();
  const once = (key, f) => { if (!made.has(key)) made.set(key, f()); return made.get(key); };

  const rays = (c, n = 20) => {
    let d = '';
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI, b = a + Math.PI / n, p = (t) => `${(500 + Math.cos(t) * 720).toFixed(1)} ${(500 + Math.sin(t) * 720).toFixed(1)}`;
      d += `M500 500L${p(a)}L${p(b)}Z`;
    }
    return `<path fill="${c}" d="${d}"/>`;
  };
  const FOAM = [[92,45,7],[85,37,6],[76,32,5.5],[67,34,4.5],[75,59,6.5],[69,50,5],[60,46,5],[50,51,4.5],[98,56,3.5],[84,70,3.2]];
  const wave = `<path d="M-2 104V32C4 10 27-3 53 3C77 8 93 24 92 45C85 35 75 31 65 34C75 39 79 49 75 59C68 48 56 45 48 52C40 59 41 75 53 85C64 93 82 100 104 104Z" fill="${BL}" stroke="${INK}" stroke-width="2.4"/><path fill="${DB}" d="M8 104C5 58 20 18 55 11C38 24 23 50 24 104ZM30 104C27 70 34 42 58 27C46 42 37 62 41 104Z"/><path fill="${CR}" d="M2 104C-1 52 14 14 46 7C26 20 9 54 7 104ZM46 92C52 98 62 102 72 104H50C47 100 46 96 46 92Z"/>`
    + FOAM.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r + 1.6}" fill="${INK}"/>`).join('')
    + FOAM.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${CR}"/>`).join('');
  const waveL = () => once('wl', () => url(104, 104, wave, 'none'));
  const waveR = () => once('wr', () => url(104, 104, `<g transform="translate(104 0) scale(-1 1)">${wave}</g>`, 'none'));
  // one tile of fish scales, 20 wide and 10 a row, joining at both ends
  const scales = (rows) => once('s' + rows, () => {
    let o = '';
    for (let j = 0; j < rows + 1; j++) for (let x = j % 2 ? -10 : 0; x <= 30; x += 20) {
      const y = 10 + j * 5;
      o += `<circle cx="${x}" cy="${y}" r="10" fill="${BL}" stroke="${INK}" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="6.6" fill="${CR}"/><circle cx="${x}" cy="${y}" r="3.6" fill="${DB}"/>`;
    }
    return url(20, rows * 5 + 2, o);
  });
  const fuji = (c) => once('f' + c, () => url(144, 54, `<g transform="translate(72 52)"><path d="M-70 0C-38-8-20-38-11-50H11C20-38 38-8 70 0Z" fill="${c}" stroke="${INK}" stroke-width="2"/><path fill="${CR}" d="M-11-50H11L21-37L13-40L8-31L1-39L-6-30L-12-39L-21-36Z"/></g>`));
  const bloom = (x, y, r, a = CO, b = GO) => {
    let o = '';
    for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) {
      const t = (i + j * .5) / 9 * 6.283, q = r * (j ? .38 : .66);
      o += `<circle cx="${(x + Math.cos(t) * q).toFixed(1)}" cy="${(y + Math.sin(t) * q).toFixed(1)}" r="${(r * (j ? .24 : .33)).toFixed(1)}" fill="${j ? PK : a}" stroke="${INK}" stroke-width="1.1"/>`;
    }
    return o + `<circle cx="${x}" cy="${y}" r="${(r * .24).toFixed(1)}" fill="${b}" stroke="${INK}" stroke-width="1.1"/>`;
  };
  const leaf = (x, y, r, a) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0C${r * .4} ${-r * .5} ${r * 1.1} ${-r * .5} ${r * 1.6} 0C${r * 1.1} ${r * .5} ${r * .4} ${r * .5} 0 0Z" fill="#2f7d6b" stroke="${INK}" stroke-width="1.3"/>`;

  return {
    STATUS,
    // for an element three times the picture's height; slide it with
    // translateY(calc(-18.33% - 20% * steps done, 0 to 1))
    rise: (label) => once('r' + label, () => {
      const [, sky, ray, sun] = STATUS[label];
      return `${url(100, 100, `<circle cx="50" cy="50" r="47" fill="${sun}" stroke="${INK}" stroke-width="5"/>`)} center / auto var(--sun) no-repeat, ${url(1000, 1000, rays(ray))} center / cover no-repeat, ${sky}`;
    }),
    // for an element that fills the picture
    water: (label) => once('w' + label, () => {
      const sea = STATUS[label][0], tall = Math.round(sea * 100), rows = sea >= .5 ? 3 : sea >= .3 ? 4 : sea >= .15 ? 3 : 2;
      // waves, Fuji and the sun keep their shape in any picture; tokyo.css says how large (--wave, --fuji, --sun) and whether a second wave has room
      const parts = sea >= .5 ? [`${waveL()} left bottom / auto calc(var(--wave) * ${tall}%) no-repeat`, `${waveR()} right var(--wave-r) bottom / auto calc(var(--wave) * ${tall}%) no-repeat`] : [];
      parts.push(`${scales(rows)} center bottom / 20px ${rows * 5 + 2}px repeat-x`);
      if (label !== 'Done') parts.push(`${fuji(label === 'Starts later' ? DB : BL)} center bottom 5px / auto var(--fuji) no-repeat`);
      return parts.join(', ');
    }),
    flowers: (level) => once('b' + level, () => url(120, 44, (level > 1 ? leaf(22, 24, 12, 200) + leaf(98, 24, 12, -20) : '')
      + (level > 2 ? bloom(30, 24, 12) + bloom(92, 24, 12) : '')
      + (level > 1 ? bloom(level > 2 ? 46 : 44, 22, 14, GO, CO) + bloom(level > 2 ? 76 : 78, 22, 14, GO, CO) : '') + bloom(61, 20, 17))),
    bloom: () => once('bl', () => url(76, 76, leaf(38, 38, 20, 18) + leaf(38, 38, 20, 72) + bloom(38, 38, 30)))
  };
})();

