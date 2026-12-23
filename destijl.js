'use strict';
/* ============================================================
   The De Stijl theme: the dashboard is one painting. Black lines run between
   the tiles, and every part has a painting of its own with a plane for each
   step: a step that is done gets its colour, and a part that is behind hangs
   on the diagonal. The plane at the top right shows how things stand.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The paintings themselves are in destijl-art.js.
   ============================================================ */
const DeStijl = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- a choice kept on this device ---- */
  const ground = ThemeKit.choice('dsGround', ['white', 'black']);
  const groups = () => [['Ground', 'dsGround', [['white', 'White'], ['black', 'Black']],
    { get: ground.get, set: (v) => { ground.set(v); dress(); watch.later(); } }]];
  const dress = () => document.body.classList.toggle('ds-black', ground.get() === 'black');

  /* ---- a part's painting: kept between redraws, and painted again when its work or its frame changes ---- */
  const LINES = { card: 4, need: 5, hero: 8, row: 4, panel: 7 };
  const hung = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = hung.get(id);
    if (!has) {
      const node = make('span', 'ds-dz');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node);
      hung.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .ds-dz')?.remove();
      host.prepend(has.node);
    }
    waiting.set(has, [kind, part]);
  }
  // painted in the frame, when the size of each is known: a line is as thick across as it is down
  function paint() {
    const sizes = [...waiting].map(([has, [kind, part]]) => [has, kind, part, has.node.clientWidth, has.node.clientHeight]);
    waiting.clear();
    sizes.forEach(([has, kind, part, w, h]) => {
      if (!w || !h) return;
      const { key } = statusOf(part), steps = stepsOf(part), tilt = key === 'black';
      const count = steps.length || 1, done = part.done ? count : steps.filter((s) => s.done).length;
      const work = [count, done, tilt].join(), sign = [work, w, h].join();
      if (has.sign === sign) return;
      const { node } = has, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      top.style.backgroundImage = DeStijlArt.painting(part.id, count, done, tilt, w, h, LINES[kind]);
      if (!was) return;
      // the new planes are drawn over the old ones from the left, as with a wide brush
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      top.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }], { duration: 420, easing: 'cubic-bezier(.3,0,.2,1)' }).finished.then(gone, gone);
    });
  }

  function cards() {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (part) picture(card, flow ? 'w' : 'c', 'card', part);
    });
  }
  function rows() {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (part) picture(row, 'r', 'row', part);
    });
  }

  /* ---- headings: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const big = head.querySelector(':scope > .ds-pct') || make('span', 'ds-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  function needs() {
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (!part) return;
      picture(card, first ? 'h' : 'n', first ? 'hero' : 'need', part);
      // a step's mark has the colour of its plane
      if (first && stepsOf(part).length <= 12) card.querySelectorAll('.nw-steps li').forEach((li, i) => li.style.setProperty('--plane', DeStijlArt.colour(part.id, i)));
    });
  }

  /* ---- the side panel: the part's painting and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .ds-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('ds-has');
    }
    if (top.className !== 'ds-top stat-' + key) top.className = 'ds-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part);
  }

  /* ---- the page's own lines: those between the tiles run on to its edges ---- */
  const LINE = 10, EDGE = ['WHITE', 'RED', 'WHITE', 'BLUE', 'YELLOW'];
  let frame = null, drawn = '';
  function unframe() { frame?.remove(); frame = null; drawn = ''; }
  function lines() {
    const page = { dashboard: '.dash-body', workflow: '.wf-board', project: '.plist' }[currentPage] && document.getElementById('page-' + currentPage);
    const box = page && page.querySelector({ dashboard: '.dash-body', workflow: '.wf-board', project: '.plist' }[currentPage]);
    if (!box || !box.offsetWidth) { unframe(); return; }
    const at = (n) => { let x = 0, y = 0; for (let m = n; m && m !== page; m = m.offsetParent) { x += m.offsetLeft; y += m.offsetTop; } return [x, y, n.offsetWidth, n.offsetHeight]; };
    const [x, y, w, h] = at(box), wide = page.clientWidth, top = y - LINE, right = x + w, end = Math.min(y + h, page.scrollHeight - LINE);
    // the tiles at the left and right edges: their lower lines go on into the margin
    const tiles = currentPage === 'dashboard' ? [...document.querySelectorAll('#dashGrid > [data-mod], .dash-rail > *')].filter((n) => n.offsetWidth).map(at) : [];
    const cuts = (touch) => [...new Set(tiles.filter(touch).map((t) => Math.round(t[1] + t[3])))].filter((c) => c < end - 20).sort((a, b) => a - b);
    // the top right plane is as wide as the tile or column below it
    const above = currentPage === 'workflow' ? [...box.children].map(at) : tiles.filter((t) => t[1] < y + 20);
    const last = above.length > 1 ? above.reduce((a, b) => (b[0] > a[0] ? b : a))[0] - LINE : 0;
    const first = needsNow(todayKey())[0], key = first ? statusOf(first).key : 'done';
    const plane = { black: 'INK', red: 'RED', orange: 'YELLOW', yellow: 'YELLOW', blue: 'BLUE' }[key] || 'WHITE';
    const ink = [[0, top, wide, LINE], [x - LINE, top, LINE, end - top + LINE], [right, top, LINE, end - top + LINE], [0, end, wide, LINE]], paint = [];
    if (last > wide * .5) { ink.push([last, 0, LINE, top]); paint.push([last + LINE, 0, wide - last - LINE, top, plane]); }
    const side = (from, size, list, turn) => {
      if (size < 3) return;
      [y].concat(list.map((c) => c + LINE)).forEach((a, i) => {
        const b = list[i] ?? end;
        if (i < list.length) ink.push([from, b, size, LINE]);
        paint.push([from, a, size, b - a, EDGE[(i + turn) % EDGE.length]]);
      });
    };
    side(0, x - LINE, cuts((t) => t[0] < x + 4), 1);
    side(right + LINE, wide - right - LINE, cuts((t) => t[0] + t[2] > right - 4), 3);
    const sign = JSON.stringify([wide, end, ink, paint, currentPage]);
    if (sign === drawn && frame?.parentNode === page) return;
    drawn = sign;
    if (frame?.parentNode !== page) {
      frame?.remove();
      frame = make('div', 'ds-lines');
      frame.setAttribute('aria-hidden', 'true');
      page.prepend(frame);
    }
    const rect = ([a, b, c, d], fill) => (c > 0 && d > 0 ? `<path fill="${fill}" d="M${a} ${b}h${c}v${d}h${-c}z"/>` : '');
    frame.innerHTML = `<svg width="${wide}" height="${Math.round(end + LINE)}" shape-rendering="crispEdges">${paint.map((p) => rect(p, DeStijlArt[p[4]])).join('')}${ink.map((p) => rect(p, DeStijlArt.INK)).join('')}</svg>`;
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('ds-list', room >= 46);
    list.classList.toggle('ds-three', room >= 64);
    list.classList.toggle('ds-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('ds'); }
    if (currentPage === 'workflow') cards();
    if (currentPage === 'project') rows();
    panel();
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  function measured() {
    measuring = 0;
    if (!on) return;
    paint();
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('ds'); }
    lines();
    watch.settle();
  }
  const resized = () => { if (on) watch.later(); };

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      window.removeEventListener('resize', resized);
      unframe();
      document.querySelectorAll('.ds-dz, .ds-pct, .ds-top, .ds-week, .ds-anchors').forEach((n) => n.remove());
      document.querySelectorAll('.nw-steps li').forEach((n) => { n.style.removeProperty('--plane'); if (!n.getAttribute('style')) n.removeAttribute('style'); });
      ['ds-has', 'ds-barred', 'ds-list', 'ds-three', 'ds-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove('ds-black');
      hung.clear();
      waiting.clear();
      return;
    }
    dress();
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { rows(); panel(); paint(); } } };
})();
ThemeKit.register('destijl', DeStijl);
