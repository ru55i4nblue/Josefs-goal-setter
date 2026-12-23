'use strict';
/* ============================================================
   The Op art theme: one page of straight lines, and it bends where something
   is wrong. Each status is a different thing done to the same black squares,
   and a part nobody touches goes out of focus.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The patterns themselves are in op-art.js.
   ============================================================ */
const Op = (() => {
  const { make, watcher } = ThemeKit;
  let on = false, measuring = 0;

  /* ---- choices kept on this device ---- */
  const ground = ThemeKit.choice('opGround', ['white', 'black']), field = ThemeKit.choice('opLines', ['bend', 'straight', 'off']);
  const store = (kept) => ({ get: kept.get, set: (v) => { kept.set(v); dress(); clearLines(); watch.later(); } });
  const groups = () => [
    ['Ground', 'opGround', [['white', 'White'], ['black', 'Black']], store(ground)],
    ['Lines', 'opLines', [['bend', 'Bending'], ['straight', 'Straight'], ['off', 'Off']], store(field)]
  ];
  function dress() {
    document.body.classList.toggle('op-black', ground.get() === 'black');
    document.body.classList.toggle('op-plain', field.get() === 'off');
  }

  /* ---- what each part's status was last time, so that only a change moves ---- */
  const was = new Map();
  function changes() {
    const changed = new Set();
    (state.tasks || []).forEach((t) => {
      if (!t.parentId) return;
      const { key } = statusOf(t);
      if (was.has(t.id) && was.get(t.id) !== key) changed.add(t.id);
      was.set(t.id, key);
    });
    return changed;
  }

  /* ---- the pattern beside a part: one picture for each status, shared by every part that has it ---- */
  const KINDS = { card: [120, 170, 12], need: [210, 230, 17], hero: [520, 480, 30], row: [120, 60, 9], panel: [340, 130, 14] };
  const pictures = new Map(), boxes = new Map();
  function address(kind, key) {
    const id = kind + key;
    if (!pictures.has(id)) pictures.set(id, URL.createObjectURL(new Blob([OpArt.picture(key, ...KINDS[kind])], { type: 'image/svg+xml' })));
    return pictures.get(id);
  }
  function picture(host, place, kind, part, changed) {
    const { key } = statusOf(part), id = place + part.id;
    let box = boxes.get(id);
    if (!box) {
      box = make('span', 'op-dz');
      box.setAttribute('aria-hidden', 'true');
      make('i', '', box);
      boxes.set(id, box);
    }
    if (box.dataset.of !== kind + key) {
      box.dataset.of = kind + key;
      box.firstChild.style.backgroundImage = `url("${address(kind, key)}")`;
    }
    if (box.parentNode !== host) {
      host.querySelector(':scope > .op-dz')?.remove();
      host.prepend(box);
    }
    if (changed.has(part.id) && moving()) box.firstChild.animate(
      [{ transform: 'scale(1.9)' }, { transform: 'scale(.94)', offset: .6 }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)' });
  }

  function cards(changed) {
    const flow = currentPage === 'workflow';
    document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part').forEach((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (part) picture(card, flow ? 'w' : 'c', 'card', part, changed);
    });
  }
  function rows(changed) {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (part) picture(row, 'r', 'row', part, changed);
    });
  }

  /* ---- headings: how far, in large figures ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const big = head.querySelector(':scope > .op-pct') || make('span', 'op-pct', head);
      big.setAttribute('aria-hidden', 'true');   // the ring's title already says it
      const pct = Math.round(projectProgress(project).pct) + '%';
      if (big.textContent !== pct) big.textContent = pct;
    });
  }

  function needs(changed) {
    document.querySelectorAll('#dashGrid > [data-mod="needs"] .nw-card').forEach((card) => {
      const part = findTask(card.dataset.nw), first = card.classList.contains('nw-hero');
      if (part) picture(card, first ? 'h' : 'n', first ? 'hero' : 'need', part, changed);
    });
  }
  /* ---- the alarm is a target ---- */
  function caution() {
    const sign = document.querySelector('#dashGrid .nw-mb');
    if (!sign) return;
    const how = sign.classList.contains('nw-new') ? 'new' : sign.classList.contains('nw-off') ? 'off' : 'seen';
    let rings = sign.querySelector(':scope > .op-rings');
    if (rings && rings.dataset.how === how) return;
    rings?.remove();
    rings = make('i', 'op-rings');
    rings.setAttribute('aria-hidden', 'true');   // the words stay right below it
    rings.dataset.how = how;
    rings.innerHTML = OpArt.target(how);
    sign.prepend(rings);
  }

  /* ---- the side panel: the part's pattern and the time it has ---- */
  function panel(changed) {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) return;
    const part = findTask(host.dataset.part);
    if (!part) return;
    const { key, label } = statusOf(part), words = timeLeft(part) || label;
    let top = host.querySelector(':scope > .op-top');
    if (!top) {
      top = make('div', '', host);
      top.setAttribute('aria-hidden', 'true');   // the same words are in the panel
      make('b', '', top);
      host.classList.add('op-has');
    }
    if (top.className !== 'op-top stat-' + key) top.className = 'op-top stat-' + key;
    if (top.lastChild.textContent !== words) top.lastChild.textContent = words;
    picture(top, 'p', 'panel', part, changed);
  }

  /* ---- the page's lines: a canvas over the straight ones, only as tall as what bends ---- */
  let sheet = null, live = [], shown = '', shownOn = null, bending = 0;
  function clearLines() {
    cancelAnimationFrame(bending);
    sheet?.remove();
    sheet = shownOn = null;
    live = [];
    shown = '';
  }
  // the cards that need something: where they stand, sliding or not, and how hard each one pulls
  function pressing(page) {
    const flow = currentPage === 'workflow', found = [];
    for (const card of page.querySelectorAll(currentPage === 'dashboard' ? '.nw-card' : flow ? '.wf-card > .part' : '.prow')) {
      const part = findTask(card.dataset.nw || card.dataset.part || card.parentNode.dataset.part);
      const a = part ? OpArt.pull(statusOf(part).key) : 0, w = a && card.offsetWidth, h = a && card.offsetHeight;
      if (!w) continue;
      let x = w / 2, y = h / 2;
      for (let n = card; n && n !== page; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      if (flow) { x -= card.closest('.wf-board').scrollLeft; y -= card.closest('.wf-list').scrollTop; }
      if (y < 0 || y > page.scrollTop + page.clientHeight * 1.5) continue;
      found.push({ x: Math.round(x), y: Math.round(y), rx: Math.round(w * .85), ry: Math.round(Math.max(60, h * .72)), a });
      if (found.length === 12) break;
    }
    return found;
  }
  function paint(list) {
    const g = sheet.getContext('2d'), [w, h, scale] = sheet.size, dark = ground.get() === 'black';
    live = list;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.fillStyle = dark ? '#16161f' : '#f3f3f0';
    g.fillRect(0, 0, w, h);
    g.fillStyle = dark ? '#9a9aa6' : '#16161f';
    OpArt.lines(g, w, h, list);
  }
  function bend() {
    const page = ['dashboard', 'workflow', 'project'].includes(currentPage) && document.getElementById('page-' + currentPage);
    if (!page || field.get() !== 'bend') { clearLines(); return; }
    const now = pressing(page), w = page.clientWidth, sign = JSON.stringify([w, page.clientHeight, now]);
    // a sheet taller than the window is looked at again: the page may have grown shorter under it
    if (sign === shown && shownOn === page && !(sheet?.size[1] > page.clientHeight)) return;
    const from = shownOn === page && moving() ? live : now;
    cancelAnimationFrame(bending);
    shown = sign;
    shownOn = page;
    if (!now.length && !from.length) { sheet?.remove(); sheet = null; live = []; return; }
    if (sheet?.parentNode !== page) {
      sheet?.remove();
      sheet = make('canvas', 'op-field');
      sheet.setAttribute('aria-hidden', 'true');
      page.prepend(sheet);
    }
    // never taller than the page is without it, or it would give the page something to scroll
    sheet.style.height = '0';
    const reach = Math.max(...now.concat(from).map((p) => p.y + p.ry * 2.9));
    const h = Math.min(Math.ceil(reach / OpArt.GAP) * OpArt.GAP, page.scrollHeight);
    const scale = Math.min(window.devicePixelRatio || 1, Math.sqrt(9e6 / (w * h))), size = [w, h, scale];
    sheet.style.width = w + 'px';
    sheet.style.height = h + 'px';
    if (String(sheet.size) !== String(size)) {
      sheet.width = Math.round(w * scale);
      sheet.height = Math.round(h * scale);
      sheet.size = size;
    }
    if (from === now || JSON.stringify(from) === JSON.stringify(now)) { paint(now); return; }
    // the page eases from the shape it has to the new one: finish something urgent and it lets go
    const start = performance.now();
    const step = (at) => {
      const t = Math.max(0, Math.min(1, (at - start) / 620)), far = 1 - Math.pow(1 - t, 3) * Math.cos(t * 7);
      if (t < 1) {
        paint(from.map((p) => ({ ...p, a: p.a * (1 - far) })).concat(now.map((p) => ({ ...p, a: p.a * far }))).filter((p) => Math.abs(p.a) > .01));
        bending = requestAnimationFrame(step);
      } else if (now.length) paint(now);
      else { sheet.remove(); sheet = null; live = []; }
    };
    step(start);
  }

  /* ---- the first card's steps, as many as there is room for ---- */
  function steps() {
    const list = document.querySelector('#dashGrid .nw-hero > .nw-steps');
    if (!list) return;
    const of = list.parentNode.querySelector('.nw-of'), acts = list.parentNode.querySelector('.nw-acts');
    const room = acts.offsetTop - of.offsetTop - of.offsetHeight, all = list.children.length * 18 + 10;
    list.classList.toggle('op-list', room >= 46);
    list.classList.toggle('op-three', room >= 64);
    list.classList.toggle('op-all', room >= all);
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    const changed = changes();
    if (currentPage === 'dashboard') { headings(); cards(changed); needs(changed); caution(); ThemeKit.anchors('op'); }
    if (currentPage === 'workflow') cards(changed);
    if (currentPage === 'project') rows(changed);
    panel(changed);
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  function measured() {
    measuring = 0;
    if (!on) return;
    if (currentPage === 'dashboard') { steps(); ThemeKit.weekBars('op'); }
    bend();
    watch.settle();
  }
  const resized = () => { if (on && !measuring) measuring = requestAnimationFrame(measured); };

  function set(want) {
    if (want === on) { if (on) watch.later(); return; }
    on = want;
    if (!on) {
      watch.stop();
      cancelAnimationFrame(measuring);
      measuring = 0;
      window.removeEventListener('resize', resized);
      clearLines();
      document.querySelectorAll('.op-dz, .op-pct, .op-rings, .op-top, .op-week, .op-anchors').forEach((n) => n.remove());
      ['op-has', 'op-barred', 'op-list', 'op-three', 'op-all'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      document.body.classList.remove('op-black', 'op-plain');
      pictures.forEach((url) => URL.revokeObjectURL(url));
      pictures.clear();
      boxes.clear();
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
ThemeKit.register('op', Op);
