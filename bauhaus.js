'use strict';
/* ============================================================
   The Bauhaus theme: circle, square and triangle, small letters and heavy
   bars. Every status has a shape as well as a colour. Every part has a hanging
   on the loom, and a step that is done weaves one more band of it. At the top
   of the page the three shapes say how many parts are to do, in progress and
   done.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The hangings themselves are in bauhaus-art.js.
   ============================================================ */
const Bauhaus = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- choices kept on this device ---- */
  const ground = ThemeKit.choice('bhGround', ['cream', 'yellow']), letters = ThemeKit.choice('bhLetters', ['small', 'typed']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); watch.later(); } });
  const groups = () => [
    ['Ground', 'bhGround', [['cream', 'Cream'], ['yellow', 'Yellow']], store(ground)],
    ['Letters', 'bhLetters', [['small', 'All small'], ['typed', 'As typed']], store(letters)]
  ];
  function dress() {
    document.body.classList.toggle('bh-yellow', ground.get() === 'yellow');
    document.body.classList.toggle('bh-small', letters.get() === 'small');
  }

  /* ---- a part's hanging: kept between redraws, and made again when its work or its size changes ---- */
  const CELL = { card: 5, need: 5, hero: 9, row: 4.5, panel: 8 };
  const hung = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = hung.get(id);
    if (!has) {
      const node = make('span', 'bh-dz');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node);
      hung.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .bh-dz')?.remove();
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
      const { key } = statusOf(part), steps = stepsOf(part), broken = key === 'black';
      const count = steps.length || 1, done = part.done ? count : steps.filter((s) => s.done).length;
      const work = [count, done, broken].join(), sign = [work, w, h].join();
      if (has.sign === sign) return;
      const { node } = has, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      top.style.backgroundImage = BauhausArt.weave(part.id, count, done, broken, w, h, CELL[kind]);
      if (!was) return;
      // the new band grows out of the one below it, over the hanging as it was
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      const edge = 100 * Math.max(0, done - 1) / count;
      top.animate([{ clipPath: `inset(${100 - edge}% 0 0 0)` }, { clipPath: 'inset(0 0 0 0)' }], { duration: 420, easing: 'ease-out' }).finished.then(gone, gone);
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
      const big = head.querySelector(':scope > .bh-pct') || make('span', 'bh-pct', head);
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
    });
  }

  /* ---- the side panel: the part's hanging and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .bh-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('bh-has');
    }
    if (top.className !== 'bh-top stat-' + key) top.className = 'bh-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part);
  }

  /* ---- three shapes for the top of the page: to do, in progress, done ---- */
  let shapes = null, shown = '';
  function unshape() { shapes?.remove(); shapes = null; shown = ''; }
  function shape() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    const after = page && [...page.querySelectorAll('.display-btn, .dash-top .due-toggle')].filter((n) => n.offsetWidth).pop();
    if (!after) { unshape(); return; }
    const at = (n) => { let x = 0, y = 0; for (let m = n; m && m !== page; m = m.offsetParent) { x += m.offsetLeft; y += m.offsetTop; } return [x, y]; };
    const stop = [...page.querySelectorAll('.day-action, .proj-edit')].find((n) => n.offsetWidth), [x0, y0] = at(after);
    const from = x0 + after.offsetWidth + 24, to = (stop && Math.abs(at(stop)[1] - y0) < 30 ? at(stop)[0] : page.clientWidth) - 26, project = currentPage === 'project' && currentProjectId;
    const parts = state.tasks.filter((t) => t.parentId && !t.archived && (!project || t.parentId === project));
    const counts = COLUMNS.map(([key, name]) => [key, name, parts.filter((t) => columnOf(t) === key).length]);
    const sign = [currentPage, from, to, y0, counts].join();
    if (sign === shown && shapes?.parentNode === page) return;
    const old = shown && moving() && shapes ? [...shapes.querySelectorAll('b')].map((n) => n.textContent) : null;
    shown = sign;
    if (to - from < 170 || !parts.length) { shapes?.remove(); shapes = null; return; }
    if (shapes?.parentNode !== page) {
      shapes?.remove();
      shapes = make('div', 'bh-shapes');
      page.prepend(shapes);
    }
    shapes.style.cssText = `left:${from}px;top:${y0 + after.offsetHeight / 2 - 24}px;width:${to - from}px`;
    shapes.classList.toggle('bh-tight', to - from < 350);
    shapes.replaceChildren(...counts.map(([key, name, n], i) => {
      const box = document.createElement('span');
      box.className = 'bh-' + key;
      make('b', '', box).textContent = n;
      make('small', '', box).textContent = name;
      if (old && old[i] !== String(n)) box.firstChild.animate([{ transform: 'scale(1.35)' }, {}], { duration: 260, easing: 'ease-out' });
      return box;
    }));
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('bh-list', room >= 46);
    list.classList.toggle('bh-three', room >= 64);
    list.classList.toggle('bh-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('bh'); }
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
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('bh'); }
    shape();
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
      unshape();
      document.querySelectorAll('.bh-dz, .bh-pct, .bh-top, .bh-week, .bh-anchors').forEach((n) => n.remove());
      ['bh-has', 'bh-barred', 'bh-list', 'bh-three', 'bh-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove('bh-yellow', 'bh-small');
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
ThemeKit.register('bauhaus', Bauhaus);
