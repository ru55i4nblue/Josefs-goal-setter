'use strict';
/* ============================================================
   The Airport theme: a 1970s terminal at dusk. The shared board (station.js)
   adds the flaps and digits; this skin paints the window behind the page and
   the materials, and adds the aeroplane on the week's runway, a gate code on
   each project and a row of flaps behind the smaller departures.

   Nothing here touches the app's own words, and clear() takes it all away.
   ============================================================ */
const Airport = (() => {
  const { make } = ThemeKit;
  const WIDE = 1100;                       // narrower than this there is no window, only dusk
  const LETTERED = /^[\p{Script=Latin}\p{N}\p{P}\p{Sc}\p{Sm} ]+$/u;
  const CELLS = [21, 16];                  // a letter's flap with its gap: usual, then tighter
  let waiting = 0, wallSize = '', materials = null;

  /* ---- pictures, each made once ---- */
  let seed = 1;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')];
  };
  const picture = (c, type) => `url(${c.toDataURL(type, .9)})`;
  function shade(x, stops, x0, y0, x1, y1, box) {
    const g = x.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([at, colour]) => g.addColorStop(at, colour));
    x.fillStyle = g;
    x.fillRect(...box);
  }

  // the terminal window: sky, the far side of the field, runway lamps and mullions
  function terminalWindow(W, H) {
    seed = 7;
    const [c, x] = canvas(W, H), horizon = Math.round(H * .74);
    shade(x, [[0, '#0f1a33'], [.35, '#1d3157'], [.62, '#3d557c'], [.82, '#6f6d7c'], [.93, '#a67f62'], [1, '#c2915a']], 0, 0, 0, horizon, [0, 0, W, horizon]);
    x.filter = 'blur(5px)';
    for (let i = 0; i < 16; i++) {
      x.fillStyle = `rgb(20 30 56 / ${.08 + random() * .13})`;
      x.beginPath();
      x.ellipse(random() * W, horizon * (.45 + random() * .46), 90 + random() * 240, 2 + random() * 5, 0, 0, 7);
      x.fill();
    }
    x.filter = 'none';
    x.fillStyle = '#1b2233';
    x.beginPath();
    x.moveTo(0, horizon);
    for (let X = 0; X <= W + 80; X += 80) x.lineTo(X, horizon - 7 - random() * 9);
    x.lineTo(W, horizon);
    x.fill();
    // a satellite pier and the control tower
    const tower = W * .815;
    x.fillStyle = '#141a29';
    x.fillRect(W * .62, horizon - 22, 260, 22);
    x.fillRect(tower, horizon - 92, 9, 92);
    x.fillRect(tower + 3, horizon - 118, 2, 14);
    x.beginPath();
    x.moveTo(tower - 13, horizon - 104);
    x.lineTo(tower + 22, horizon - 104);
    x.lineTo(tower + 14, horizon - 90);
    x.lineTo(tower - 5, horizon - 90);
    x.fill();
    shade(x, [[0, '#1c2130'], [.3, '#10141d'], [1, '#0a0d12']], 0, horizon, 0, H, [0, horizon, W, H - horizon]);
    // [first, spacing, below the horizon, radius, colour]
    [[20, 34, 14, 1, '#d9a85c'], [9, 62, 46, 1.4, '#cfe0ff'], [40, 104, 100, 2, '#ffd58a'], [12, 150, 170, 2.2, '#5f93e8']].forEach(([first, step, down, size, colour]) => {
      x.shadowColor = x.fillStyle = colour;
      x.shadowBlur = size * 5;
      for (let X = first; X < W; X += step) {
        x.beginPath();
        x.arc(X, horizon + down, size, 0, 7);
        x.fill();
      }
    });
    x.shadowBlur = 0;
    // the hall's ceiling lights, faint in the glass
    x.filter = 'blur(3px)';
    for (let j = 0; j < 3; j++) {
      x.fillStyle = `rgb(255 232 190 / ${.07 - j * .018})`;
      for (let X = -60 + j * 70; X < W; X += 250 - j * 20) x.fillRect(X, 70 + j * 48, 120 - j * 24, 5 - j);
    }
    x.filter = 'none';
    const mullion = (X, Y, w, h) => {
      x.fillStyle = '#0a0d13';
      x.fillRect(X, Y, w, h);
      x.fillStyle = 'rgb(175 195 230 / .2)';
      x.fillRect(X, Y, w > h ? w : 1, w > h ? 1 : h);
    };
    for (let i = 0; i <= 8; i++) mullion(Math.round(i * W / 8) - (i === 8 ? 5 : i ? 3 : 0), 0, 6, H);
    mullion(0, Math.round(H * .4), W, 5);
    mullion(0, H - 92, W, 7);
    return picture(c, 'image/jpeg');
  }

  // brushed aluminium for the frames, and a fine grain for paint and card
  function surfaces() {
    seed = 3;
    const [metal, p] = canvas(600, 64);
    shade(p, [[0, '#3f454d'], [.5, '#30353c'], [1, '#272b31']], 0, 0, 0, 64, [0, 0, 600, 64]);
    for (let i = 0; i < 1500; i++) {
      p.fillStyle = random() < .5 ? `rgb(255 255 255 / ${random() * .06})` : `rgb(0 0 0 / ${random() * .09})`;
      const X = random() * 600, Y = Math.floor(random() * 64), w = 20 + random() * 160;
      p.fillRect(X, Y, w, 1);
      p.fillRect(X - 600, Y, w, 1);
    }
    const [grain, q] = canvas(128, 128);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
      q.fillStyle = random() < .5 ? `rgb(255 255 255 / ${random() * .045})` : `rgb(0 0 0 / ${random() * .06})`;
      q.fillRect(i, j, 1, 1);
    }
    return { '--ap-metal': picture(metal, 'image/png'), '--ap-grain': picture(grain, 'image/png') };
  }

  function paint() {
    const style = document.body.style;
    materials = materials || surfaces();
    Object.entries(materials).forEach(([name, value]) => { if (!style.getPropertyValue(name)) style.setProperty(name, value); });
    const size = innerWidth >= WIDE ? innerWidth + 'x' + innerHeight : '';
    if (size === wallSize) return;
    wallSize = size;
    if (size) style.setProperty('--ap-window', terminalWindow(innerWidth, innerHeight));
    else style.removeProperty('--ap-window');
  }

  /* ---- what is added to the page ---- */
  /* a wide-body from the side, nose to the right */
  const PLANE = '<svg viewBox="0 0 104 34"><path d="M8 15 3 1.5h9L27 14z" fill="#f6c21c"/>'
    + '<path d="M4 17q2-4 12-4h70q10 0 16 6 1.5 2-1 3.5-4 2.5-12 2.5H34Q16 24 4 17z" fill="#dfe3e8"/>'
    + '<path d="M5 17.5h13l-9 4H4z" fill="#aab1ba"/><path d="M46 21h17L44 32h-6z" fill="#9aa2ad"/>'
    + '<rect x="51" y="24.5" width="15" height="6" rx="3" fill="#6b7380"/><rect x="63" y="25" width="3" height="5" rx="1.5" fill="#23282f"/>'
    + '<path d="M26 17.8h62" stroke="#343c49" stroke-width="1.7" stroke-dasharray="1.6 2.2" fill="none"/>'
    + '<path d="M91 14.5q5 1 8 3.5h-9z" fill="#1d2431"/></svg>';
  function plane() {
    const fill = document.querySelector('.weekly-bar-fill');
    if (!fill || fill.querySelector('.ap-plane')) return;
    const out = make('span', 'ap-plane', fill);
    out.setAttribute('aria-hidden', 'true');
    out.innerHTML = PLANE;
  }
  // decoration only: a letter and number from the project's place in the list
  function gates() {
    document.querySelectorAll('#dashGrid > .pbox').forEach((box) => {
      const head = box.querySelector(':scope > .pbox-head');
      const at = state.projects.findIndex((p) => 'project:' + p.id === box.dataset.mod);
      if (!head || at < 0) return;
      const code = 'ABCDEFGH'[at % 8] + (at + 1);
      let gate = head.querySelector(':scope > .ap-gate');
      if (!gate) {
        gate = document.createElement('span');
        gate.className = 'ap-gate';
        gate.setAttribute('aria-hidden', 'true');
        head.prepend(gate);
      }
      if (gate.textContent !== code) gate.textContent = code;
    });
  }
  /* The smaller departures keep their own words; a row of flaps is painted behind
     them, a flap to a letter. A name too long for one row, or in letters the
     flaps lack, stays in plain lettering so that all of it shows. */
  function flapNames() {
    const names = [...document.querySelectorAll('#dashGrid .nw-card:not(.nw-hero) .nw-name')];
    const rooms = names.map((n) => n.parentElement.clientWidth);
    names.forEach((name, i) => {
      const text = name.textContent.trim(), letters = [...text].length;
      const cell = LETTERED.test(text) && rooms[i] > 0 ? CELLS.find((c) => letters < Math.floor(rooms[i] / c)) : null;
      name.classList.toggle('ap-flaps', !!cell);
      if (!cell) {
        delete name.dataset.ap;
        name.removeAttribute('style');
        return;
      }
      const sign = cell + ':' + Math.floor(rooms[i] / cell);
      if (name.dataset.ap === sign) return;
      name.dataset.ap = sign;
      name.style.setProperty('--cell', cell + 'px');
      name.style.setProperty('--cells', Math.floor(rooms[i] / cell));
    });
  }

  /* A pass has a stub only where the card has room for one: elsewhere it keeps
     the shared stacked shape. Every size is read before any class is set. */
  const STUB = { width: 205, height: 108, row: 60, tight: 470 };
  const CARDS = '.page:not(.hidden) :is(#dashGrid, .wf-list) .part';
  const shapes = new Map();              // how each card came out last time: a redraw starts from there
  function shape(card, [stub, tight]) {
    card.classList.toggle('ap-stub', stub);
    card.classList.toggle('ap-tight', tight);
  }
  function recall() {
    document.querySelectorAll(CARDS).forEach((card) => {
      const was = shapes.get(card.dataset.sbSize);
      if (was) shape(card, was);
    });
  }
  function stubs() {
    /* A box out of sight is not laid out until it is scrolled to, and measuring it
       would make the browser do that work each time: it is shaped when it appears. */
    const cards = [...document.querySelectorAll(CARDS)].filter((card) => card.checkVisibility({ contentVisibilityAuto: true }));
    const sizes = cards.map((c) => [c.clientWidth, c.clientHeight]);
    cards.forEach((card, i) => {
      const [width, height] = sizes[i], row = card.classList.contains('sb-row');
      const room = row ? height >= STUB.row : width >= STUB.width && height >= STUB.height;
      const now = [room, room && row && width < STUB.tight];
      shape(card, now);
      if (card.dataset.sbSize) shapes.set(card.dataset.sbSize, now);
    });
  }
  let coming = 0;
  const appeared = (e) => { if (!e.skipped && !coming) coming = requestAnimationFrame(() => { coming = 0; stubs(); }); };
  function draw() {
    paint();
    plane();
    if (currentPage === 'dashboard') gates();
    recall();
    document.addEventListener('contentvisibilityautostatechange', appeared, true);   // the same listener is only ever added once
  }
  function measured() {
    if (currentPage === 'dashboard' || currentPage === 'workflow') stubs();
    if (currentPage === 'dashboard') flapNames();
  }
  // the window is redrawn once the resizing has stopped
  function resized() {
    clearTimeout(waiting);
    waiting = setTimeout(paint, 180);
  }
  function clear() {
    clearTimeout(waiting);
    cancelAnimationFrame(coming);
    coming = 0;
    shapes.clear();
    document.removeEventListener('contentvisibilityautostatechange', appeared, true);
    wallSize = '';
    document.querySelectorAll('.ap-plane, .ap-gate').forEach((n) => n.remove());
    document.querySelectorAll('.ap-stub, .ap-tight').forEach((n) => n.classList.remove('ap-stub', 'ap-tight'));
    document.querySelectorAll('.ap-flaps, [data-ap]').forEach((n) => {
      n.classList.remove('ap-flaps');
      delete n.dataset.ap;
      n.removeAttribute('style');
    });
    ['--ap-window', '--ap-metal', '--ap-grain'].forEach((name) => document.body.style.removeProperty(name));
    if (!document.body.getAttribute('style')) document.body.removeAttribute('style');
  }
  return { draw, measured, resized, clear };
})();
