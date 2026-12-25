'use strict';
/* ============================================================
   What the Station board and the Airport themes share: each task is a
   departure, with days, name and status on flaps. When something changes, only
   the flaps that changed turn over. What each looks like is its skin's: the
   subway in platform.js, the terminal in airport.js.

   Nothing here runs unless the theme is on. It adds to what the app has
   already drawn and takes all of it away again when another theme is chosen.
   The flaps themselves are in station-flaps.js.
   ============================================================ */
const stationBoard = (skin) => {
  const { make, watcher } = ThemeKit;
  const WIDE = 340;                        // a card this wide is one line of the board
  let on = false, resizing = 0, measuring = 0, lastBig = {};
  /* Sizes from the last draw. Reading them while drawing lays the page out an
     extra time, so they are used as they are and checked in the next frame. */
  const sizes = new Map();
  let unsure = false;
  const sized = (key, node) => {
    if (!sizes.has(key)) sizes.set(key, [node.clientWidth, node.clientHeight]);
    else unsure = true;
    return sizes.get(key);
  };
  // true if anything drawn from a remembered size turned out wrong
  function moved() {
    if (!unsure) return false;
    unsure = false;
    let changed = false;
    document.querySelectorAll('[data-sb-size]').forEach((n) => {
      const has = sizes.get(n.dataset.sbSize);
      if (!n.clientWidth || !has) return;
      if (has[0] !== n.clientWidth || (n.classList.contains('sb-big') && has[1] !== n.clientHeight)) {
        sizes.set(n.dataset.sbSize, [n.clientWidth, n.clientHeight]);
        changed = true;
      }
    });
    return changed;
  }

  /* ---- choices kept on this device ---- */
  const keptSound = ThemeKit.choice('sbSound', ['off', 'on']);
  const sound = { get: keptSound.get, set: (v) => { keptSound.set(v); if (v === 'on') clatter(4); } };
  const groups = () => [
    ['Flap sound', 'sbSound', [['off', 'Off'], ['on', 'On']], sound]
  ];

  /* ---- the sound of flaps turning: short clicks of noise, made here ---- */
  let audio = null, click = null;
  function clatter(count) {
    if (sound.get() !== 'on') return;
    try {
      audio = audio || new AudioContext();
      if (!click) {
        const n = Math.round(audio.sampleRate * .018);
        click = audio.createBuffer(1, n, audio.sampleRate);
        const d = click.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
      }
      audio.resume();
      const turns = Math.min(18, count * 2);
      for (let i = 0; i < turns; i++) {
        const s = audio.createBufferSource(), tone = audio.createBiquadFilter(), level = audio.createGain();
        s.buffer = click;
        tone.type = 'bandpass'; tone.frequency.value = 1700 + Math.random() * 1500; tone.Q.value = 1.2;
        level.gain.value = .1 + Math.random() * .08;
        s.connect(tone).connect(level).connect(audio.destination);
        s.start(audio.currentTime + i * .5 / turns + Math.random() * .02);
      }
    } catch { /* no sound on this device: the flaps still turn */ }
  }

  /* ---- what every flap says, so that only a changed one turns ---- */
  const COLOURS = {
    black: ['#f1e6cf', '#17130a'], red: ['#d63a2e', '#fff'], orange: ['#f08a24', '#17130a'], yellow: ['#f4c51c', '#17130a'],
    blue: ['#2c4a70', '#cfe0f7'], green: ['#24503f', '#c4ecd9'], none: ['#3b3e42', '#d9d3c6'], done: ['#2b2e32', '#c4ae86'], dark: ['#2b2e32', '#ffc861'],
    name: ['#1e2124', '#ffc861'], sign: ['#ffc861', '#17130a'], seen: ['#6b5426', '#ffe2a8']
  };
  const KEYS = {
    'Behind': 'black', 'Start now': 'red', 'Do today': 'red', 'No time to spare': 'orange', 'Starts soon': 'yellow', 'Due': 'yellow',
    'On track': 'blue', 'Starts later': 'green', 'No dates': 'none', 'Done': 'done'
  };
  const was = new Map();
  let turns = [];
  // over: the flap. host: the box the turning leaves are put in.
  function see(id, over, host, text, key, kind) {
    const now = { text, key }, old = was.get(id);
    was.set(id, now);
    if (!old || (old.text === text && old.key === key) || !moving()) return;
    const colour = (k) => COLOURS[k] || COLOURS.dark;
    const between = kind === 'label' ? Flaps.labelsBetween(old.text, text).map((l) => ({ text: l, key: KEYS[l] }))
      : kind === 'char' ? Flaps.between(old.text, text).map((t) => ({ text: t, key: old.key })) : [];
    turns.push([over, host, [old, ...between, now].map((s) => ({ text: s.text, fc: colour(s.key)[0], fk: colour(s.key)[1] })), kind === 'char' && id[0] === '#']);
  }
  function turnThem() {
    if (!turns.length) return;
    const list = turns, places = list.map(([over]) => over.getBoundingClientRect());
    turns = [];
    let k = 0;
    // the big letters go off one after another, along the board
    Flaps.play(list.map(([over, host, states, spelled], i) => Flaps.flip(over, host, states, spelled ? (k++ % 24) * 5 : 0, places[i])), watch.settle);
    clatter(list.length);
  }

  // only a digit has a flap: an empty one beside it is one more box to look at
  function digits(host, n) {
    const all = Flaps.digits(n), box = make('span', 'sb-n' + (all.length === 3 ? ' sb-3' : ''), host);
    box.setAttribute('aria-hidden', 'true');
    all.filter((c) => c !== ' ').forEach((c) => { make('b', 'sb-c', box).textContent = c; });
    return box;
  }
  // counted from the right, so 10 becoming 9 turns the units
  const seeDigits = (id, box, host) => [...box.querySelectorAll('.sb-c')].reverse().forEach((c, i) => see(id + i, c, host, c.textContent, 'dark', 'char'));

  /* ---- cards on the dashboard and Workflow ----
     Everything is added first, then every size is read at once, then set. */
  function cards() {
    const flow = currentPage === 'workflow';
    const list = [...document.querySelectorAll(flow ? '.wf-list .wf-card > .part' : '#dashGrid .pbox-parts > .part')].map((card) => {
      const part = findTask(card.dataset.part || card.parentNode.dataset.part);
      if (!part) return null;
      const time = Flaps.time(timeLeft(part)), status = statusOf(part), steps = card.querySelector(':scope > .part-steps');
      let foot = card.querySelector(':scope > .sb-ft');
      const sign = [time.n, time.unit, status.key].join('|');
      if (foot && foot.dataset.sb !== sign) { foot.remove(); foot = null; }
      if (!foot) {
        foot = make('span', 'sb-ft');
        foot.dataset.sb = sign;
        foot.setAttribute('aria-hidden', 'true');   // the app's own words are still there
        digits(foot, time.n);
        make('span', 'sb-u', foot).textContent = time.unit;
        foot.classList.toggle('sb-no', !time.n);
        card.insertBefore(foot, steps);
      }
      return { card, part, time, status, steps, foot };
    }).filter(Boolean);
    const widths = list.map(({ card, part }) => {
      card.dataset.sbSize = (flow ? 'w' : 'c') + part.id;
      return sized(card.dataset.sbSize, card)[0];
    });
    list.forEach(({ card, part, time, status, steps, foot }, i) => {
      const wide = widths[i] >= WIDE;
      card.classList.toggle('sb-row', wide);
      const room = wide ? 118 : widths[i] - 24 - time.unit.length * 6.4 - (time.n ? 38 : 0);
      if (steps) steps.classList.toggle('sb-bar', steps.children.length * 12 > room);
      const id = (flow ? 'w' : 'c') + part.id, label = card.querySelector('.part-meta > :first-child'), name = card.querySelector('.part-name');
      if (label) see(id + 's', label, card, status.label, status.key, 'label');
      if (name) see(id + 'n', name, card, part.title, 'name');
      seeDigits(id + 'd', foot, card);
    });
  }

  /* ---- project tiles: the percentage on flaps ---- */
  function headings() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const project = getProject((box.dataset.mod || '').slice('project:'.length));
      const head = box.querySelector(':scope > .pbox-head');
      if (!project || !head || !head.querySelector('.pbox-done')) return;
      const pct = Math.round(projectProgress(project).pct);
      let out = head.querySelector(':scope > .sb-pct');
      if (out && out.dataset.sb !== String(pct)) { out.remove(); out = null; }
      if (!out) {
        out = make('span', 'sb-pct', head);
        out.dataset.sb = pct;
        out.setAttribute('role', 'img');
        out.setAttribute('aria-label', pct + '% done, by importance');
        digits(out, String(pct));
        out.append('%');
      }
      seeDigits('p' + project.id, out, box);
    });
  }

  /* ---- Needs you now: the step spelled out, a letter a flap ---- */
  function spell(host, words, text) {
    const key = 'dark';
    let big = host.querySelector(':scope > .sb-big');
    if (!big) {
      big = make('div', 'sb-big');
      big.setAttribute('aria-hidden', 'true');      // the words themselves lie over it, in clear
      words.after(big);
    }
    big.dataset.sbSize = host.classList.contains('nw-calm') ? 'calm' : 'hero';
    const [w, h] = sized(big.dataset.sbSize, big), sign = [text, w, h].join('|');
    if (big.dataset.sb !== sign) {
      big.dataset.sb = sign;
      big.textContent = '';
      const fit = Flaps.fit(text, w, h);
      big.classList.toggle('sb-one', !fit);
      if (!fit) make('span', 'sb-wide', big).textContent = text;
      else {
        big.style.setProperty('--n', fit.cols);
        big.style.setProperty('--w', fit.size + 'px');
        big.style.setProperty('--h', fit.tall + 'px');
        fit.lines.forEach((line) => {
          const letters = [...line];
          for (let x = 0; x < fit.cols; x++) make('span', 'sb-c' + ((letters[x] || ' ') === ' ' ? ' sb-blank' : ''), big).textContent = letters[x] || ' ';
        });
      }
    }
    /* Longer words need smaller flaps, and those are not the ones that were there:
       new words turn over from blank, the same words at a new size just appear. */
    const size = [w, h, big.children.length].join('|');
    if (size !== lastBig.size) {
      [...was.keys()].forEach((k) => { if (k[0] === '#') was.delete(k); });
      if (lastBig.text && lastBig.text !== text) [...big.children].forEach((c, i) => was.set('#' + i, { text: ' ', key }));
    }
    lastBig = { size, text };
    [...big.children].forEach((c, i) => see('#' + i, c, host, c.textContent, key, c.classList.contains('sb-c') ? 'char' : 'words'));
  }
  function needs() {
    const tile = document.querySelector('#dashGrid > [data-mod="needs"]');
    if (!tile) return;
    tile.querySelectorAll('.nw-card').forEach((card, i) => {
      const part = findTask(card.dataset.nw);
      if (!part) return;
      const { key, label } = statusOf(part), name = card.querySelector('.nw-name');
      see('n' + i + 's', card.querySelector('.nw-pill'), card, label, key, 'label');
      if (card.classList.contains('nw-hero')) spell(card, card.querySelector('.nw-main'), name.textContent);
      else see('n' + i + 'n', name, card, name.textContent, 'name');
    });
    const calmBox = tile.querySelector('.nw-calm');
    if (calmBox) spell(calmBox, calmBox.querySelector('b'), calmBox.querySelector('b').textContent.replace(/\.$/, ''));
  }
  function service() {
    const sign = document.querySelector('#dashGrid .nw-mb b');
    if (sign) see('mb', sign, sign.parentNode, sign.textContent, sign.parentNode.classList.contains('nw-new') ? 'sign' : sign.parentNode.classList.contains('nw-seen') ? 'seen' : 'dark');
  }

  /* ---- project rows, and the side panel's strip ---- */
  function rows() {
    document.querySelectorAll('#page-project .prow').forEach((row) => {
      const part = findTask(row.dataset.part);
      if (!part) return;
      const { key, label } = statusOf(part), steps = row.querySelector('.prow-steps');
      see('r' + part.id + 's', row.querySelector('.stat-pill'), row, label, key, 'label');
      see('r' + part.id + 'n', row.querySelector('.prow-name'), row, part.title, 'name');
      if (steps) steps.classList.toggle('sb-bar', steps.children.length > 6);
    });
  }
  function panel() {
    const host = document.getElementById('partPanel');
    if (!host || host.classList.contains('hidden')) { [...was.keys()].forEach((k) => { if (k[0] === '@') was.delete(k); }); return; }
    const part = findTask(host.dataset.part);
    if (!part) return;
    const time = Flaps.time(timeLeft(part)), { key, label } = statusOf(part), sign = [part.id, time.n, time.unit, key].join('|');
    let top = host.querySelector(':scope > .sb-top');
    if (top && top.dataset.sb !== sign) { top.remove(); top = null; }
    if (!top) {
      top = make('div', 'sb-top stat-' + key, host);
      top.dataset.sb = sign;
      top.setAttribute('aria-hidden', 'true');      // the same words are in the panel
      digits(top, time.n);
      make('span', '', top).textContent = time.unit || label;
      host.classList.add('sb-has');
    }
    seeDigits('@' + part.id, top, top);
  }

  /* ---- ratings: a row a rating, seven bars of painted lines ---- */
  function bars() {
    const host = document.getElementById('dashRatings');
    if (!host) return;
    const { rated, keys, series, lo, hi } = ThemeKit.weekRatings();
    const fits = rated.length > 0 && rated.length <= 3 && host.closest('[data-mod]').clientHeight - 62 >= rated.length * 44;
    let box = host.querySelector(':scope > .sb-week');
    host.classList.toggle('sb-barred', fits);
    if (!fits) { box?.remove(); return; }
    const sign = JSON.stringify([keys, series.map((s) => [s.metric.name, s.points.map((p) => p.value)])]);
    if (box && box.dataset.sb === sign) return;
    box?.remove();
    box = make('div', 'sb-week', host);
    box.dataset.sb = sign;
    series.forEach((s) => {
      make('span', 'sb-week-name', box).textContent = s.metric.name;
      const row = make('div', 'sb-week-row', box);
      s.points.forEach((p, i) => {
        const slot = make('span', 'sb-slot', row), none = p.value === null;
        slot.title = `${s.metric.name}: ${none ? 'not logged' : niceNum(p.value)}, ${prettyDate(keys[i])}`;
        if (none) return;
        slot.setAttribute('role', 'img');
        slot.setAttribute('aria-label', slot.title);
        make('i', '', slot).style.height = 22 + 78 * ((p.value - lo) / Math.max(1e-6, hi - lo)) + '%';
      });
    });
    make('span', '', box);
    const days = make('div', 'sb-week-days', box);
    keys.forEach((key) => { const d = make('span', '', days); d.textContent = dayNum(key); d.title = prettyDate(key); });
  }

  /* ---- the draw ---- */
  function decorate() {
    if (!on) return;
    if (currentPage === 'dashboard') { headings(); cards(); needs(); service(); ThemeKit.anchors('sb'); }
    if (currentPage === 'workflow') cards();
    if (currentPage === 'project') rows();
    panel();
    skin.draw();
    turnThem();
    if (!measuring) measuring = requestAnimationFrame(measured);
  }
  const watch = watcher(decorate);
  // what has to measure the page waits for the frame, which lays it out anyway
  function measured() {
    measuring = 0;
    if (!on) return;
    if (currentPage === 'dashboard') { bars(); if (moved()) { cards(); needs(); } else if (!sizes.has('hero')) needs(); turnThem(); }   // the rows may have a new height by now
    else if (currentPage === 'workflow' && moved()) { cards(); turnThem(); }
    skin.measured();
    watch.settle();
  }
  function resized() {
    skin.resized();
    sizes.clear();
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
      document.querySelectorAll('.sb-ft, .sb-pct, .sb-big, .sb-top, .sb-week, .sb-anchors, .sb-flip').forEach((n) => n.remove());
      ['sb-row', 'sb-bar', 'sb-barred', 'sb-has'].forEach((c) => document.querySelectorAll('.' + c).forEach((n) => n.classList.remove(c)));
      skin.clear();
      was.clear();
      sizes.clear();
      document.querySelectorAll('[data-sb-size]').forEach((n) => delete n.dataset.sbSize);
      turns = [];
      lastBig = {};
      return;
    }
    watch.start();
    window.addEventListener('resize', resized);
    watch.later();
  }
  return { set, groups, listDrawn: () => { if (on) { rows(); panel(); turnThem(); } } };
};
ThemeKit.register('station', stationBoard(Platform));
ThemeKit.register('airport', stationBoard(Airport));
