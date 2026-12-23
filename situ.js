'use strict';
/* ============================================================
   The Situationist theme: a city map cut into islands, and red arrows for the
   way. A part has an island for each of its steps, with an arrow from every one
   that is done to the next. At the top of the page there is an island for each
   project, in the order they need you.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The maps themselves are in situ-art.js.
   ============================================================ */
const Situ = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- choices kept on this device ---- */
  const ground = ThemeKit.choice('siGround', ['paper', 'lime']), first = ThemeKit.choice('siWay', ['on', 'off']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); watch.later(); } });
  const groups = () => [
    ['Ground', 'siGround', [['paper', 'Paper'], ['lime', 'Lime']], store(ground)],
    ['Where to first', 'siWay', [['on', 'On'], ['off', 'Off']], store(first)]
  ];
  function dress() {
    document.body.classList.toggle('si-lime', ground.get() === 'lime');
  }

  /* ---- a part's picture: kept between redraws, and made again when its work or its size changes ---- */
  // how small the blocks are, how wide the streets and the arrows, and how many islands at most
  const small = { goal: 26, street: 1.2, thick: 3.4, room: 1150, most: 6 };
  const LOOK = { card: small, need: { ...small, goal: 32, thick: 4 }, hero: { goal: 74, street: 2, thick: 8, room: 5200, most: 9 }, row: { ...small, thick: 3.2, room: 900 }, panel: { goal: 60, street: 1.8, thick: 6, room: 3600, most: 9 }, calm: { goal: 110, street: 2.4, thick: 8, room: 1, most: 1 } };
  const hung = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = hung.get(id);
    if (!has) {
      const node = make('span', 'si-dz');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node);
      hung.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .si-dz')?.remove();
      host.prepend(has.node);
    }
    waiting.set(has, [kind, part]);
  }
  // made in the frame, when the size of each is known
  function paint() {
    const sizes = [...waiting].map(([has, [kind, part]]) => [has, kind, part, has.node.clientWidth, has.node.clientHeight]);
    waiting.clear();
    sizes.forEach(([has, kind, part, w, h]) => {
      if (!w || !h) return;
      const key = part.done ? 'done' : statusOf(part).key, steps = stepsOf(part), count = steps.length || 1;
      const done = part.done ? count : Math.min(steps.filter((t) => t.done).length, count - (steps.length ? 0 : 1));
      const work = [key, count, done].join(), sign = [work, w, h].join();
      if (has.sign === sign) return;
      const { node } = has, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      const look = { ...LOOK[kind], colour: key === 'red' ? '#1b1917' : '#c8120f' };
      // every step ticked, but not finished yet: the last island is still to leave
      top.style.backgroundImage = SituArt.way(part.id, count, part.done ? count : Math.min(done, count - .01), key === 'black', w, h, look);
      if (!was) return;
      // the new arrow is drawn over the map as it was
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      top.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 460, easing: 'ease-in-out' }).finished.then(gone, gone);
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
      const big = head.querySelector(':scope > .si-pct') || make('span', 'si-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  function needs() {
    const calm = document.querySelector('#dashGrid > [data-mod="needs"] .nw-calm');
    if (calm) picture(calm, 'q', 'calm', { id: 'calm', done: true });
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (!part) return;
      picture(card, first ? 'h' : 'n', first ? 'hero' : 'need', part);
    });
  }

  /* ---- the side panel: the part's picture and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .si-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('si-has');
    }
    if (top.className !== 'si-top stat-' + key) top.className = 'si-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part);
  }

  /* ---- the way for the top of the page: the projects in the order they need you ---- */
  const CELL = 106, HIGH = 32, RANK = ['black', 'red', 'orange', 'yellow', 'blue', 'green', 'none'];
  let route = null, shown = '';
  function unwrite() { route?.remove(); route = null; shown = ''; }
  function write() {
    const page = first.get() === 'on' && ['dashboard', 'workflow'].includes(currentPage) && document.getElementById('page-' + currentPage);
    const after = page && [...page.querySelectorAll('.display-btn, .dash-top .due-toggle')].filter((n) => n.offsetWidth).pop();
    if (!after) { unwrite(); return; }
    const at = (n) => { let x = 0, y = 0; for (let m = n; m && m !== page; m = m.offsetParent) { x += m.offsetLeft; y += m.offsetTop; } return [x, y]; };
    const stop = [...page.querySelectorAll('.day-action, .proj-edit')].find((n) => n.offsetWidth), [x0, y0] = at(after);
    const from = x0 + after.offsetWidth + 24, to = (stop && Math.abs(at(stop)[1] - y0) < 30 ? at(stop)[0] : page.clientWidth) - 26;
    const list = orderedProjects().map((p) => {
      const parts = subtasksOf(p.id), open = parts.filter((t) => !t.done);
      return { p, open: open.length, share: parts.length ? projectProgress(p).pct / 100 : 0, rank: Math.min(...open.map((t) => RANK.indexOf(statusOf(t).key))) };
    }).filter((x) => x.open).sort((a, b) => a.rank - b.rank).slice(0, Math.floor((to - from) / CELL));
    const sign = [currentPage, to, y0, list.map((x) => [x.p.id, x.p.name, x.share.toFixed(2)])].join();
    if (sign === shown && route?.parentNode === page) return;
    shown = sign;
    if (list.length < 2) { route?.remove(); route = null; return; }
    if (route?.parentNode !== page) {
      route?.remove();
      route = make('div', 'si-way');
      route.setAttribute('aria-hidden', 'true');
      page.prepend(route);
    }
    route.style.cssText = `right:${page.clientWidth - to}px;top:${y0 + after.offsetHeight / 2 - 24}px;width:${list.length * CELL}px`;
    route.style.backgroundImage = SituArt.strip(list.map((x) => [x.p.id, x.share]), CELL, HIGH);
    route.replaceChildren(...list.map((x) => {
      const name = document.createElement('span');
      name.textContent = x.p.name;
      return name;
    }));
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('si-list', room >= 46);
    list.classList.toggle('si-three', room >= 64);
    list.classList.toggle('si-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('si'); }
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
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('si'); }
    write();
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
      unwrite();
      document.querySelectorAll('.si-dz, .si-pct, .si-top, .si-week, .si-anchors').forEach((n) => n.remove());
      ['si-has', 'si-barred', 'si-list', 'si-three', 'si-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove('si-lime');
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
ThemeKit.register('situ', Situ);
