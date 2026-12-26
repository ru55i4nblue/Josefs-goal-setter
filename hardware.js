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
  let on = false, shownPage = '';

  const { make, still, rng, hash } = ThemeKit;
  const screen = () => {
    const s = localStorage.getItem('hwScreen');
    return SCREENS.includes(s) ? s : 'light';
  };
  const { pixels, letter, unletter } = ThemeKit.lettering('hw', 'Verdana, "DejaVu Sans", sans-serif');

  /* ---- the casing ---- */
  function build() {
    const head = make('div', 'hw-head');
    head.id = 'hwHead';
    make('canvas', 'hw-band', head).setAttribute('aria-hidden', 'true');
    const badge = make('button', 'hw-badge', head);
    badge.id = 'hwMark';
    badge.type = 'button';
    badge.setAttribute('aria-label', 'Replay the start screen');
    badge.title = 'Replay the start screen';
    badge.onclick = () => { if (!thrice()) startScreen(); };
    badge.appendChild(pixels('JAID', CREAM, 18));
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
    ['gr', 'ap', 'sl', 'vg'].forEach((k) => make('i', 'hw-' + k, crt));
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
    if (lift) lift();
    finished = null;
    const nav = document.querySelector('.nav-bar'), weekly = document.querySelector('.weekly-bar-wrap');
    const head = document.getElementById('hwHead');
    if (!head) return;
    const dock = document.querySelector('.dock');
    dock.insertBefore(nav, dock.querySelector('.dock-right'));
    document.body.insertBefore(weekly, document.querySelector('.app-body'));
    ['hwHead', 'hwGround', 'hwState', 'hwNeeds', 'hwScreen', 'hwCrt'].forEach((id) => document.getElementById(id)?.remove());
    unletter();
    document.querySelectorAll('.hw-lk, .hw-lamp, .hw-conn, .hw-tear, .hw-radar, .hw-anchors, .hw-info, .hw-mapbox, .hw-stamp').forEach((n) => n.remove());
    document.querySelectorAll('[data-hw-lamp]').forEach((n) => delete n.dataset.hwLamp);
    document.querySelectorAll('[data-hw-stamp]').forEach((n) => delete n.dataset.hwStamp);
    document.body.classList.remove('hw-screen-full', 'hw-screen-light', 'hw-screen-clean');
    shownPage = '';
    drawn.clear();
    delete kept['hw-info'];
    delete kept['hw-mapbox'];
    delete kept['hw-mapbox hw-mapdash'];
  }
  function applyScreen() {
    const s = screen();
    SCREENS.forEach((x) => document.body.classList.toggle('hw-screen-' + x, x === s));
    const b = document.getElementById('hwScreen');
    if (!b) return;
    b.textContent = 'Screen: ' + SCREEN_LABEL[s];
    b.title = 'Screen: full CRT, light CRT or clean';
    delete b.dataset.hwMark;
    key(b, SCREEN_LABEL[s]);
  }
  /* The keys at the right of the strip are lettered like its left end. A symbol
     would be the one drawn thing in the row, so it goes, and what is on or off
     says so with a lamp. The full words stay for whoever reads the page. */
  function key(b, text) {
    const words = (b.querySelector('.hw-words') || b).textContent.trim();
    const lamp = /: (on|off)$/.exec(words);
    if (lamp) b.dataset.hwLamp = lamp[1];
    letter(b, CREAM, 11, text || words.replace(/^[^\p{L}]+/u, '').replace(/: (on|off)$/, '').replace(/^(Current|Theme:) /, ''));
  }
  function keys() {
    document.querySelectorAll('.dock-right .sidebar-btn').forEach((b) => key(b));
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
    const word = (project ? project.name : currentPage === 'dashboard' ? 'WHAT NOW' : currentPage === 'workflow' ? 'MOVE IT' : currentPage === 'newproject' ? 'BUILD IT' : currentPage).toUpperCase();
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

  function titleAndStrip() {
    const title = document.getElementById('hwTitle');
    if (!title) return;
    const project = currentPage === 'project' && getProject(currentProjectId);
    const name = project ? project.name : currentPage === 'newproject' ? 'New project' : currentPage.charAt(0).toUpperCase() + currentPage.slice(1);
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
    words(state_, loadFailed ? 'Not saving' : (signedIn && sync.textContent.trim()) || 'Saved', INK);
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

  /* ---- the Information box and the territory map ---- */
  const FILL = { black: '#ff3b2b', red: '#ff5a4b', orange: ORANGE, yellow: '#ffc60a', green: '#86c255', blue: '#62b4d8', none: CREAM, done: '#8b8768' };
  const MOST = 4, LEAST = 12;              // sentences in the box, hexagons to a region
  const allParts = () => (state.projects || []).flatMap((p) => subtasksOf(p.id));

  // what the box says, most urgent first
  function sentences(parts) {
    const byEnd = (a, b) => String(endOf(a) || '9').localeCompare(String(endOf(b) || '9'));
    const of = (test) => parts.filter((t) => !t.done && test(statusOf(t))).sort(byEnd);
    const stop = (text) => (/[.!?…]$/.test(text) ? text : text + '.');
    return [
      ...of((s) => s.key === 'black').map((part) => {
        const left = timeLeft(part), next = stepsOf(part).find((x) => !x.done);
        return { part, rest: ` is ${/ over$/.test(left) ? left : 'behind'}.` + (next ? ` Next: ${stop(next.title)}` : '') };
      }),
      ...of((s) => s.label === 'Start now').map((part) => ({ part, rest: ' should start now.' })),
      ...of((s) => s.key === 'orange').map((part) => ({ part, rest: ' has no slack.' + (timeLeft(part) ? ` ${timeLeft(part)}.` : '') }))
    ];
  }

  // one island of hexagons; its coast comes from the seed alone
  function land(W, H, R, seed) {
    const r = rng(seed), dx = R * Math.sqrt(3), dy = R * 1.5, cells = [];
    for (let i = 0; i < 8; i++) r();
    const coast = Array.from({ length: 9 }, () => .72 + r() * .3);
    for (let row = 0, y = R; y < H - R / 2; row++, y += dy) {
      for (let x = R + (row % 2) * dx / 2; x < W - R / 2; x += dx) {
        const u = (x - W / 2) / (W / 2), v = (y - H / 2) / (H / 2);
        const at = ((Math.atan2(v, u) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * 9;
        const i = Math.floor(at) % 9, f = at - Math.floor(at);
        const limit = coast[i] * (1 - f) + coast[(i + 1) % 9] * f + (r() - .5) * .14;
        if (Math.hypot(u, v) < limit) cells.push({ x, y, j: r() - .5 });
      }
    }
    return cells;
  }
  // cut the island into equal shares, always across its longer side
  function split(cells, ids, out) {
    if (ids.length === 1) { out.set(ids[0], cells); return out; }
    const span = (k) => Math.max(...cells.map((c) => c[k])) - Math.min(...cells.map((c) => c[k]));
    const k = span('x') >= span('y') ? 'x' : 'y';
    const half = Math.floor(ids.length / 2), take = Math.round(cells.length * half / ids.length);
    const sorted = cells.slice().sort((a, b) => (a[k] + a.j * 26) - (b[k] + b.j * 26));
    split(sorted.slice(0, take), ids.slice(0, half), out);
    split(sorted.slice(take), ids.slice(half), out);
    return out;
  }
  // which parts get ground when there is not room for all of them
  function chosen(parts, room) {
    if (parts.length <= room) return parts;
    const when = (p) => String(startOf(p) || '9999');
    return parts.slice().sort((a, b) => (a.done - b.done) || when(a).localeCompare(when(b))).slice(0, room);
  }
  const progressWords = (part) => {
    const s = stepProgress(part);
    return part.done ? 'done' : s.total ? `${s.done} of ${s.total} ${s.total === 1 ? 'step' : 'steps'} done` : 'no steps yet';
  };
  const drawn = new Map();                 // hexagons filled last time, to animate only the new ones

  function territory(parts, seedText, W, H, R, where) {
    const cells = land(W, H, R, hash(seedText));
    const shown = chosen(parts, Math.floor(cells.length / LEAST));
    const box = make('div', 'hw-map');
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Territory map: a region for each part, filled as its steps are finished' }, box);
    for (let x = 0; x < W; x += 22) svg('path', { d: `M${x} 0V${H}`, class: 'hw-grid' }, root);
    for (let y = 0; y < H; y += 22) svg('path', { d: `M0 ${y}H${W}`, class: 'hw-grid' }, root);
    const caption = make('p', 'hw-caption', box);
    const rest = 'Steps done = ground taken' + (parts.length > shown.length ? ` · ${parts.length - shown.length} left out` : '');
    caption.textContent = rest;
    const corners = Array.from({ length: 6 }, (_, i) => {
      const a = i * Math.PI / 3 + Math.PI / 6;
      return `${(Math.cos(a) * R * .93).toFixed(1)},${(Math.sin(a) * R * .93).toFixed(1)}`;
    }).join(' ');
    if (!shown.length) {
      cells.forEach((c) => svg('polygon', { points: corners, transform: `translate(${c.x.toFixed(1)},${c.y.toFixed(1)})`, class: 'hw-bare' }, root));
      return box;
    }
    const regions = split(cells, shown.map((p) => p.id).sort((a, b) => hash(a) - hash(b) || a.localeCompare(b)), new Map());
    shown.forEach((part) => {
      const region = regions.get(part.id);
      const mx = region.reduce((s, c) => s + c.x, 0) / region.length, my = region.reduce((s, c) => s + c.y, 0) / region.length;
      region.sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my) || a.y - b.y || a.x - b.x);
      const steps = stepProgress(part);
      const filled = part.done ? region.length : steps.done ? Math.max(1, Math.round(region.length * steps.done / steps.total)) : 0;
      const colour = FILL[statusOf(part).key] || CREAM;
      const name = `${part.title}: ${progressWords(part)}`;
      const g = svg('g', { class: 'hw-region', tabindex: 0, role: 'button', 'aria-label': name, 'data-id': part.id, 'data-filled': filled, 'data-cells': region.length }, root);
      svg('title', {}, g).textContent = name;
      const before = drawn.get(where + part.id);
      region.forEach((c, i) => {
        const hex = svg('polygon', { points: corners, transform: `translate(${c.x.toFixed(1)},${c.y.toFixed(1)})`,
          fill: i < filled ? colour : '#0f2a18', stroke: i < filled ? '#06120a' : colour }, g);
        if (i >= filled) hex.setAttribute('class', 'hw-open');
        else if (before !== undefined && i >= before && moving()) {
          hex.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100, delay: (i - before) * (480 / (filled - before)), fill: 'backwards' });
        }
      });
      drawn.set(where + part.id, filled);
      const say = () => { caption.textContent = name; };
      const hush = () => { caption.textContent = rest; };
      g.addEventListener('pointerenter', say);
      g.addEventListener('focus', say);
      g.addEventListener('pointerleave', hush);
      g.addEventListener('blur', hush);
      g.addEventListener('click', () => openPart(part.id));
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPart(part.id); }
      });
    });
    return box;
  }

  // rebuild a block only when what it shows has changed, and keep the keyboard's place
  const kept = {};                         // the last block built, which a page redraw throws away
  function place(host, cls, data, build) {
    let box = kept[cls];
    const sign = JSON.stringify(data);
    const current = box && box.dataset.sign === sign;
    if (current && box === host.lastElementChild) return;
    const active = box && box.contains(document.activeElement) ? document.activeElement.getAttribute('data-id') : null;
    if (current) host.appendChild(box);     // the same nodes, so a fill in progress carries on
    else {
      if (box) box.remove();
      box = kept[cls] = make('section', cls, host);
      box.dataset.sign = sign;
      build(box);
    }
    if (active) box.querySelector(`[data-id="${CSS.escape(active)}"]`)?.focus({ preventScroll: true });
  }
  const mapData = (parts) => parts.map((p) => [p.id, p.title, stepProgress(p).done, stepProgress(p).total, p.done, statusOf(p).key, startOf(p)]);

  function information() {
    const host = document.getElementById('page-dashboard');
    const parts = allParts(), lines = sentences(parts);
    const seed = (state.projects || []).map((p) => p.id).sort().join();
    // "Needs you now" says these things itself: then only the map stays, full width
    const needs = state.settings.showNeeds !== false;
    kept[needs ? 'hw-info' : 'hw-mapbox hw-mapdash']?.remove();
    if (needs) {
      place(host, 'hw-mapbox hw-mapdash', mapData(parts), (box) => box.appendChild(territory(parts, seed, 900, 300, 9, 'd')));
      return;
    }
    place(host, 'hw-info', [todayKey(), lines.map((l) => [l.part.id, l.part.title, l.rest]), mapData(parts)], (box) => {
      const say = make('div', 'hw-say', box);
      make('h2', 'hw-tag', say).textContent = 'Information';
      lines.slice(0, MOST).forEach(({ part, rest }) => {
        const p = make('p', '', say);
        const name = make('button', 'hw-name', p);
        name.type = 'button';
        name.dataset.id = part.id;
        name.textContent = part.title;
        name.onclick = () => openPart(part.id);
        p.appendChild(document.createTextNode(rest));
      });
      if (!lines.length) make('p', '', say).textContent = 'Nothing is urgent today.';
      if (lines.length > MOST) {
        const more = make('button', 'hw-more', say);
        more.type = 'button';
        more.dataset.id = 'more';
        more.textContent = `and ${lines.length - MOST} more`;
        more.onclick = () => showPage('workflow');
      }
      box.appendChild(territory(parts, seed, 380, 260, 8, 'd'));
    });
  }
  function projectMap() {
    const host = document.getElementById('page-project');
    const project = getProject(currentProjectId);
    if (!project) return;
    const parts = subtasksOf(project.id);
    place(host, 'hw-mapbox', mapData(parts), (box) => box.appendChild(territory(parts, project.id, 900, 300, 9, 'p')));
  }

  /* ---- the start screen ----
     Laid over the app while it starts underneath; it delays nothing. Once for
     each time the window is opened: a reload keeps the session and skips it. */
  let lift = null;
  function startScreen() {
    if (!on) return;
    if (lift) lift();
    const parts = allParts(), projects = (state.projects || []).length;
    const late = parts.filter((t) => statusOf(t).key === 'black').length;
    const box = make('button', 'hw-boot' + (still() ? ' is-still' : ''), document.body);
    box.id = 'hwBoot';
    box.type = 'button';
    box.setAttribute('aria-label', 'Skip the start screen');
    const left = make('span', 'hw-boot-a', box), right = make('span', 'hw-boot-b', box);
    [`${parts.length} ${parts.length === 1 ? 'task' : 'tasks'} loaded`, `${projects} ${projects === 1 ? 'project' : 'projects'}`, `${late} behind`,
      new Date().toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })].forEach((text, i) => {
      const line = make('span', 'hw-boot-line', left);
      make('span', 'hw-words', line).textContent = text;
      line.appendChild(pixels(text.toUpperCase(), CREAM, 12));
      line.style.animationDelay = 180 + i * 190 + 'ms';
    });
    make('span', 'hw-boot-mark', right).textContent = 'JAID';
    make('i', 'hw-boot-bar', make('span', 'hw-boot-track', right));
    right.appendChild(pixels('JAID STARTING UP. CLICK TO SKIP.', INK, 10));

    const before = document.activeElement;
    const key = (e) => { e.preventDefault(); e.stopImmediatePropagation(); end(); };
    const end = () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', key, true);
      lift = null;
      if (!box.isConnected) return;
      const had = document.activeElement === box;
      box.remove();
      if (had && before && before.isConnected) before.focus({ preventScroll: true });
      tear();
    };
    const timer = setTimeout(end, still() ? 900 : 1600);
    window.addEventListener('keydown', key, true);
    box.onclick = () => { end(); thrice(); };
    lift = end;
    box.focus({ preventScroll: true });
  }

  /* ---- the opening, for whoever finds it ----
     Three quick presses on the GS badge, or the letters E V A typed outside a
     text field. Any key or press ends it. */
  let presses = [], typed = '', film = null;
  function thrice() {
    const now = performance.now();
    presses = [...presses.filter((at) => now - at < 1200), now];
    if (presses.length < 3) return false;
    presses = [];
    opening();
    return true;
  }
  function spelled(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) { typed = ''; return; }
    typed = (typed + e.key.toLowerCase()).slice(-3);
    if (typed === 'eva') { typed = ''; opening(); }
  }
  function told() {
    const today = todayKey(), words = (t) => {
      const { key, label } = statusOf(t), steps = stepsOf(t), at = steps.find((s) => !s.done), left = timeLeft(t).replace('Starts tomorrow', 'Starts in 1 day'), n = /\d+(?= days?)/.exec(left);
      return { name: t.title || 'Untitled', project: getProject(t.parentId)?.name || '', key, label, done: !!t.done, steps: steps.length, stepsDone: steps.filter((s) => s.done).length, step: at ? at.title : '',
        quiet: quietDays(t, today), kanji: ThemeKit.japanese[label] || '', n: n ? n[0] : left ? '0' : steps.length ? steps.filter((s) => s.done).length + '/' + steps.length : '?', unit: n ? left.replace(/^Starts in \d+ (days?)$/, '$1 to start').replace(/^\d+ /, '') : left || (steps.length ? 'steps done' : 'no dates'), end: t.startedOn && !t.done && endOf(t) };
    };
    const projects = (state.projects || []).map((p) => ({ name: p.name || 'Untitled', parts: subtasksOf(p.id).map(words) })), all = projects.flatMap((p) => p.parts);
    const first = needsNow(today)[0], pressing = byColour(allParts().filter((t) => !t.done)), open = [...pressing.filter((t) => t.id === first?.id), ...pressing.filter((t) => t.id !== first?.id)].map(words), next = open.filter((t) => t.end).sort((a, b) => a.end.localeCompare(b.end))[0], days = next && daysBetween(today, next.end);
    const date = new Date(), nth = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5);
    return { projects, all: open, urgent: open, top: open[0] || null, open: open.length, done: all.length - open.length, stepsDone: all.reduce((sum, t) => sum + t.stepsDone, 0), episode: 'EPISODE:' + nth,
      time: next ? { n: Math.min(999, Math.abs(days)), late: days < 0, words: `${days < 0 ? 'DAYS OVER' : 'DAYS'}: ${next.name}` } : null,
      date: date.toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) };
  }
  function opening() {
    if (!on || film) return;
    if (lift) lift();
    const box = make('button', 'hw-film', document.body), before = document.activeElement;
    box.type = 'button';
    box.setAttribute('aria-label', 'Skip the opening');
    const canvas = make('canvas', '', box);
    canvas.setAttribute('aria-hidden', 'true');
    const end = () => {
      if (!film) return;
      film.stop();
      film = null;
      lift = null;
      window.removeEventListener('keydown', key, true);
      document.removeEventListener('visibilitychange', away);
      box.remove();
      if (before && before.isConnected) before.focus({ preventScroll: true });
      if (on) tear();
    };
    const key = (e) => { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) end(); }, away = () => { if (document.hidden) end(); };
    film = HwOpening.play(canvas, told(), still(), end);
    window.addEventListener('keydown', key, true);
    document.addEventListener('visibilitychange', away);
    box.onclick = end;
    lift = end;
    box.focus({ preventScroll: true });
  }

  function start() {
    if (!on || sessionStorage.getItem('hwStarted')) return;
    sessionStorage.setItem('hwStarted', '1');
    startScreen();
  }

  /* ---- DONE ----
     A part the owner has just finished. Changes from sync or the inbox call
     quiet() first, so they pass without it. */
  let finished = null;                     // part id -> done, as last seen
  function stamps() {
    const now = new Map(allParts().map((t) => [t.id, !!t.done]));
    const fresh = finished && [...now].some(([id, done]) => done && finished.get(id) === false);
    finished = now;
    if (!fresh || document.hidden || performance.now() - ownerAt > 900) return;
    document.querySelectorAll('.hw-stamp').forEach((n) => n.remove());
    const mark = make('div', 'hw-stamp', document.body);
    mark.textContent = 'DONE';
    mark.setAttribute('aria-hidden', 'true');
    const away = () => mark.remove();
    if (still()) { setTimeout(away, 700); return; }
    const at = (scale) => `translate(-50%, -50%) rotate(-9deg) scale(${scale})`;
    mark.animate([{ transform: at(2.4), opacity: 0 }, { transform: at(1), opacity: 1, offset: .22 }, { transform: at(1.02), opacity: 1, offset: .7 }, { transform: at(1), opacity: 0 }],
      { duration: 750, easing: 'ease-out' }).finished.then(away, away);
    document.querySelector('.app-body').animate([{ transform: 'none' }, { transform: 'translate(5px, -4px)' }, { transform: 'translate(-4px, 3px)' }, { transform: 'none' }],
      { duration: 150, delay: 150 });
  }

  function decorate() {
    if (!on) return;
    const page = currentPage + (currentPage === 'project' ? currentProjectId : '');
    if (page !== shownPage) {
      const first = !shownPage;
      shownPage = page;
      drawGround();
      if (!first) tear();
    }
    cards();
    stamps();
    if (currentPage === 'dashboard') { radar(); ThemeKit.anchors('hw'); connectors(); information(); }
    if (currentPage === 'project') projectMap();
    titleAndStrip();
    keys();
  }
  const watch = ThemeKit.watcher(decorate);
  let resizing = 0;
  function resized() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => { drawGround(); drawBand(); connectors(); });
  }

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      window.removeEventListener('resize', resized);
      window.removeEventListener('keydown', spelled);
      demolish();
      return;
    }
    build();
    watch.start();
    window.addEventListener('resize', resized);
    window.addEventListener('keydown', spelled);
    applyScreen();
    drawBand();
    watch.later();
  }
  return { set, start, listDrawn: () => { if (on) projectMap(); } };
})();
ThemeKit.register('hardware', Hardware);
