'use strict';
/* ============================================================
   The Vorticism theme: a card cracks into more striped pieces the more trouble
   it is in, and every ray on the page points at the thing that needs doing.
   BLAST and BLESS were the two halves of the movement's 1914 magazine.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The pictures themselves are in vorticism-art.js.
   ============================================================ */
const Vorticism = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0, resizing = 0;

  /* ---- choices kept on this device ---- */
  const ground = ThemeKit.choice('voGround', ['pink', 'black']), rays = ThemeKit.choice('voRays', ['on', 'off']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); watch.later(); } });
  const groups = () => [
    ['Ground', 'voGround', [['pink', 'Pink'], ['black', 'Black']], store(ground)],
    ['Rays', 'voRays', [['on', 'On'], ['off', 'Off']], store(rays)]
  ];
  const dress = () => document.body.classList.toggle('vo-black', ground.get() === 'black');

  /* ---- what each part showed last time, so that only a change moves ---- */
  const was = new Map();
  let spin = false;
  function changes() {
    const changed = new Set();
    (state.tasks || []).forEach((t) => {
      if (!t.parentId) return;
      const now = { key: statusOf(t).key, steps: stepsOf(t).filter((s) => s.done).length + (t.done ? 1 : 0) }, old = was.get(t.id);
      if (old && old.key !== now.key) changed.add(t.id);
      if (old && old.steps < now.steps) spin = true;
      was.set(t.id, now);
    });
    return changed;
  }

  /* ---- shards: one drawing for each place a part is shown, kept between redraws ---- */
  const drawings = new Map();
  function shard(host, place, part, changed, w, h) {
    const key = statusOf(part).key, id = place + part.id;
    let has = drawings.get(id);
    if (!has || has.key !== key) {
      has?.node.remove();
      const node = make('span', 'vo-dz');
      node.setAttribute('aria-hidden', 'true');
      node.innerHTML = VorticismArt.shards(part.id, key, w, h);
      drawings.set(id, has = { key, node });
    }
    if (has.node.parentNode !== host) {
      host.querySelector(':scope > .vo-dz')?.remove();
      host.prepend(has.node);
    }
    if (changed.has(part.id) && moving()) assemble(has.node);
  }
  // the pieces come in from outside and lock together
  function assemble(node) {
    node.querySelectorAll('g').forEach((g, i) => {
      const [x, y] = g.dataset.away.split(',');
      g.animate([{ transform: `translate(${x}px, ${y}px) rotate(${i % 2 ? 9 : -9}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 300 + i * 18, easing: 'cubic-bezier(.2,.8,.3,1)' });
    });
  }

  function cards(changed) {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (!part) return;
      shard(card, flow ? 'w' : 'c', part, changed);
      const steps = card.querySelector(':scope > .part-steps');
      if (steps) steps.classList.toggle('vo-many', steps.children.length > 6);
    });
  }
  function rows(changed) {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part), steps = row.querySelector('.prow-steps');
      if (part) shard(row, 'r', part, changed, 80, 62);
      if (steps) steps.classList.toggle('vo-many', steps.children.length > 6);
    });
  }

  /* ---- project tiles: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const big = head.querySelector(':scope > .vo-pct') || make('span', 'vo-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  /* ---- Needs you now, with the vortex in the first ---- */
  let whirl = null;
  function word(host, text) {
    if (host.querySelector(':scope > .vo-word')) return;
    const n = make('span', 'vo-word');
    n.setAttribute('aria-hidden', 'true');       // the plain words stay right beside it
    n.textContent = text;
    host.prepend(n);
  }
  function needs(changed) {
    const tile = document.querySelector('#dashGrid > [data-mod="needs"]');
    if (!tile) return;
    tile.querySelectorAll('.nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw);
      if (!part) return;
      if (!card.classList.contains('nw-hero')) { shard(card, 'n', part, changed, 150, 120); return; }
      if (!whirl) {
        whirl = make('span', 'vo-vx');
        whirl.setAttribute('aria-hidden', 'true');
        whirl.innerHTML = VorticismArt.vortex();
      }
      if (whirl.parentNode !== card) {
        card.prepend(whirl);
        whirl.after(make('i', 'vo-cut'));
      }
      if (spin && moving()) whirl.firstChild.animate([{ transform: 'rotate(-70deg)' }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.15,.8,.25,1)' });
    });
    const calmBox = tile.querySelector('.nw-calm');
    if (calmBox) word(calmBox, 'Bless');
  }
  function caution() {
    const sign = document.querySelector('#dashGrid .nw-mb');
    if (sign && !sign.classList.contains('nw-off')) word(sign, 'Blast');
  }

  /* ---- the side panel: the part's shards and the time it has ---- */
  function panel(changed) {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .vo-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('vo-has');
    }
    if (top.className !== 'vo-top stat-' + key) top.className = 'vo-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    shard(top, 'p', part, changed, 300, 96);
  }

  /* ---- every ray on the page points at what needs doing. Nothing urgent, no rays ----
     Offsets, not rectangles: a card on its way somewhere is measured where it will be. */
  let aimed = null;
  const place = (n) => { let x = 0, y = 0; for (let e = n; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return [x, y]; };
  function target(page) {
    if (currentPage === 'dashboard' && page.querySelector('.nw-hero > .vo-vx')) return page.querySelector('.nw-hero > .vo-vx');
    for (const part of needsNow(todayKey())) {
      const card = page.querySelector(`:is(.part, .wf-card, .prow)[data-part="${CSS.escape(part.id)}"] .vo-dz`);
      if (card) return card;
    }
    return null;
  }
  function aim() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    if (aimed && aimed.page !== page) { aimed.page.style.removeProperty('--vo-rays'); aimed = null; }
    if (!page) return;
    const at = rays.get() === 'on' ? target(page) : null;
    let sign = '';
    if (at) {
      const [x, y] = place(at), [px, py] = place(page), list = at.closest('.wf-list');
      sign = [x - px + at.offsetWidth / 2, y - py + at.offsetHeight / 2 - (list ? list.scrollTop : 0)].map(Math.round).join();
    }
    if (aimed && aimed.sign === sign) return;
    aimed = { page, sign };
    if (at) page.style.setProperty('--vo-rays', VorticismArt.rays(...sign.split(',')));
    else page.style.removeProperty('--vo-rays');
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 16 + 6;
    list.classList.toggle('vo-lines', room >= 38);
    list.classList.toggle('vo-three', room >= 54);
    list.classList.toggle('vo-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    const changed = changes();
    if (currentPage === 'dashboard') { headings(); cards(changed); needs(changed); caution(); ThemeKit.anchors('vo'); }
    if (currentPage === 'workflow') cards(changed);
    if (currentPage === 'project') rows(changed);
    panel(changed);
    spin = false;
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  function measured() {
    measuring = 0;
    if (!on) return;
    aim();
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('vo'); }
    watch.settle();
  }
  function resized() {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => watch.later());
  }

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      window.removeEventListener('resize', resized);
      document.querySelectorAll('.vo-dz, .vo-vx, .vo-cut, .vo-word, .vo-pct, .vo-top, .vo-week, .vo-anchors').forEach((n) => n.remove());
      ['vo-many', 'vo-has', 'vo-barred', 'vo-lines', 'vo-three', 'vo-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      aimed?.page.style.removeProperty('--vo-rays');
      aimed = whirl = null;
      document.body.classList.remove('vo-black');
      drawings.clear();
      was.clear();
      return;
    }
    dress();
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { const c = changes(); rows(c); panel(c); } } };
})();
ThemeKit.register('vorticism', Vorticism);
