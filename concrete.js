'use strict';
/* ============================================================
   The Concrete poetry theme: a typewriter is a drawing tool. The picture on a
   part is its own steps, typed into a shape that says how it stands; each step
   that is done puts more of it in dark ink. At the top of the page there is one
   "now" for every part that needs doing now, and one "later" for every other.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The pictures themselves are in concrete-art.js.
   ============================================================ */
const Concrete = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- choices kept on this device ---- */
  const ground = ThemeKit.choice('cpPaper', ['white', 'blue']), words = ThemeKit.choice('cpWords', ['steps', 'name']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); watch.later(); } });
  const groups = () => [
    ['Paper', 'cpPaper', [['white', 'White'], ['blue', 'Blue']], store(ground)],
    ['Words', 'cpWords', [['steps', 'Its steps'], ['name', 'Its name']], store(words)]
  ];
  function dress() {
    document.body.classList.toggle('cp-blue', ground.get() === 'blue');
  }

  /* ---- a part's picture: kept between redraws, and made again when its work or its size changes ---- */
  const SIZE = { card: 8, need: 8.5, hero: 12.5, row: 9, panel: 13 };
  const SHAPE = { black: 'fallen', red: 'arrow', orange: 'hourglass', yellow: 'pyramid', blue: 'circle', green: 'diamond' };
  // done, next, to come and how faint that is, on each colour of card
  const INKS = { black: ['#fbfaf5', '#f6cd68', '#f08a7c'], red: ['#ffffff', '#f6cd68', '#ffffff', .5], orange: ['#1a1917', '#a32c20', '#1a1917', .42], yellow: ['#1a1917', '#a32c20', '#1a1917', .42],
    blue: ['#ffffff', '#f6cd68', '#ffffff', .45], green: ['#1a1917', '#2f3d94', '#1a1917', .4], none: ['#1a1917', '#bb3e33', '#1a1917', .4], done: ['#1a1917'] };
  const hung = new Map(), waiting = new Map();
  function picture(host, place, kind, part) {
    const id = place + part.id;
    let has = hung.get(id);
    if (!has) {
      const node = make('span', 'cp-dz');
      node.setAttribute('aria-hidden', 'true');
      make('i', '', node);
      hung.set(id, has = { node, sign: '', work: '' });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .cp-dz')?.remove();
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
      const key = part.done ? 'done' : statusOf(part).key, steps = stepsOf(part), own = words.get() === 'name' || !steps.length;
      const text = steps.length ? steps.map((t) => (own ? part.title : t.title)) : [part.title], done = steps.filter((t) => t.done).length;
      const work = [key, done, text].join('|'), sign = [work, w, h].join();
      if (has.sign === sign) return;
      const { node } = has, top = node.lastChild, was = has.work && has.work !== work && moving() && top.style.backgroundImage;
      while (node.firstChild !== top) node.firstChild.remove();
      has.sign = sign;
      has.work = work;
      top.style.backgroundImage = ConcreteArt.type(part.done ? 'stop' : kind === 'row' || kind === 'panel' ? 'field' : SHAPE[key] || 'field', text, done, INKS[key] || INKS.none, w, h, SIZE[kind], part.id);
      if (!was) return;
      // the new letters are typed over the picture as it was, line by line
      const under = document.createElement('i');
      under.style.backgroundImage = was;
      node.prepend(under);
      const gone = () => { under.remove(); watch.settle(); };
      top.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 480, easing: 'steps(12)' }).finished.then(gone, gone);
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
      const big = head.querySelector(':scope > .cp-pct') || make('span', 'cp-pct', head);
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

  /* ---- the side panel: the part's picture and the time it has ---- */
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .cp-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('cp-has');
    }
    if (top.className !== 'cp-top stat-' + key) top.className = 'cp-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part);
  }

  /* ---- a poem for the top of the page: now for what needs doing now, later for the rest ---- */
  let poem = null, shown = '';
  function unwrite() { poem?.remove(); poem = null; shown = ''; }
  function write() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    const after = page && [...page.querySelectorAll('.display-btn, .dash-top .due-toggle')].filter((n) => n.offsetWidth).pop();
    if (!after) { unwrite(); return; }
    const at = (n) => { let x = 0, y = 0; for (let m = n; m && m !== page; m = m.offsetParent) { x += m.offsetLeft; y += m.offsetTop; } return [x, y]; };
    const stop = [...page.querySelectorAll('.day-action, .proj-edit')].find((n) => n.offsetWidth), [x0, y0] = at(after);
    const from = x0 + after.offsetWidth + 24, to = (stop && Math.abs(at(stop)[1] - y0) < 30 ? at(stop)[0] : page.clientWidth) - 26, project = currentPage === 'project' && currentProjectId;
    const open = state.tasks.filter((t) => t.parentId && !t.archived && !t.done && (!project || t.parentId === project));
    const now = open.filter((t) => ['black', 'red', 'orange'].includes(statusOf(t).key)).length;
    const sign = [currentPage, from, to, y0, now, open.length].join();
    if (sign === shown && poem?.parentNode === page) return;
    shown = sign;
    const across = Math.min(Math.floor((to - from) / 50), Math.max(4, Math.ceil(open.length / 3))), room = across * 3;
    if (across < 3 || !open.length) { poem?.remove(); poem = null; return; }
    if (poem?.parentNode !== page) {
      poem?.remove();
      poem = make('div', 'cp-poem');
      page.prepend(poem);
    }
    poem.style.cssText = `right:${page.clientWidth - to}px;top:${y0 + after.offsetHeight / 2 - 24}px;grid-template-columns:repeat(${across},50px)`;
    const list = open.map((t, i) => (i < now ? 'now' : 'later'));
    if (list.length > room) list.splice(room - 1, list.length, '+' + (open.length - room + 1));
    poem.replaceChildren(...list.map((text) => {
      const word = document.createElement('span');
      if (text === 'now') word.className = 'cp-now';
      word.textContent = text;
      return word;
    }));
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('cp-list', room >= 46);
    list.classList.toggle('cp-three', room >= 64);
    list.classList.toggle('cp-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { headings(); cards(); needs(); ThemeKit.anchors('cp'); }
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
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('cp'); }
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
      document.querySelectorAll('.cp-dz, .cp-pct, .cp-top, .cp-week, .cp-anchors').forEach((n) => n.remove());
      ['cp-has', 'cp-barred', 'cp-list', 'cp-three', 'cp-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove('cp-blue');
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
ThemeKit.register('concrete', Concrete);
