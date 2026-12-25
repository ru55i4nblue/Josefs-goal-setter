const $ = (s) => document.querySelector(s);

function taskRow(t, color) {
  const row = document.createElement('div');
  row.className = 'wtask clickable' + (t.done ? ' done' : '');
  row.title = 'Click to check off';

  const box = document.createElement('span');
  box.className = `box ${t.color || color}` + (t.done ? ' done' : '');

  const name = document.createElement('span');
  name.className = 'wname';
  name.textContent = t.title;

  const due = document.createElement('span');
  due.className = 'wdue' + (t.overdue ? ' overdue' : t.now ? ' today' : '');
  due.textContent = t.due || '';

  row.onclick = () => {
    if (!window.widgetAPI || !window.widgetAPI.toggle) return;
    row.classList.toggle('done');
    box.classList.toggle('done');
    window.widgetAPI.toggle(t.kind, t.id);
  };

  row.appendChild(box);
  if (!t.project) { row.append(name, due); return row; }

  // from any project: its status and where it belongs go under the title
  const text = document.createElement('div');
  text.className = 'two';
  const under = document.createElement('div');
  under.className = 'under';
  const from = document.createElement('span');
  from.className = 'from';
  from.textContent = t.project;
  under.append(due, from);
  text.append(name, under);
  row.appendChild(text);
  return row;
}

function buildSection(sec) {
  const wrap = document.createElement('div');
  wrap.className = 'section';

  const head = document.createElement('div');
  head.className = 'sec-head';
  if (sec.dot !== false) {
    const mark = document.createElement('span');
    mark.className = `dot ${sec.color}`;
    head.append(mark, ' ');
  }
  head.append(sec.label);
  if (typeof sec.pct === 'number') {
    const pct = document.createElement('span');
    pct.className = 'pct ' + (sec.color === 'neon' ? 'neon-text' : 'purple-text');
    pct.textContent = sec.pct + '%';
    head.appendChild(pct);
  } else if (sec.note) {
    const note = document.createElement('span');
    note.className = 'sec-note';
    note.textContent = sec.note;
    head.appendChild(note);
  }
  wrap.appendChild(head);

  const tasks = document.createElement('div');
  tasks.className = 'tasks';
  if (!sec.tasks.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = sec.empty || 'Nothing left';
    tasks.appendChild(e);
  } else {
    sec.tasks.forEach((t) => tasks.appendChild(taskRow(t, sec.color)));
  }
  wrap.appendChild(tasks);
  return wrap;
}

// the window hugs the card, and stops 60px short of the screen (main.js): past
// that the list scrolls
function fit() {
  if (window.widgetAPI && window.widgetAPI.resize) {
    const card = document.querySelector('.card');
    card.style.maxHeight = Math.max(288, screen.availHeight - 72) + 'px';
    window.widgetAPI.resize(card.offsetHeight + 12);
  }
}

function applyData(d) {
  dressWidget(d.theme);
  const host = $('#sections');
  host.innerHTML = '';
  (d.sections || []).forEach((sec) => host.appendChild(buildSection(sec)));
  fit();
  document.fonts.ready.then(fit);   // Poster and Tokyo load their lettering
}
window.__applyWidgetData = applyData; // exposed for preview testing

if (window.widgetAPI) {
  window.widgetAPI.onData(applyData);
  $('#closeBtn').onclick = () => window.widgetAPI.close();
  $('#openBtn').onclick = () => window.widgetAPI.openApp();
}
