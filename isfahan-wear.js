'use strict';
/* ============================================================
   The Isfahan theme's wear: a card's glaze ages as its date comes near.
   Starts soon has hairline cracks, no time to spare has chips, start now is
   dulled and flaking, and behind is crumbling to the brick. Nothing is ever
   drawn on or near a word or a button.

   Each picture is made once and kept until the card, its words or its status
   change; many at once are spread over several frames. isfahan.js says when.
   ============================================================ */
const IsfahanWear = (() => {
  const STAGE = { yellow: 1, orange: 2, red: 3, black: 4 };
  const BITE = [0, 0, 6, 10, 20], BARE = [2, 2, .8, .7, .62], FADE = [0, .02, .05, .12, .06], DUST = [0, 0, .16, .34, .24];
  const CLAY = [176, 132, 88], OLD = [150, 142, 132], CELL = 4;

  /* ---- numbers ---- */
  const rand = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // one sheet of cloudy noise, which repeats; every card reads it from another place
  const SIDE = 1024, STEP = 16;
  let sheet = null;
  function cloud() {
    if (sheet) return sheet;
    sheet = new Float32Array(SIDE * SIDE);
    const rnd = rand(4177);
    for (const [cells, part] of [[SIDE / STEP, .55], [SIDE / STEP * 2, .28], [SIDE / STEP * 4, .17]]) {
      const at = Float32Array.from({ length: cells * cells }, rnd), size = SIDE / cells;
      for (let y = 0; y < SIDE; y++) {
        const b = Math.floor(y / size), v = y / size - b, q = v * v * (3 - 2 * v), r0 = b * cells, r1 = ((b + 1) % cells) * cells;
        for (let x = 0; x < SIDE; x++) {
          const a = Math.floor(x / size), u = x / size - a, p = u * u * (3 - 2 * u), a1 = (a + 1) % cells;
          sheet[y * SIDE + x] += part * ((at[r0 + a] * (1 - p) + at[r0 + a1] * p) * (1 - q) + (at[r1 + a] * (1 - p) + at[r1 + a1] * p) * q);
        }
      }
    }
    return sheet;
  }
  const reader = (rnd) => {
    const s = cloud(), ox = Math.floor(rnd() * SIDE), oy = Math.floor(rnd() * SIDE);
    return (x, y) => s[((Math.floor(y * STEP) + oy) & (SIDE - 1)) * SIDE + ((Math.floor(x * STEP) + ox) & (SIDE - 1))];
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const colour = (text) => { const h = text.trim().slice(1), full = h.length === 3 ? [...h].map((c) => c + c).join('') : h; return [0, 2, 4].map((i) => parseInt(full.substr(i, 2), 16)); };

  /* ---- the picture of one card: w and h in px, S pixels to each, zones are the words ---- */
  function picture(w, h, S, stage, base, zones, seed) {
    const W = Math.round(w * S), H = Math.round(h * S), rnd = rand(seed);
    const n1 = reader(rnd), n2 = reader(rnd), n3 = reader(rnd), q = 2 / S;       // q: the noise was tuned at two pixels to one
    // how far each small square is from the nearest word
    const cols = Math.ceil(w / CELL) + 1, rows = Math.ceil(h / CELL) + 1, map = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let m = 99;
      const x = i * CELL, y = j * CELL;
      for (const [l, t, r, b] of zones) { const dx = Math.max(l - x, 0, x - r), dy = Math.max(t - y, 0, y - b), d = Math.hypot(dx, dy); if (d < m) m = d; }
      map[j * cols + i] = m;
    }
    const far = (x, y) => map[Math.min(rows - 1, Math.max(0, Math.round(y / S / CELL))) * cols + Math.min(cols - 1, Math.max(0, Math.round(x / S / CELL)))];
    const pale = mix(base, OLD, FADE[stage]), bite = BITE[stage] * S;
    // where the big pieces have gone: corners first, then a stretch of an edge
    const holes = [[W, 0, 1], [0, H, .8], [W * (.35 + rnd() * .25), H, .75], [W, H, .5], [0, 0, .45], [W * (.45 + rnd() * .3), 0, .5]]
      .map(([x, y, k]) => [x, y, k * bite * (1 + rnd() * .5)]);
    const lost = new Uint8Array(W * H), bare = new Uint8Array(W * H);
    if (stage > 1) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const e = Math.min(x, y, W - 1 - x, H - 1 - y);
      let gone = false;
      if (e < bite * 1.6) {
        const near = n1(x * q / 13, y * q / 13);
        gone = e < (near - .42) * bite * .55;
        for (const [hx, hy, r] of holes) if (!gone && Math.hypot(x - hx, (y - hy) * 1.15) < r * (.6 + near * .85)) gone = true;
        if (gone && far(x, y) < 5) gone = false;
      }
      if (gone) lost[y * W + x] = 1;
      else if (n2(x * q / 44, y * q / 34) + (e * q < 26 ? (26 - e * q) * .0042 : 0) > BARE[stage] && far(x, y) > 9) bare[y * W + x] = 1;
    }
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), D = img.data;
    const at = (a, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 1 : a[y * W + x]);
    const R = Math.max(1, Math.round(1.5 * S)), r2 = Math.max(1, S), ch = 11 * S, cw = 26 * S, line = 1.3 * S;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, o = i * 4;
      if (lost[i]) continue;
      let c;
      if (stage > 1 && x > R && y > R && x < W - R - 1 && y < H - R - 1 && (lost[i + R] || lost[i - R] || lost[i + R * W] || lost[i - R * W])) {
        c = mix(CLAY, [70, 44, 34], .25 + n3(x * q / 3, y * q / 3) * .5);           // the broken edge shows how thick the tile is
      } else if (bare[i]) {
        const row = Math.floor(y / ch), along = x + (row % 2) * cw / 2;              // brick, laid in courses
        const tone = (Math.imul(row * 73 + Math.floor(along / cw) * 151 + (seed & 1023), 2654435761) >>> 0) / 4294967296;
        c = y % ch < line || along % cw < line ? [96, 74, 58] : mix(CLAY, [128, 84, 58], tone * .7);
        c = mix(c, [60, 40, 34], n3(x * q / 5, y * q / 5) * .5);
        if (!at(bare, x - r2, y) || !at(bare, x, y - R)) c = mix(c, [20, 14, 20], .6);        // the glaze throws a shadow into it
      } else {
        c = pale;
        if (stage > 1) {
          const dust = Math.min(.24, Math.max(0, n1(x * q / 60, y * q / 50) - .4) * DUST[stage]) * Math.min(1, far(x, y) / 16);
          if (dust) c = mix(c, [186, 176, 158], dust);
          if (stage > 2) c = mix(c, [0, 0, 0], n3(x * q / 4, y * q / 4) * .1);
          if (at(bare, x + r2, y) || at(bare, x, y + r2)) c = mix(c, [235, 222, 196], .34);   // the lit lip of the glaze
        }
      }
      D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);

    // cracks start at an edge and fork
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'source-atop';
    const run = (x, y, a, len, wide) => {
      for (let k = 0; k < len; k++) {
        a += (rnd() - .5) * .95;
        const st = (3 + rnd() * 5) * S, nx = x + Math.cos(a) * st, ny = y + Math.sin(a) * st;
        if (nx < 0 || ny < 0 || nx > W || ny > H) return;
        if (far(nx, ny) >= 6 && far(x, y) >= 6) for (const [shade, by] of [['rgb(236 224 200 / .28)', .8 * S], ['rgb(14 8 16 / .78)', 0]]) {
          ctx.strokeStyle = shade; ctx.lineWidth = wide;
          ctx.beginPath(); ctx.moveTo(x + by, y + by); ctx.lineTo(nx + by, ny + by); ctx.stroke();
        }
        x = nx; y = ny; wide *= .965;
        if (rnd() < .13 && len - k > 4) run(x, y, a + (rnd() < .5 ? 1 : -1) * (.6 + rnd() * .5), Math.floor((len - k) * .6), wide * .75);
      }
    };
    const big = Math.max(1, Math.sqrt(w * h) / 165);
    for (let k = 0; k < [0, 2, 2, 3, 4][stage] * Math.min(2, big); k++) {
      const [x, y, a] = [[W * (.3 + rnd() * .6), 0, 1.6], [W, H * rnd(), 3.1], [W * (.2 + rnd() * .7), H, -1.6], [W * .7, 0, 2.2]][k % 4];
      run(x, y, a, Math.floor((9 + rnd() * 10) * big), [0, .65, .9, 1.1, 1.4][stage] * S);
    }
    // what fell lies at the foot of the card
    ctx.globalCompositeOperation = 'source-over';
    for (let k = 0; k < (stage - 2) * 13 * big; k++) {
      const x = rnd() * W, r = (1 + rnd() * 2.6) * S, y = H - r * .7 - rnd() * 2 * S, glaze = rnd() < .35, t = rnd();
      if (far(x, y) < 5) continue;
      ctx.fillStyle = `rgb(${(glaze ? mix(pale, [255, 255, 255], .12) : mix(CLAY, [90, 58, 44], t)).map(Math.round)})`;
      ctx.beginPath();
      for (let p = 0; p < 5; p++) ctx.lineTo(x + Math.cos(p * 1.26 + rnd()) * r, y + Math.sin(p * 1.26 + rnd()) * r * .75);
      ctx.closePath(); ctx.fill();
    }
    return `url(${cv.toDataURL()})`;
  }

  /* ---- on the page ---- */
  const kept = new Map();
  let queue = [], frame = 0, asked = new Map();
  const stageOf = (part) => (part && !part.done && STAGE[statusOf(part).key]) || 0;
  function take(card) {
    card.querySelectorAll(':scope > .if-wear').forEach((n) => n.remove());
    ['if-worn', 'if-worn-3', 'if-worn-4'].forEach((c) => card.classList.remove(c));
  }
  function put(card, has) {
    if (has.node.parentNode !== card) { take(card); card.prepend(has.node); }
    [['if-worn', true], ['if-worn-3', has.stage === 3], ['if-worn-4', has.stage === 4]].forEach(([c, on]) => { if (card.classList.contains(c) !== on) card.classList.toggle(c, on); });
  }
  // while the page is drawn: what is already made goes straight back on
  function ask(card, place, part) {
    const id = place + part.id, stage = stageOf(part), has = kept.get(id);
    if (!stage) { kept.delete(id); if (card.classList.contains('if-worn')) take(card); return; }
    if (has && has.stage === stage) put(card, has); else take(card);
    asked.set(id, [card, stage, part.id]);
  }
  // in the frame, when sizes are known: list what has to be made
  function draw(done) {
    const S = window.devicePixelRatio > 1.2 ? 2 : 1;
    queue = [];
    asked.forEach(([card, stage, partId], id) => {
      const w = card.offsetWidth, h = card.offsetHeight;
      if (!w || !h) return;
      const box = card.getBoundingClientRect(), k = w / (box.width || w), zones = [], range = document.createRange();
      const add = (r) => { if (r.width && r.height) zones.push([(r.left - box.left) * k, (r.top - box.top) * k, Math.min(w, (r.right - box.left) * k), (r.bottom - box.top) * k].map(Math.round)); };
      const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) if (walk.currentNode.data.trim()) { range.selectNodeContents(walk.currentNode); for (const r of range.getClientRects()) add(r); }
      card.querySelectorAll('button, input, .imp, .nw-steps li').forEach((n) => add(n.getBoundingClientRect()));
      const sc = getComputedStyle(card).getPropertyValue('--sc'), sign = [w, h, S, stage, sc, zones.join(';')].join('|');
      const has = kept.get(id);
      if (has && has.sign === sign) return;
      queue.push(() => {
        if (!card.isConnected) return;
        const node = has?.node || ThemeKit.make('i', 'if-wear');
        node.setAttribute('aria-hidden', 'true');
        node.style.backgroundImage = picture(w, h, S, stage, colour(sc), zones, ThemeKit.hash(partId));
        const now = { node, stage, sign };
        kept.set(id, now);
        put(card, now);
      });
    });
    asked = new Map();
    cancelAnimationFrame(frame);
    const some = () => {
      frame = 0;
      const until = performance.now() + 10;
      while (queue.length && performance.now() < until) queue.shift()();
      done();
      if (queue.length) frame = requestAnimationFrame(some);
    };
    if (queue.length) some();
  }
  function clear() {
    cancelAnimationFrame(frame);
    frame = 0; queue = [];
    asked.clear(); kept.clear();
    document.querySelectorAll('.if-worn').forEach(take);
  }
  return { ask, draw, clear };
})();
