'use strict';
/* ============================================================
   The Desk theme's drawing: a wooden desk with drawers, index cards and paper.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn -- it never redraws a page -- and takes all of it away again
   when another theme is chosen. The grains are drawn here, once each.
   ============================================================ */
const Desk = (() => {
  const { make, still, rng } = ThemeKit;
  let on = false, resizing = 0;

  /* ---- the one choice kept on this device ---- */
  const kept = ThemeKit.choice('dkGround', ['day', 'night']);
  const ground = { get: kept.get, set: (v) => { kept.set(v); dress(); } };
  const groups = () => [['Ground', 'dkGround', [['day', 'Day'], ['night', 'Night']], ground]];

  /* ---- grain: one small tile of each, drawn once and repeated ---- */
  const tiles = {};
  function tile(key, width, height, pixel) {
    if (tiles[key]) return tiles[key];
    const c = make('canvas');
    c.width = width; c.height = height;
    const g = c.getContext('2d'), image = g.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [r, gg, b, a] = pixel(x, y), o = 4 * (y * width + x);
        image.data[o] = r; image.data[o + 1] = gg; image.data[o + 2] = b; image.data[o + 3] = a;
      }
    }
    g.putImageData(image, 0, 0);
    return (tiles[key] = `url(${c.toDataURL()})`);
  }
  // long streaks running across; every wave fits the tile a whole number of times
  function wood() {
    const W = 512, H = 256, r = rng(11), turn = Math.PI * 2;
    const rows = Array.from({ length: H }, () => r() - .5);
    const waves = Array.from({ length: 5 }, () => [1 + (r() * 3 | 0), 2 + (r() * 9 | 0), r() * turn, r() * turn]);
    return tile('wood', W, H, (x, y) => {
      const bend = Math.sin(turn * x / W + 1) * 5 + Math.sin(turn * 3 * x / W) * 2;
      const at = (y + bend + H) % H, low = Math.floor(at), part = at - low;
      let v = rows[low % H] * (1 - part) + rows[(low + 1) % H] * part;
      waves.forEach(([fx, fy, p, q]) => { v += Math.sin(turn * fy * y / H + Math.sin(turn * fx * x / W + p) * 1.6 + q) * .11; });
      return v > 0 ? [255, 214, 160, Math.min(255, v * 34) | 0] : [22, 8, 0, Math.min(255, -v * 120) | 0];
    });
  }
  function paper() {
    const r = rng(5);
    return tile('paper', 180, 180, () => {
      const v = r() - .5;
      return v > 0 ? [255, 255, 255, (v * 44) | 0] : [96, 62, 24, (-v * 30) | 0];
    });
  }
  function dress() {
    document.body.classList.toggle('dk-night', ground.get() === 'night');
    document.body.style.setProperty('--dk-wood', wood());
    document.body.style.setProperty('--dk-paper', paper());
  }

  /* ---- drawers: a label holder, a brass dial, a pull ---- */
  function dialIn(host, project) {
    let dial = host.querySelector(':scope > .dk-dial');
    if (!dial) dial = make('span', 'dk-dial', host);
    const pct = Math.round(projectProgress(project).pct);
    if (dial.dataset.dk === String(pct)) return;
    dial.dataset.dk = pct;
    dial.style.setProperty('--p', pct);
    dial.setAttribute('role', 'img');
    dial.setAttribute('aria-label', pct + '% done, by importance');
    dial.textContent = '';
    make('b', '', dial).textContent = pct + '%';
  }
  function drawers() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      const name = head?.querySelector(':scope > .pbox-name');
      if (!project || !name) return;
      dialIn(head, project);
      if (head.querySelector(':scope > .dk-pull')) return;
      const pull = make('button', 'dk-pull', head);
      pull.type = 'button';
      pull.tabIndex = -1;                  // the name beside it does the same
      pull.setAttribute('aria-hidden', 'true');
      pull.onclick = (e) => { e.stopPropagation(); name.click(); };
    });
  }
  function screenFace() {
    const head = document.querySelector('#page-project > #projHead');
    const project = head && getProject(currentProjectId);
    if (!project) return;
    let face = head.querySelector(':scope > .dk-face');
    if (!face) {
      face = make('div', 'dk-face');
      // the heading above keeps the words; this label only shows them
      make('span', 'dk-plate', make('span', 'dk-holder', face)).setAttribute('aria-hidden', 'true');
      head.insertBefore(face, head.querySelector('.proj-bar'));
    }
    const plate = face.querySelector('.dk-plate');
    if (plate.textContent !== project.name) plate.textContent = project.name;
    dialIn(face, project);
  }

  /* ---- beads: a finished step slides along its wire ---- */
  const counts = new Map();                // how many were across, last time
  function beads() {
    // every width is read before anything changes, so the page lays out once
    const wires = [...document.querySelectorAll('.part-steps, .prow-steps')].map((wire) => [wire, wire.clientWidth]);
    wires.forEach(([wire, width]) => {
      const card = wire.closest('[data-part]');
      const all = [...wire.children];
      if (!card || !all.length || !width) return;
      const across = all.filter((b) => b.classList.contains('on'));
      const thin = (width - 20) / all.length < 6;
      if (wire.classList.contains('dk-thin') !== thin) wire.classList.toggle('dk-thin', thin);
      const key = card.dataset.part, was = counts.get(key), now = across.length;
      counts.set(key, now);
      if (was === undefined || was === now || thin || !moving()) return;
      const rest = all.filter((b) => !b.classList.contains('on'));
      const size = all[0].offsetWidth, edge = wire.clientWidth - 3;
      const slide = (bead, from) => {
        if (bead && Math.abs(from - bead.offsetLeft) > 1) {
          bead.animate([{ transform: `translateX(${from - bead.offsetLeft}px)` }, { transform: 'none' }],
            { duration: 420, easing: 'cubic-bezier(.3,.8,.3,1)' });
        }
      };
      if (now > was) {
        // the new ones stood at the left end of those still waiting
        for (let i = was; i < now; i++) slide(across[i], edge - (all.length - i) * size);
      } else {
        for (let i = now; i < was; i++) slide(rest[i - now], 3 + i * size);
      }
    });
  }

  /* ---- the tear-off calendar ---- */
  function bigDate() {
    const host = document.querySelector('#dashGrid [data-mod="calendar"]');
    const weeks = host?.querySelector(':scope > .cal-weeks');
    if (!weeks) return;
    const rows = weeks.children.length || 5;
    // only where every week still has room for its lines afterwards
    const room = (host.clientHeight - 130) / rows >= 54;
    let big = host.querySelector(':scope > .dk-big');
    if (!room) { big?.remove(); return; }
    if (big) return;
    big = make('div', 'dk-big');
    const now = new Date();
    make('b', '', big).textContent = now.getDate();
    const words = make('span', '', big);
    words.textContent = now.toLocaleDateString('en-GB', { weekday: 'long' });
    make('small', '', words).textContent = now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    host.insertBefore(big, host.querySelector(':scope > .cal-names'));
  }
  let turned = null;                       // the sheet on show when an arrow was pressed
  const sheets = () => document.querySelectorAll('.dk-torn').forEach((n) => n.remove());
  const month = () => document.querySelector('#dashGrid [data-mod="calendar"] .cal-top button:nth-child(2)')?.dataset.dkAt
    || document.querySelector('#dashGrid [data-mod="calendar"] .cal-day:not(.is-outside)')?.dataset.day;
  function turning(e) {
    const arrow = e.target.closest?.('#dashGrid [data-mod="calendar"] .cal-nav');
    if (!arrow) return;
    sheets();
    const host = arrow.closest('[data-mod]');
    const paperParts = [...host.querySelectorAll(':scope > .cal-names, :scope > .cal-weeks')];
    if (!paperParts.length) return;
    const top = paperParts[0].getBoundingClientRect(), all = paperParts[paperParts.length - 1].getBoundingClientRect();
    const sheet = make('div', 'dk-torn');
    sheet.setAttribute('aria-hidden', 'true');
    paperParts.forEach((n) => sheet.appendChild(n.cloneNode(true)));
    sheet.querySelectorAll('[data-key], [data-day]').forEach((n) => { delete n.dataset.key; delete n.dataset.day; });
    Object.assign(sheet.style, { left: top.left + 'px', top: top.top + 'px', width: top.width + 'px', height: all.bottom - top.top + 'px' });
    turned = { sheet, from: month() };
  }
  function turn() {
    if (!turned) return;
    const { sheet, from } = turned, to = month();
    turned = null;
    if (!to || to === from || !moving()) return;
    if (to > from) {                       // a sheet torn off
      document.body.appendChild(sheet);
      sheet.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(-14px, 46px) rotate(-7deg)', opacity: 0 }],
        { duration: 520, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' }).finished.then(() => sheet.remove(), () => sheet.remove());
      setTimeout(() => sheet.remove(), 700);   // a hidden window never finishes it
    } else {                               // the one before drops back on
      document.querySelectorAll('#dashGrid [data-mod="calendar"] :is(.cal-names, .cal-weeks)').forEach((n) => {
        n.animate([{ transform: 'translate(-10px, -26px) rotate(-4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: 420, easing: 'cubic-bezier(.2,.8,.3,1)' });
      });
    }
  }

  /* ---- ratings: a row of pencils each ---- */
  function pencils() {
    const host = document.getElementById('dashRatings');
    if (!host) return;
    const holder = host.closest('[data-mod]');
    const { rated, keys, series, lo, hi } = ThemeKit.weekRatings();
    const fits = rated.length > 0 && rated.length <= 3 && holder.clientHeight - 62 >= rated.length * 44;
    host.classList.toggle('dk-penned', fits);
    let box = host.querySelector(':scope > .dk-pencils');
    if (!fits) { box?.remove(); return; }
    const sign = JSON.stringify([keys, series.map((s) => [s.metric.name, s.metric.color, s.points.map((p) => p.value)])]);
    if (box && box.dataset.dk === sign) return;
    box?.remove();
    box = make('div', 'dk-pencils', host);
    box.dataset.dk = sign;
    series.forEach((s) => {
      make('span', 'dk-row-name', box).textContent = s.metric.name;
      const row = make('div', 'dk-row tint-' + s.metric.color, box);
      s.points.forEach((p, i) => {
        const slot = make('span', 'dk-slot', row);
        slot.title = p.value === null ? `${s.metric.name}: not logged, ${prettyDate(keys[i])}`
          : `${s.metric.name}: ${niceNum(p.value)}, ${prettyDate(keys[i])}`;
        if (p.value === null) return;
        const pencil = make('i', '', slot);
        pencil.setAttribute('aria-label', slot.title);
        pencil.style.height = 30 + 70 * ((p.value - lo) / Math.max(1e-6, hi - lo)) + '%';
      });
    });
    make('span', '', box);
    const days = make('div', 'dk-days', box);
    keys.forEach((key) => {
      const d = make('span', '', days);
      d.textContent = dayNum(key);
      d.title = prettyDate(key);
    });
  }

  // what has to measure the page waits for the frame, which lays it out anyway
  let measuring = 0;
  function measured() {
    measuring = 0;
    if (!on) return;
    if (currentPage === 'dashboard') { pencils(); bigDate(); }
    beads();
    watch.settle();
  }
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { drawers(); ThemeKit.anchors('dk'); turn(); }
    if (currentPage === 'project') screenFace();
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = ThemeKit.watcher(decorate);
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
      document.removeEventListener('click', turning, true);
      sheets();
      turned = null;
      document.querySelectorAll('.dk-dial, .dk-pull, .dk-face, .dk-big, .dk-pencils, .dk-anchors').forEach((n) => n.remove());
      document.querySelectorAll('.dk-thin, .dk-penned').forEach((n) => n.classList.remove('dk-thin', 'dk-penned'));
      document.body.classList.remove('dk-night');
      document.body.style.removeProperty('--dk-wood');
      document.body.style.removeProperty('--dk-paper');
      counts.clear();
      return;
    }
    dress();
    watch.start();
    window.addEventListener('resize', resized);
    document.addEventListener('click', turning, true);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { screenFace(); beads(); } } };
})();
ThemeKit.register('desk', Desk);
