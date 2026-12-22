'use strict';
/* ============================================================
   The Hardware theme's drawing: a late-90s console casing and a CRT screen.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn -- it never redraws a page -- and takes all of it away again
   when another theme is chosen.
   ============================================================ */
const Hardware = (() => {
  const INK = '#0b0b09', CREAM = '#fbfbe9', ORANGE = '#ff9a1f';
  const STAMP = { black: 'LATE', red: 'GO', orange: 'TIGHT', yellow: 'SOON', blue: 'OK', green: 'WAIT', done: 'DONE' };
  const SCREENS = ['full', 'light', 'clean'];
  const SCREEN_LABEL = { full: 'FULL CRT', light: 'LIGHT CRT', clean: 'CLEAN' };
  let on = false, watcher = null, queued = false, shownPage = '';

  const make = (tag, cls, parent) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (parent) parent.appendChild(n);
    return n;
  };
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const screen = () => {
    const s = localStorage.getItem('hwScreen');
    return SCREENS.includes(s) ? s : 'full';
  };
  function rng(seed) {
    let q = seed;
    return () => (q = (q * 16807) % 2147483647) / 2147483647;
  }

  /* ---- lettering ----
     Drawn once at low resolution and shown with hard pixels. The words stay in
     the page, out of sight, for screen readers and for anything that reads them. */
  const glyphs = new Map();
  function pixels(text, colour, size) {
    const key = text + '|' + colour + '|' + size;
    let made = glyphs.get(key);
    if (!made) {
      const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
      const font = `bold ${size}px Verdana, "DejaVu Sans", sans-serif`;
      g.font = font;
      c.width = Math.ceil(g.measureText(text).width) + 1;
      c.height = Math.ceil(size * 1.2);
      g.font = font;
      g.fillStyle = '#000';
      g.fillText(text, 0, size);
      const data = g.getImageData(0, 0, c.width, c.height);
      const rgb = [1, 3, 5].map((i) => parseInt(colour.substr(i, 2), 16));
      for (let i = 0; i < data.data.length; i += 4) {
        const solid = data.data[i + 3] > 105;
        data.data[i] = rgb[0]; data.data[i + 1] = rgb[1]; data.data[i + 2] = rgb[2]; data.data[i + 3] = solid ? 255 : 0;
      }
      g.putImageData(data, 0, 0);
      made = c;
      glyphs.set(key, made);
    }
    const out = document.createElement('canvas');
    out.width = made.width; out.height = made.height;
    out.getContext('2d').drawImage(made, 0, 0);
    out.className = 'hw-px';
    out.setAttribute('aria-hidden', 'true');
    return out;
  }
  function letter(node, colour, size, text) {
    const word = (text || node.textContent).trim();
    if (!word) return;
    const mark = word + colour + size;
    if (node.dataset.hwMark === mark && node.querySelector(':scope > canvas.hw-px')) return;
    node.querySelectorAll(':scope > canvas.hw-px, :scope > .hw-sr').forEach((n) => n.remove());
    let sr = [...node.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (sr) {
      const span = make('span', 'hw-words');
      span.textContent = sr.textContent;
      node.replaceChild(span, sr);
    }
    node.appendChild(pixels(word.toUpperCase(), colour, size));
    node.dataset.hwMark = mark;
  }
  function unletter() {
    document.querySelectorAll('canvas.hw-px').forEach((n) => n.remove());
    document.querySelectorAll('.hw-words').forEach((n) => n.replaceWith(document.createTextNode(n.textContent)));
    document.querySelectorAll('[data-hw-mark]').forEach((n) => delete n.dataset.hwMark);
  }

  /* ---- the casing ---- */
  function build() {
    const head = make('div', 'hw-head');
    head.id = 'hwHead';
    make('canvas', 'hw-band', head).setAttribute('aria-hidden', 'true');
    const badge = make('div', 'hw-badge', head);
    badge.id = 'hwMark';
    badge.appendChild(pixels('GS', CREAM, 18));
    make('div', 'hw-title', head).id = 'hwTitle';
    head.appendChild(document.querySelector('.nav-bar'));
    head.appendChild(document.querySelector('.weekly-bar-wrap'));
    document.body.insertBefore(head, document.body.firstChild);

    const ground = make('canvas', 'hw-ground');
    ground.id = 'hwGround';
    ground.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(ground, document.body.firstChild);

    // the dock becomes the status strip; its buttons keep working where they are
    const dock = document.querySelector('.dock');
    const state = make('span', 'hw-state');
    state.id = 'hwState';
    const needs = make('span', 'hw-needs');
    needs.id = 'hwNeeds';
    dock.insertBefore(needs, dock.querySelector('.dock-right'));
    dock.insertBefore(state, needs);
    const toggle = make('button', 'sidebar-btn hw-screen-btn', dock);
    toggle.id = 'hwScreen';
    toggle.type = 'button';
    toggle.onclick = () => {
      localStorage.setItem('hwScreen', SCREENS[(SCREENS.indexOf(screen()) + 1) % SCREENS.length]);
      applyScreen();
    };

    const crt = make('div', 'hw-crt', document.body);
    crt.id = 'hwCrt';
    crt.setAttribute('aria-hidden', 'true');
    ['gr', 'ap', 'sl', 'rl', 'vg'].forEach((k) => make('i', 'hw-' + k, crt));
    crt.firstChild.style.backgroundImage = `url(${grain()})`;
  }
  function grain() {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = c.height = 128;
    const data = g.createImageData(128, 128);
    for (let i = 0; i < data.data.length; i += 4) {
      const v = Math.random() * 255;
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
      data.data[i + 3] = 255;
    }
    g.putImageData(data, 0, 0);
    return c.toDataURL();
  }
  function demolish() {
    const nav = document.querySelector('.nav-bar'), weekly = document.querySelector('.weekly-bar-wrap');
    const head = document.getElementById('hwHead');
    if (!head) return;
    const dock = document.querySelector('.dock');
    dock.insertBefore(nav, dock.querySelector('.dock-right'));
    document.body.insertBefore(weekly, document.querySelector('.app-body'));
    ['hwHead', 'hwGround', 'hwState', 'hwNeeds', 'hwScreen', 'hwCrt'].forEach((id) => document.getElementById(id)?.remove());
    unletter();
    document.querySelectorAll('.hw-lk, .hw-lamp, .hw-conn, .hw-tear, .hw-radar, .hw-anchors').forEach((n) => n.remove());
    document.querySelectorAll('[data-hw-stamp]').forEach((n) => delete n.dataset.hwStamp);
    document.body.classList.remove('hw-screen-full', 'hw-screen-light', 'hw-screen-clean', 'hw-asleep');
    shownPage = '';
  }
  function applyScreen() {
    const s = screen();
    SCREENS.forEach((x) => document.body.classList.toggle('hw-screen-' + x, x === s));
    const b = document.getElementById('hwScreen');
    if (!b) return;
    b.textContent = 'SCREEN: ' + SCREEN_LABEL[s];
    delete b.dataset.hwMark;
    letter(b, INK, 11);
  }

  /* ---- the grounds: drawn to half resolution, redrawn on page change and resize ---- */
  const GROUND = {
    flow: ['#ffd23a', '#ffc414', '#ffb800', '#f7a600', '#e08f00'],
    proj: ['#33402c', '#28341f', '#1d2818', '#141d11', '#0b120a'],
    khaki: ['#cdc9a4', '#bdb98f', '#aca77c', '#98936a', '#827d57']
  };
  function drawGround() {
    const c = document.getElementById('hwGround');
    if (!c) return;
    const W = c.width = Math.ceil(innerWidth / 2), H = c.height = Math.ceil(innerHeight / 2);
    const g = c.getContext('2d'), r = rng(77);
    const page = currentPage === 'workflow' ? 'flow' : currentPage === 'project' ? 'proj' : 'khaki';
    const shades = GROUND[page].map((h) => [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16)));
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const grid = Array.from({ length: 400 }, r);
    const at = (x, y) => grid[((x * 31 + y * 57) % 400 + 400) % 400];
    const noise = (x, y) => {
      const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y;
      return (at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - v) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * v;
    };
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = noise(x / 70, y / 60) * 2.1 + noise(x / 19, y / 15) * 1.1 + noise(x / 4, y / 4) * .5 + r() * .35;
        const q = Math.max(0, Math.min(4, Math.floor(v + BAYER[(y % 4) * 4 + x % 4] / 16 - .1)));
        const i = (y * W + x) * 4;
        img.data[i] = shades[q][0]; img.data[i + 1] = shades[q][1]; img.data[i + 2] = shades[q][2]; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);

    const project = page === 'proj' && getProject(currentProjectId);
    const word = (project ? project.name : currentPage === 'dashboard' ? 'WHAT NOW' : currentPage === 'workflow' ? 'MOVE IT' : currentPage).toUpperCase();
    if (page === 'flow') {
      g.fillStyle = 'rgba(69,69,62,.8)';
      for (let y = 0, j = 0; y < H; y += 6, j++) {
        for (let x = (j % 2) * 3.5; x < W; x += 7) {
          if (Math.abs((x - W * .8) / (W * .32)) + Math.abs((y - H * .74) / (H * .24)) < 1) g.fillRect(x | 0, y | 0, 5, 5);
        }
      }
    }
    if (page === 'proj') {
      g.strokeStyle = 'rgba(134,194,85,.3)';
      for (let i = 1; i < 13; i++) {
        g.beginPath();
        for (let a = 0; a <= 6.3; a += .1) {
          const q = i * 21 * (1 + .35 * Math.sin(a * 3 + i * .22) + .18 * Math.sin(a * 5));
          g.lineTo(W * .62 + Math.cos(a) * q, H * .72 + Math.sin(a) * q * .6);
        }
        g.stroke();
      }
    }
    g.fillStyle = page === 'proj' ? 'rgba(134,194,85,.17)' : 'rgba(11,11,9,.16)';
    g.font = '900 150px "Arial Black", Arial, sans-serif';
    g.save();
    g.translate(-8, H - 22);
    g.scale(Math.max(.55, Math.min(1.1, (W * 1.12) / g.measureText(word).width)), 1.25);
    g.fillText(word, 0, 0);
    g.restore();
    // scratches, specks and the two seams
    g.strokeStyle = 'rgba(11,11,9,.32)';
    for (let i = 0; i < 6; i++) { const x = r() * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - .5) * 160, H); g.stroke(); }
    g.strokeStyle = 'rgba(251,251,233,.5)';
    for (let i = 0; i < 50; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 22 - 6, y + r() * 9 - 4); g.stroke(); }
    g.fillStyle = INK;
    for (let i = 0; i < 330; i++) { const z = r() < .08 ? 2 : 1; g.fillRect(r() * W | 0, r() * H | 0, z, z); }
    [.52, .545, .86, .9].forEach((f) => g.fillRect(0, H * f | 0, W, 1));
    g.fillRect(W * .985 | 0, 0, 1, H);
  }
  function drawBand() {
    const c = document.querySelector('#hwHead .hw-band');
    if (!c) return;
    const W = c.width = Math.ceil(innerWidth / 2), H = c.height = 61;
    const g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    const shape = (o, fill) => {
      const a = 262 + o, b = 345 + o;
      g.fillStyle = fill;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 24 + o * .45);
      g.lineTo(b + 20, 24 + o * .45);
      g.bezierCurveTo(b - 22, 24 + o * .45, a + 28, 51 + o * .45, a - 14, 51 + o * .45);
      g.lineTo(0, 51 + o * .45); g.fill();
    };
    shape(9, INK); shape(7.5, '#e4e4da'); shape(4, '#8b8b80'); shape(0, INK);
    const r = rng(9);
    g.fillStyle = 'rgba(164,164,150,.55)';
    for (let i = 0; i < 150; i++) g.fillRect(r() * W | 0, r() * 48 | 0, r() < .2 ? 3 : 1, 1);
  }
  function tear() {
    if (still() || screen() === 'clean' || document.hidden) return;
    for (let i = 0; i < 3; i++) {
      const n = make('div', 'hw-tear', document.body);
      n.style.top = 15 + Math.random() * 70 + '%';
      n.style.height = 2 + Math.random() * 7 + 'px';
      n.animate([{ transform: 'translateX(-30px)', opacity: .22 }, { transform: 'translateX(24px)', opacity: .12 }, { transform: 'none', opacity: 0 }],
        { duration: 190, delay: i * 30, fill: 'backwards' }).finished.then(() => n.remove(), () => n.remove());
    }
  }

  /* ---- what is added to the drawn pages ---- */
  const keyOf = (n) => (n.className.match(/\bstat-(\w+)/) || [])[1];
  function cards() {
    document.querySelectorAll('.part, .prow').forEach((n) => {
      const key = keyOf(n);
      if (n.dataset.hwStamp !== (STAMP[key] || '')) n.dataset.hwStamp = STAMP[key] || '';
      if (n.classList.contains('part')) {
        if (!n.querySelector(':scope > .hw-lk')) make('span', 'hw-lk', n).setAttribute('aria-hidden', 'true');
        const meta = n.querySelector('.part-meta');
        if (key === 'black' && meta && !meta.querySelector('.hw-lamp')) meta.prepend(make('i', 'hw-lamp'));
      }
    });
    document.querySelectorAll('.stat-pill').forEach((n) => {
      const late = n.classList.contains('k-black'), quiet = n.classList.contains('k-done') || n.classList.contains('k-none');
      const colour = { red: '#ff5a4b', orange: ORANGE, yellow: '#ffc60a', green: '#86c255', blue: '#62b4d8' }[(n.className.match(/\bk-(\w+)/) || [])[1]];
      letter(n, late ? INK : quiet ? CREAM : colour || CREAM, 11);
    });
    document.querySelectorAll('.nav-bar .nav-label').forEach((n) => letter(n, INK, 8));
    document.querySelectorAll('.plist-head').forEach((n) => letter(n, CREAM, 14));
    document.querySelectorAll('.cal-names > span').forEach((n) => letter(n, INK, 9));
  }
  // short bars between project tiles that sit side by side
  function connectors() {
    const grid = document.getElementById('dashGrid');
    if (!grid || currentPage !== 'dashboard') return;
    const tiles = [...grid.querySelectorAll(':scope > [data-mod^="project:"]')];
    const spots = [];
    tiles.forEach((a) => {
      const next = tiles.find((b) => b.offsetTop === a.offsetTop && b.offsetLeft > a.offsetLeft && b.offsetLeft - (a.offsetLeft + a.offsetWidth) < 60);
      if (next) spots.push([a.offsetLeft + a.offsetWidth, a.offsetTop + 74, next.offsetLeft - a.offsetLeft - a.offsetWidth]);
    });
    const want = JSON.stringify(spots);
    if (grid.dataset.hwConn === want && grid.querySelectorAll('.hw-conn').length === spots.length) return;
    grid.dataset.hwConn = want;
    grid.querySelectorAll('.hw-conn').forEach((n) => n.remove());
    spots.forEach(([x, y, w]) => {
      const i = make('i', 'hw-conn', grid);
      i.setAttribute('aria-hidden', 'true');
      Object.assign(i.style, { left: x + 'px', top: y + 'px', width: w + 'px' });
    });
  }

  /* How the week felt, as a radar: a spoke a day, a shape a rating. */
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    if (parent) parent.appendChild(n);
    return n;
  };
  function radar() {
    const host = document.getElementById('dashRatings');
    if (!host || host.querySelector('.hw-radar')) return;
    const rated = activeMetrics().filter((m) => m.kind === 'scale');
    if (!rated.length || !host.querySelector('.ch-legend')) return;
    const keys = tileWeekDays('ratings');
    const series = rated.map((m) => ({ metric: m, points: metricSeries(m.id, 7, tileWeekEnd('ratings')) }));
    const { lo, hi } = chartBounds(series) || { lo: 1, hi: 10 };
    const root = svg('svg', { viewBox: '0 0 180 168', class: 'hw-radar', role: 'img', 'aria-label': 'Ratings for the week' });
    const spoke = (i, far) => {
      const a = (i / keys.length) * Math.PI * 2 - Math.PI / 2;
      return [90 + Math.cos(a) * far, 84 + Math.sin(a) * far];
    };
    const ring = (far) => keys.map((_, i) => spoke(i, far).join(',')).join(' ');
    svg('circle', { cx: 90, cy: 84, r: 80, class: 'hw-dish' }, root);
    svg('circle', { cx: 90, cy: 84, r: 59, class: 'hw-face' }, root);
    svg('polygon', { points: ring(54), class: 'hw-web' }, root);
    svg('polygon', { points: ring(27), class: 'hw-web is-inner' }, root);
    keys.forEach((key, i) => {
      const [x, y] = spoke(i, 54), [lx, ly] = spoke(i, 70);
      svg('line', { x1: 90, y1: 84, x2: x, y2: y, class: 'hw-web' }, root);
      const t = svg('text', { x: lx, y: ly + 4, class: 'hw-day' }, root);
      t.textContent = dayNum(key);
      svg('title', {}, t).textContent = prettyDate(key);
    });
    series.forEach((sr) => {
      const g = svg('g', { class: 'hw-series tint-' + sr.metric.color }, root);
      const spots = sr.points.map((p, i) => (p.value === null ? null
        : spoke(i, 8 + 46 * ((p.value - lo) / Math.max(1e-6, hi - lo))))).filter(Boolean);
      if (spots.length > 2) svg('polygon', { points: spots.map((s) => s.join(',')).join(' ') }, g);
      sr.points.forEach((p, i) => {
        if (p.value === null) return;
        const [x, y] = spoke(i, 8 + 46 * ((p.value - lo) / Math.max(1e-6, hi - lo)));
        const dot = svg('circle', { cx: x, cy: y, r: 3 }, g);
        svg('title', {}, dot).textContent = `${sr.metric.name}: ${niceNum(p.value)}, ${prettyDate(keys[i])}`;
      });
    });
    host.insertBefore(root, host.querySelector('.ch-legend'));
  }

  /* Daily anchors as lettered squares: a row an anchor, a square a day. */
  function anchors() {
    const host = document.getElementById('dashHabits');
    if (!host || host.querySelector('.hw-anchors')) return;
    const bools = activeMetrics().filter((m) => m.kind === 'bool');
    const days = tileWeekDays('habits');
    if (!bools.length || !host.querySelector('.stack-wrap')) return;
    const box = make('div', 'hw-anchors', host);
    bools.forEach((m) => {
      make('span', 'hw-anchor-name', box).textContent = m.name;
      days.forEach((date) => {
        const done = bools.filter((x) => logValue(x.id, date) === 1).length;
        const b = make('button', 'hw-square' + (logValue(m.id, date) === 1 ? ' on' : ''), box);
        b.type = 'button';
        b.textContent = 'SMTWTFS'[weekdayOf(date)];
        b.title = `${prettyDate(date)} \u2014 ${done} of ${bools.length}`;
        b.setAttribute('aria-label', `${m.name}, ${prettyDate(date)}: ${logValue(m.id, date) === 1 ? 'done' : 'not done'}`);
        b.onclick = () => { logDay = date; showPage('log'); };
      });
    });
  }

  function titleAndStrip() {
    const title = document.getElementById('hwTitle');
    if (!title) return;
    const project = currentPage === 'project' && getProject(currentProjectId);
    const name = project ? project.name : currentPage.charAt(0).toUpperCase() + currentPage.slice(1);
    if (title.textContent !== name) { title.textContent = name; title.title = name; }

    const parts = (state.projects || []).flatMap((p) => subtasksOf(p.id));
    const count = (key) => parts.filter((t) => statusOf(t).key === key && (key !== 'red' || statusOf(t).label === 'Start now')).length;
    const bits = [];
    if (count('black')) bits.push(count('black') + ' behind');
    if (count('red')) bits.push(count('red') + ' to start now');
    if (count('orange')) bits.push(count('orange') + ' with no time to spare');
    words(document.getElementById('hwNeeds'), bits.join('  /  ') || 'Nothing urgent', ORANGE);
    // the sync line says what is really happening; signed out, saving is local
    const sync = document.getElementById('syncStatus');
    const signedIn = !document.getElementById('accountRow').classList.contains('hidden');
    const state_ = document.getElementById('hwState');
    words(state_, (signedIn && sync.textContent.trim()) || 'Saved', INK);
    state_.title = signedIn ? sync.title : '';
  }
  // swaps the words under a label only when they change
  function words(node, text, colour) {
    let span = node.querySelector('.hw-words');
    if (span && span.textContent === text) return;
    node.textContent = '';
    span = make('span', 'hw-words', node);
    span.textContent = text;
    if (text) node.appendChild(pixels(text.toUpperCase(), colour, 11));
  }

  function decorate() {
    queued = false;
    if (!on) return;
    const page = currentPage + (currentPage === 'project' ? currentProjectId : '');
    if (page !== shownPage) {
      const first = !shownPage;
      shownPage = page;
      drawGround();
      if (!first) tear();
    }
    cards();
    if (currentPage === 'dashboard') { radar(); anchors(); connectors(); }
    titleAndStrip();
    watcher.takeRecords();                 // our own additions are not news
  }
  function later() {
    if (queued) return;
    queued = true;
    queueMicrotask(decorate);
  }
  let resizing = 0;
  function resized() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => { drawGround(); drawBand(); connectors(); });
  }
  const slept = () => document.body.classList.toggle('hw-asleep', document.hidden);

  function set(want) {
    if (want === on) { if (on) later(); return; }
    on = want;
    if (!on) {
      watcher.disconnect();
      window.removeEventListener('resize', resized);
      document.removeEventListener('visibilitychange', slept);
      demolish();
      return;
    }
    build();
    watcher = watcher || new MutationObserver(later);
    watcher.observe(document.querySelector('.app-body'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', resized);
    document.addEventListener('visibilitychange', slept);
    applyScreen();
    drawBand();
    later();
  }
  return { set };
})();
