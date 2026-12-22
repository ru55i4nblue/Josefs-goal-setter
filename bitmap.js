'use strict';
/* ============================================================
   The Bitmap theme's drawing: pure blue, black and white on a coarse grid.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn -- it never redraws a page -- and takes all of it away again
   when another theme is chosen.
   ============================================================ */
const Bitmap = (() => {
  const RGB = { ink: [20, 0, 255], black: [0, 0, 0], white: [255, 255, 255] };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const { make, still, hash } = ThemeKit;
  const { pixels, letter, unletter } = ThemeKit.lettering('bm', 'Consolas, "SF Mono", Menlo, "DejaVu Sans Mono", monospace');
  let on = false, shownPage = '', said = '', finished = null, point = null;

  /* ---- the two choices kept on this device ---- */
  const kept = (key, values) => {
    const c = ThemeKit.choice(key, values);
    return { get: c.get, set: (v) => { c.set(v); dress(); } };
  };
  const ground = kept('bmGround', ['white', 'blue']);
  const inks = kept('bmInks', ['ink', 'colour']);
  const groups = () => [
    ['Ground', 'bmGround', [['white', 'White'], ['blue', 'Blue']], ground],
    ['Status colours', 'bmInks', [['ink', 'Ink'], ['colour', 'Colour']], inks]
  ];

  /* ---- dot-shaded drawing, one cell at a time ---- */
  // blobs of dither and a few loose bars; the seed alone decides the picture
  function shade(canvas, W, H, cell, seed, ink, extra, fade) {
    const w = canvas.width = Math.max(1, Math.ceil(W / cell)), h = canvas.height = Math.max(1, Math.ceil(H / cell));
    const g = canvas.getContext('2d'), image = g.createImageData(w, h);
    let q = seed >>> 0;
    const r = () => (q = (q * 1664525 + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 6; i++) r();
    const blobs = Array.from({ length: 5 }, () => [r() * w, r() * h, (.25 + r() * .5) * h * 1.5, .4 + r() * .9, r() * 3]);
    const set = (x, y, c) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const o = 4 * (y * w + x);
      image.data[o] = c[0]; image.data[o + 1] = c[1]; image.data[o + 2] = c[2]; image.data[o + 3] = 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let v = 0, k = 0;
        blobs.forEach(([a, b, size, m, f]) => {
          const dx = x - a, dy = (y - b) * (1 + f * .3), d = Math.hypot(dx, dy) / size;
          const e = m * Math.exp(-d * d * 2) * (.65 + .35 * Math.sin(Math.atan2(dy, dx) * (5 + f * 2) + f));
          v += e;
          if (f > 1.7) k += e;
        });
        if (fade) v *= Math.min(1, x / w * 2.2);
        if (v > (BAYER[(y % 4) * 4 + x % 4] + 1) / 17) set(x, y, k > .5 * v && v > .55 ? extra : ink);
      }
    }
    for (let n = 0; n < 9; n++) {
      const a = r() * w | 0, b = r() * h | 0, long = 2 + r() * 14 | 0, tall = 1 + r() * 2 | 0, c = r() > .5 ? ink : extra;
      for (let y = 0; y < tall; y++) for (let x = 0; x < long; x++) set(a + x, b + y, c);
    }
    g.putImageData(image, 0, 0);
    canvas.style.width = w * cell + 'px';
    canvas.style.height = h * cell + 'px';
  }

  // the one shape in the corner, behind everything
  function field() {
    let c = document.getElementById('bmField');
    if (!c) {
      c = make('canvas', '');
      c.id = 'bmField';
      c.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(c, document.body.firstChild);
    }
    const blue = ground.get() === 'blue';
    shade(c, Math.min(innerWidth * .75, 1000), innerHeight * .42, 4, 41, blue ? RGB.white : RGB.ink, blue ? RGB.white : RGB.black, true);
  }
  function dress() {
    document.body.classList.toggle('bm-blue', ground.get() === 'blue');
    document.body.classList.toggle('bm-colour', inks.get() === 'colour');
    field();
  }

  /* ---- project headers: a picture that never changes, and the ring ---- */
  const pictures = new Map();              // drawn once for each project and size
  function picture(canvas, id, W, H) {
    const key = id + ':' + W + 'x' + H;
    if (canvas.dataset.bm === key) return;
    let made = pictures.get(key);
    if (!made) {
      made = make('canvas');
      shade(made, W, H, 4, hash(id), RGB.ink, RGB.black);
      if (pictures.size > 60) pictures.clear();
      pictures.set(key, made);
    }
    canvas.dataset.bm = key;
    canvas.width = made.width; canvas.height = made.height;
    canvas.getContext('2d').drawImage(made, 0, 0);
    canvas.style.width = made.style.width;
    canvas.style.height = made.style.height;
  }
  function paintRing(canvas, size, pct) {
    const cell = size > 50 ? 3 : 2, n = Math.round(size / cell);
    canvas.width = canvas.height = n;
    canvas.style.width = canvas.style.height = n * cell + 'px';
    const g = canvas.getContext('2d'), image = g.createImageData(n, n);
    const outer = n / 2, inner = outer * .62;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const dx = x + .5 - outer, dy = y + .5 - outer, d = Math.hypot(dx, dy);
        if (d > outer + .2) continue;
        let turn = Math.atan2(dx, -dy) / (Math.PI * 2);
        if (turn < 0) turn += 1;
        const c = d > outer - 1 || d < inner ? (d < inner - 1 ? RGB.white : RGB.black)
          : turn < pct / 100 ? RGB.ink : d < inner + 1 ? RGB.black : (x + y) % 3 ? RGB.white : RGB.black;
        const o = 4 * (y * n + x);
        image.data[o] = c[0]; image.data[o + 1] = c[1]; image.data[o + 2] = c[2]; image.data[o + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  }
  const shownPct = new Map();              // what each ring showed last
  function ringIn(host, where, project, size) {
    let ring = host.querySelector(':scope > .bm-ring');
    if (!ring) {
      ring = make('span', 'bm-ring', host);
      make('canvas', '', ring).setAttribute('aria-hidden', 'true');
      make('b', '', ring);
    }
    const pct = Math.round(projectProgress(project).pct), key = where + project.id;
    const state_ = pct + ':' + size;
    if (ring.dataset.bm === state_) return;
    ring.dataset.bm = state_;
    const text = ring.querySelector('b');
    text.textContent = pct + '%';
    text.setAttribute('aria-label', pct + '% done, by importance');
    const canvas = ring.querySelector('canvas'), from = shownPct.has(key) ? shownPct.get(key) : pct;
    shownPct.set(key, pct);
    if (from === pct || !moving()) { paintRing(canvas, size, pct); return; }
    paintRing(canvas, size, from);
    const begun = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - begun) / 560);
      paintRing(canvas, size, from + (pct - from) * (1 - (1 - k) ** 3));
      if (k < 1 && canvas.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const sized = new ResizeObserver(() => { if (on) watch.later(); });
  function tileHeads() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((tile) => {
      const project = getProject((tile.dataset.mod || '').slice('project:'.length));
      const head = tile.querySelector(':scope > .pbox-head');
      if (!project || !head) return;
      sized.observe(tile);
      const short = tile.clientHeight < 250;
      tile.classList.toggle('bm-short', short);
      let art = head.querySelector(':scope > .bm-art');
      if (short) art?.remove();
      else {
        if (!art) {
          art = make('canvas', 'bm-art');
          art.setAttribute('aria-hidden', 'true');
          head.insertBefore(art, head.firstChild);
        }
        picture(art, project.id, head.clientWidth, head.clientHeight);
      }
      ringIn(head, 'd', project, short ? 32 : 78);
    });
  }
  function screenHead() {
    const head = document.querySelector('#page-project > #projHead');
    const project = head && getProject(currentProjectId);
    if (!project) return;
    let ban = head.querySelector(':scope > .bm-ban');
    if (!ban) {
      ban = make('div', 'bm-ban');
      make('canvas', 'bm-art', ban).setAttribute('aria-hidden', 'true');
      // the heading above keeps the words; this plate is only their picture
      make('span', 'bm-plate', ban).setAttribute('aria-hidden', 'true');
      head.insertBefore(ban, head.querySelector('.proj-bar'));
    }
    const plate = ban.querySelector('.bm-plate');
    if (plate.dataset.bm !== project.name) {
      plate.dataset.bm = project.name;
      plate.textContent = '';
      const c = plate.appendChild(pixels(project.name.toUpperCase(), '#000000', 13));
      c.style.width = c.width * 2 + 'px';
    }
    picture(ban.querySelector('.bm-art'), project.id, ban.clientWidth, ban.clientHeight);
    ringIn(ban, 'p', project, ban.clientWidth < 500 ? 72 : 108);
  }

  /* ---- the typed line under each title ---- */
  function today() {
    const parts = (state.projects || []).flatMap((p) => subtasksOf(p.id));
    const behind = parts.filter((t) => statusOf(t).key === 'black').length;
    const now = parts.filter((t) => statusOf(t).label === 'Start now').length;
    const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).toLowerCase();
    return `today ${day} / ${behind} behind / ${now} to start now`;
  }
  function typed(page) {
    const title = page.querySelector('.archive-title, .proj-title');
    if (!title) return;
    if (title.classList.contains('archive-title')) {
      const word = title.dataset.bmMark ? title.querySelector('.bm-words')?.textContent : title.textContent;
      letter(title, '#000000', 13, word);
      const c = title.querySelector('.bm-px');
      if (c) c.style.width = c.width * 2 + 'px';
    }
    const after = title.parentElement === page ? title : title.parentElement;
    let line = after.nextElementSibling;
    if (!line || !line.classList.contains('bm-echo')) {
      line = make('p', 'bm-echo');
      line.setAttribute('aria-hidden', 'true');   // the toast already says it
      after.after(line);
    }
    const text = '> ' + (said || today());
    if (line.textContent !== text) line.textContent = text;
  }
  const heard = new MutationObserver(() => {
    const toastNode = document.getElementById('toast');
    const words = [...toastNode.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim();
    if (!words || performance.now() - ownerAt > 1500) return;
    said = words;
    watch.later();
  });

  /* ---- ratings: a wall of letters, a short row each ---- */
  function wall() {
    const host = document.getElementById('dashRatings');
    if (!host) return;
    const tile = host.closest('[data-mod]');
    sized.observe(tile);
    const { rated, keys, series, lo, hi } = ThemeKit.weekRatings();
    const fits = rated.length > 0 && rated.length <= 3 && tile.clientHeight - 62 >= rated.length * 44;
    host.classList.toggle('bm-walled', fits);
    let box = host.querySelector(':scope > .bm-wall');
    if (!fits) { box?.remove(); return; }
    const sign = JSON.stringify([keys, series.map((s) => [s.metric.name, s.points.map((p) => p.value)])]);
    if (box && box.dataset.bm === sign) return;
    box?.remove();
    box = make('div', 'bm-wall', host);
    box.dataset.bm = sign;
    series.forEach((s) => {
      make('span', 'bm-wall-name', box).textContent = s.metric.name;
      const row = make('div', 'bm-wall-row', box);
      const word = s.metric.name.replace(/\s+/g, '') || '#';
      s.points.forEach((p, i) => {
        const cell = make('span', 'bm-col', row);
        cell.title = p.value === null ? `${s.metric.name}: not logged, ${prettyDate(keys[i])}`
          : `${s.metric.name}: ${niceNum(p.value)}, ${prettyDate(keys[i])}`;
        if (p.value === null) return;
        const bar = make('i', '', cell);
        bar.setAttribute('aria-label', cell.title);
        bar.style.height = 12 + 88 * ((p.value - lo) / Math.max(1e-6, hi - lo)) + '%';
        // start each column a little further into the name
        bar.textContent = (word.slice(i % word.length) + word.repeat(Math.ceil(120 / word.length))).slice(0, 120);
      });
    });
    make('span', '', box);
    const days = make('div', 'bm-wall-days', box);
    keys.forEach((key) => {
      const d = make('span', '', days);
      d.textContent = dayNum(key);
      d.title = prettyDate(key);
    });
  }

  /* ---- other charts: which series is which, without more colours ---- */
  function series() {
    document.querySelectorAll('#dashGrid [data-mod], #dashRail > *, .page-log .dash-panel').forEach((host) => {
      const seen = [];
      host.querySelectorAll('.ch-line, .ch-bridge, .ch-dot, .ch-bar, .ch-ring, .ch-leg > i, .ch-key-row > i, .ch-key-row > .ch-sw').forEach((n) => {
        const tint = (n.getAttribute('class') || '').match(/\btint-(\w+)/)?.[1];
        if (!tint) return;
        if (!seen.includes(tint)) seen.push(tint);
        const i = String(seen.indexOf(tint) % 4);
        if (n.getAttribute('data-bm') !== i) n.setAttribute('data-bm', i);
      });
    });
  }
  // the dot fills bars and rings are painted with
  function fills() {
    if (document.getElementById('bmFills')) return;
    const holder = make('div', '', document.body);
    holder.id = 'bmFills';
    holder.setAttribute('aria-hidden', 'true');
    holder.innerHTML = '<svg width="0" height="0"><defs>'
      + '<pattern id="bmCheck" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#fff"/><rect width="2" height="2" fill="#1400ff"/><rect x="2" y="2" width="2" height="2" fill="#1400ff"/></pattern>'
      + '<pattern id="bmDots" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#fff"/><rect width="2" height="2" fill="#000"/></pattern>'
      + '</defs></svg>';
  }

  /* ---- small things the owner sees only after doing something ---- */
  function wipe() {
    if (!moving()) return;
    document.getElementById('bmWipe')?.remove();
    const c = make('canvas', '', document.body);
    c.id = 'bmWipe';
    c.setAttribute('aria-hidden', 'true');
    const w = c.width = 32, h = c.height = 18, g = c.getContext('2d');
    const cells = Array.from({ length: w * h }, (_, i) => [i, Math.random() * .55 + (i % w) / w * .45]);
    const begun = performance.now();
    const step = (now) => {
      const k = (now - begun) / 300;
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#1400ff';
      if (k < 1 && c.isConnected) {
        cells.forEach(([i, a]) => { if (a > k && a < k + .45) g.fillRect(i % w, i / w | 0, 1, 1); });
        requestAnimationFrame(step);
      } else c.remove();
    };
    step(begun);
  }
  function sparks() {
    const now = new Map((state.projects || []).flatMap((p) => subtasksOf(p.id)).map((t) => [t.id, !!t.done]));
    const fresh = finished && [...now].some(([id, done]) => done && finished.get(id) === false);
    finished = now;
    if (!fresh || document.hidden || still() || !point || performance.now() - ownerAt > 900) return;
    for (let i = 0; i < 10; i++) {
      const n = make('i', 'bm-spark', document.body);
      n.style.left = point.x + 'px';
      n.style.top = point.y + 'px';
      n.style.background = ['#1400ff', '#000', '#fff'][i % 3];
      const a = i / 10 * Math.PI * 2, far = 30 + i % 3 * 14;
      n.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * far}px, ${Math.sin(a) * far}px) scale(.3)`, opacity: 0 }],
        { duration: 560, easing: 'cubic-bezier(.1,.7,.3,1)' }).finished.then(() => n.remove(), () => n.remove());
    }
  }
  // where the owner's hand was, or the thing they pressed a key on
  const pressed = (e) => { point = { x: e.clientX, y: e.clientY }; };
  const keyed = () => {
    const r = document.activeElement?.getBoundingClientRect();
    if (r && r.width) point = { x: r.left + Math.min(r.width / 2, 40), y: r.top + r.height / 2 };
  };

  function decorate() {
    if (!on) return;
    const key = currentPage + (currentPage === 'project' ? currentProjectId : '');
    if (key !== shownPage) {
      const first = !shownPage;
      shownPage = key;
      if (!first) wipe();
    }
    sparks();
    const page = document.getElementById('page-' + currentPage);
    if (page) typed(page);
    if (currentPage === 'dashboard') { tileHeads(); wall(); ThemeKit.anchors('bm'); }
    if (currentPage === 'project') screenHead();
    series();
  }
  const watch = ThemeKit.watcher(decorate);

  let resizing = 0;
  function resized() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => { field(); watch.later(); });
  }

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      heard.disconnect();
      sized.disconnect();
      window.removeEventListener('resize', resized);
      window.removeEventListener('pointerdown', pressed, true);
      window.removeEventListener('keydown', keyed, true);
      unletter();
      document.querySelectorAll('#bmField, #bmFills, #bmWipe, .bm-art, .bm-ring, .bm-ban, .bm-echo, .bm-wall, .bm-anchors, .bm-spark').forEach((n) => n.remove());
      document.querySelectorAll('[data-bm]').forEach((n) => n.removeAttribute('data-bm'));
      document.querySelectorAll('.bm-walled, .bm-short').forEach((n) => n.classList.remove('bm-walled', 'bm-short'));
      document.body.classList.remove('bm-blue', 'bm-colour');
      shownPage = ''; said = ''; finished = null;
      shownPct.clear();
      return;
    }
    fills();
    dress();
    watch.start();
    heard.observe(document.getElementById('toast'), { childList: true, characterData: true, subtree: true });
    window.addEventListener('resize', resized);
    window.addEventListener('pointerdown', pressed, true);
    window.addEventListener('keydown', keyed, true);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) screenHead(); } };
})();
ThemeKit.register('bitmap', Bitmap);
