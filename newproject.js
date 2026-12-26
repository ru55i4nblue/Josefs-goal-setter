/* ============================================================
   New project: a page of its own
   ------------------------------------------------------------
   The project on one side, its cards on the other, all made together. Nothing
   is saved until "Create project", and what was typed is kept while the app is
   open, so leaving for another page loses nothing. The inbox makes projects
   with the same createProject(), so both ways give the same result.
   ============================================================ */

const NP_LENGTHS = [['1d', '1 day'], ['1w', '1 week'], ['2w', '2 weeks']];
const npCard = (title = '') => ({ title, start: '', end: '', length: '1w', weight: 2, steps: '', note: '' });
const npBlank = () => ({ name: '', note: '', start: '', end: '', color: nextProjectColour(), cards: [npCard()], open: 0, slot: null, from: 'dashboard' });
let npDraft = null;

const npUsed = (c) => !!(c.title.trim() || c.start || c.end || c.steps.trim() || c.note.trim());
const npTouched = (d) => !!(d.name.trim() || d.note.trim() || d.start || d.end || d.cards.some(npUsed));

// slot: the empty space on the dashboard the project should fill
function openNewProject(slot = null) {
  if (!npDraft) npDraft = npBlank();
  npDraft.slot = slot;
  npDraft.from = currentPage === 'workflow' ? 'workflow' : 'dashboard';
  showPage('newproject');
  $('#page-newproject').scrollTop = 0;
  $('#npName').focus();
}

function leaveNewProject() {
  const was = npDraft;
  npDraft = null;
  showPage(was.from);
  if (npTouched(was)) toast('New project thrown away', 'Undo', () => { npDraft = was; showPage('newproject'); });
}

function npProblem(d) {
  if (!d.name.trim()) return ['Give the project a name first.', '#npName'];
  const same = state.projects.some((p) => p.name.trim().toLowerCase() === d.name.trim().toLowerCase());
  if (same) return ['You already have a project with that name.', '#npName'];
  if (partDatesProblem(null, d.start, d.end)) return [DATE_ORDER, '#npStart'];
  for (let i = 0; i < d.cards.length; i++) {
    const c = d.cards[i];
    if (!npUsed(c)) continue;
    if (!c.title.trim()) return [`Card ${i + 1} needs a name.`, i];
    const late = partDatesProblem({ startBy: d.start, deliverBy: d.end }, c.start, c.end);
    if (late) return [`${late} for the card "${c.title.trim()}"`, i];
  }
  return null;
}

function createNewProject() {
  const d = npDraft, wrong = npProblem(d);
  if (wrong) {
    if (typeof wrong[1] === 'number') { d.open = wrong[1]; drawNewCards(); npFocusCard(wrong[1]); }
    else $(wrong[1]).focus();
    $('#npProblem').textContent = wrong[0];
    return;
  }
  const cards = d.cards.filter(npUsed);
  const made = inOneGo(() => createProject({
    name: d.name, color: d.color, note: d.note.trim(), start: d.start || null, end: d.end || null,
    parts: cards.map((c) => ({
      title: c.title, start: c.start || null, end: c.end || null, length: c.length, weight: c.weight, note: c.note.trim(),
      steps: c.steps.split('\n').map((s) => s.trim()).filter(Boolean)
    }))
  }));
  npDraft = null;
  if (d.slot) fillSlot(d.slot, 'project:' + made.id);
  goProject(made.id);
  projectFrom = d.from;
  toast(`\u201c${made.name}\u201d added` + (cards.length ? ` with ${cards.length} card${cards.length === 1 ? '' : 's'}` : ''));
}

/* ---- drawing ---- */
function npField(host, label, node, id) {
  const l = host.appendChild(el('label', 'field-label'));
  l.textContent = label;
  l.htmlFor = node.id = id;
  host.appendChild(node);
  return node;
}
function npInput(tag, cls, value, set, more = {}) {
  const n = Object.assign(el(tag, cls), more);
  n.value = value;
  n.addEventListener('input', () => { set(n.value); $('#npProblem').textContent = ''; });
  return n;
}

function renderNewProject() {
  const host = $('#page-newproject');
  if (!npDraft) npDraft = npBlank();
  const d = npDraft;
  host.textContent = '';

  const head = host.appendChild(el('div', 'np-head'));
  head.appendChild(el('h1', 'archive-title')).textContent = 'New project';
  const acts = head.appendChild(el('div', 'np-acts'));
  acts.appendChild(uiButton('btn-ghost', 'Cancel', 'np:cancel', leaveNewProject));
  acts.appendChild(uiButton('btn-primary', 'Create project', 'np:create', createNewProject)).title = 'Ctrl+Enter';
  const problem = host.appendChild(el('p', 'date-error np-problem'));
  problem.id = 'npProblem';
  problem.setAttribute('role', 'alert');

  const cols = host.appendChild(el('div', 'np-cols'));
  const about = cols.appendChild(el('section', 'create-card np-about'));
  const name = npField(about, 'Name', npInput('input', 'text-input np-name', d.name, (v) => { d.name = v; },
    { maxLength: 60, placeholder: 'What are you working towards?', autocomplete: 'off' }), 'npName');
  name.onkeydown = (e) => { if (e.key === 'Enter' && !e.ctrlKey && !e.isComposing) { e.preventDefault(); npFocusCard(0); } };
  npField(about, 'Why it matters', npInput('textarea', 'text-area np-grow', d.note, (v) => { d.note = v; }, { rows: 3, placeholder: 'Optional' }), 'npNote');
  const dates = about.appendChild(el('div', 'np-pair'));
  npField(dates.appendChild(el('div')), 'Starts', npInput('input', 'text-input', d.start, (v) => { d.start = v; }, { type: 'date' }), 'npStart');
  npField(dates.appendChild(el('div')), 'Ends', npInput('input', 'text-input', d.end, (v) => { d.end = v; }, { type: 'date' }), 'npEnd');
  about.appendChild(el('span', 'field-label')).textContent = 'Colour';
  about.appendChild(colourPick(d.color, (c) => { d.color = c; }));

  const cards = cols.appendChild(el('section', 'create-card np-cards'));
  cards.appendChild(el('h2', 'create-h2')).textContent = 'Cards';
  cards.appendChild(el('p', 'modal-hint')).textContent = 'The pieces it breaks into. Enter starts the next one, and a pasted list becomes one card per line.';
  cards.appendChild(el('ol', 'np-list')).id = 'npList';
  cards.appendChild(uiButton('btn-ghost np-add', '\uff0b Add card', 'np:add', () => npAdd(d.cards.length)));
  drawNewCards();
}

function drawNewCards() {
  const list = $('#npList'), d = npDraft;
  list.textContent = '';
  d.cards.forEach((c, i) => {
    const row = list.appendChild(el('li', 'np-card' + (i === d.open ? ' is-open' : '')));
    const top = row.appendChild(el('div', 'np-top'));
    const title = top.appendChild(npInput('input', 'text-input np-title', c.title, (v) => { c.title = v; },
      { placeholder: i ? 'Next card' : 'First card', autocomplete: 'off' }));
    title.setAttribute('aria-label', `Card ${i + 1} name`);
    title.onfocus = () => { if (d.open !== i) { d.open = i; drawNewCards(); npFocusCard(i); } };
    title.onkeydown = (e) => npKeys(e, i);
    title.onpaste = (e) => npPaste(e, i);
    if (i !== d.open) {
      const steps = c.steps.split('\n').filter((s) => s.trim()).length;
      const sum = [c.start && shortDate(c.start), c.end && 'ends ' + shortDate(c.end), steps && `${steps} step${steps === 1 ? '' : 's'}`].filter(Boolean).join(' \u00b7 ');
      if (sum) top.appendChild(el('span', 'np-sum')).textContent = sum;
    }
    if (d.cards.length > 1) {
      const gone = top.appendChild(uiButton('row-del np-gone', '\u2715', 'np:gone' + i, () => npRemove(i)));
      gone.setAttribute('aria-label', `Remove card ${i + 1}`);
    }
    if (i !== d.open) return;

    const more = row.appendChild(el('div', 'np-more'));
    const cell = () => more.appendChild(el('div'));
    npField(cell(), 'Starts', npInput('input', 'text-input', c.start, (v) => { c.start = v; }, { type: 'date' }), 'npcStart');
    npField(cell(), 'Ends', npInput('input', 'text-input', c.end, (v) => { c.end = v; }, { type: 'date' }), 'npcEnd');
    npField(cell(), 'Time needed', npSelect(NP_LENGTHS, c.length, (v) => { c.length = v; }), 'npcLength');
    npField(cell(), 'Importance', npSelect(IMPORTANCE.map((t, n) => [n + 1, t]), c.weight, (v) => { c.weight = Number(v); }), 'npcWeight');
    const wide = more.appendChild(el('div', 'np-wide'));
    npField(wide, 'Steps, one on each line', npInput('textarea', 'text-area np-grow', c.steps, (v) => { c.steps = v; }, { rows: 3, placeholder: 'Optional' }), 'npcSteps');
  });
}
function npSelect(choices, value, set) {
  const s = el('select', 'text-input');
  choices.forEach(([v, text]) => { const o = s.appendChild(el('option')); o.value = v; o.textContent = text; });
  s.value = value;
  s.onchange = () => set(s.value);
  return s;
}

const npFocusCard = (i) => { const n = $('#npList').querySelectorAll('.np-title')[i]; if (n) n.focus(); };
function npAdd(at) {
  npDraft.cards.splice(at, 0, npCard());
  npDraft.open = at;
  drawNewCards();
  npFocusCard(at);
}
function npRemove(i) {
  npDraft.cards.splice(i, 1);
  npDraft.open = Math.max(0, i - 1);
  drawNewCards();
  npFocusCard(npDraft.open);
}
function npKeys(e, i) {
  const cards = npDraft.cards;
  if (e.isComposing || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!cards[i].title.trim()) return;                    // one empty card at a time
    if (cards[i + 1] && !npUsed(cards[i + 1])) npFocusCard(i + 1); else npAdd(i + 1);
  } else if (e.key === 'Backspace' && cards.length > 1 && !npUsed(cards[i])) {
    e.preventDefault();
    npRemove(i);
  }
}
function npPaste(e, i) {
  const lines = e.clipboardData.getData('text').split(/\r?\n/).map((s) => s.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  if (lines.length < 2) return;
  e.preventDefault();
  const card = npDraft.cards[i];
  card.title = (card.title.trim() + ' ' + lines[0]).trim();
  npDraft.cards.splice(i + 1, 0, ...lines.slice(1).map((s) => npCard(s)));
  npDraft.open = i + lines.length - 1;
  drawNewCards();
  npFocusCard(npDraft.open);
}

/* ---- colours, here and in Edit project ---- */
function colourPick(current, pick) {
  const box = el('div', 'cat-swatches np-colours');
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', 'Colour');
  CAT_COLORS.forEach(([id, label]) => {
    const s = box.appendChild(el('button', 'swatch ' + id));
    s.type = 'button';
    s.title = label;
    s.setAttribute('role', 'radio');
    s.setAttribute('aria-label', label);
    const on = (yes) => { s.classList.toggle('active', yes); s.setAttribute('aria-checked', yes); };
    on(id === current);
    s.onclick = () => {
      box.querySelectorAll('.swatch').forEach((n) => { n.classList.remove('active'); n.setAttribute('aria-checked', false); });
      on(true);
      pick(id);
    };
  });
  return box;
}

window.addEventListener('keydown', (e) => {
  if (currentPage !== 'newproject' || document.querySelector('.modal-overlay:not(.hidden)')) return;
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); createNewProject(); }
});
