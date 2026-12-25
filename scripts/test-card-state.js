// The colour a part is on a given day. Plain node, made-up data:
//   node scripts/test-card-state.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = vm.createContext({ console, crypto: require('crypto').webcrypto, navigator: {}, window: {}, document: {} });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'model.js'), 'utf8'), ctx);
vm.runInContext('var state = { projects: [] };', ctx);
const cardState = vm.runInContext('cardState', ctx);
const addDays = vm.runInContext('addDays', ctx);

const today = '2027-03-10';
const steps = (open, total) => Array.from({ length: total }, (_, i) => ({ id: 's' + i, title: 's', done: i >= open }));
// `left` counts today; `ago` is how long since it was started
const part = ({ length = 7, open = 0, total = 0, left = 10, ago = 0, startIn = -30, started = true, done = false }) => ({
  estDays: length, steps: steps(open, total), done,
  startBy: addDays(today, startIn), deliverBy: addDays(today, left - 1),
  startedOn: started ? addDays(today, -ago) : null
});

const cases = [
  [{ length: 14, open: 4, total: 4, left: 14 }, 'orange'],
  [{ length: 14, open: 4, total: 4, left: 11 }, 'orange'],
  [{ length: 14, open: 4, total: 4, left: 10 }, 'black'],
  [{ length: 14, open: 3, total: 4, left: 11 }, 'blue'],
  [{ length: 14, open: 4, total: 4, left: 20 }, 'blue'],
  [{ length: 7, open: 1, total: 3, left: 1 }, 'orange'],
  [{ length: 7, open: 1, total: 3, left: 0 }, 'black'],
  [{ length: 7, open: 0, total: 3, left: 1 }, 'blue'],
  [{ length: 1, left: 1 }, 'orange'],
  [{ length: 1, left: 0 }, 'black'],
  [{ length: 7, ago: 2, left: 6 }, 'blue'],
  [{ length: 7, left: 5 }, 'black'],
  // not started
  [{ started: false, startIn: 8, left: 30 }, 'green'],
  [{ started: false, startIn: 7, left: 30 }, 'yellow'],
  [{ started: false, startIn: 2, left: 30 }, 'yellow'],
  [{ started: false, startIn: 1, left: 30 }, 'red'],
  [{ started: false, startIn: -5, left: 30 }, 'red'],
  [{ done: true }, 'done']
];

const typedDate = vm.runInContext('typedDate', ctx);
let failed = 0;
[['x (by 27 Dec)', '2026-12-27'], ['x (26 Dec)', '2026-12-26'], ['x (by 3 Jan)', '2027-01-03'], ['x (by 31 Feb)', null], ['x (2 min)', null], ['x', null]]
  .forEach(([name, want]) => { const got = typedDate(name, '2026-12-25'); if (got !== want) { failed++; console.error(name + ': expected ' + want + ', got ' + got); } });
const expect = (label, got, want) => { if (got !== want) { failed++; console.error(`${label}: expected ${want}, got ${got}`); } };
const stepped = (due, done = false, extra = {}) => ({ ...part({ left: 20, ...extra }), steps: [{ id: 'a', title: 'a', done, due }] });
[[stepped(addDays(today, -1)), 'black'], [stepped(today), 'orange'], [stepped(today, false, { started: false, startIn: 9 }), 'red'],
  [stepped(addDays(today, -1), true), 'blue'], [stepped(addDays(today, 3)), 'blue']]
  .forEach(([p, want], i) => expect('step date ' + i, cardState(p, today), want));
cases.forEach(([spec, want]) => expect(JSON.stringify(spec), cardState(part(spec), today), want));
expect('no start date', cardState({ ...part({}), startBy: null }, today), null);
expect('no end date', cardState({ ...part({}), deliverBy: null }, today), null);
console.log(failed ? `${failed} failed` : `${cases.length + 2} card states pass`);


/* ---- the order colours sort in ---- */
const colourRank = vm.runInContext('colourRank', ctx);
const byColour = vm.runInContext('byColour', ctx);
const COLOURS = ['black', 'red', 'orange', 'yellow', 'blue', 'green', 'done'];
const ahead = (n) => addDays(today, n);
const dated = (start, end, startedOn = null, extra = {}) => ({ startBy: ahead(start), deliverBy: ahead(end), startedOn, estDays: 7, steps: [], done: false, ...extra });
const one = {
  black: dated(-9, -3, ahead(-8)), red: dated(0, 20), orange: dated(-1, 6, today), yellow: dated(4, 20),
  blue: dated(-1, 30, today), green: dated(10, 20), done: dated(-1, 5, today, { done: true })
};
const undated = (upkeep) => ({ upkeep, steps: [], done: false });
let sorted = 0;
const same = (got, want, what) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) { console.error('FAIL', what, got, want); process.exit(1); }
  sorted++;
};
for (const [name, t] of Object.entries(one)) same(colourRank(t, today), COLOURS.indexOf(name), name);
same(colourRank(undated('today'), today), COLOURS.indexOf('red'), 'undated today');
same(colourRank(undated('due'), today), COLOURS.indexOf('yellow'), 'undated due');
same(colourRank(undated('idle'), today), COLOURS.indexOf('green'), 'undated idle');
same(byColour(Object.values(one).reverse(), today).map((t) => Object.keys(one).find((k) => one[k] === t)), COLOURS, 'all seven');
const ties = [
  { id: 'undated-first', ...undated('due') }, { id: 'late', ...dated(4, 30) },
  { id: 'soon', ...dated(4, 12) }, { id: 'undated-second', ...undated('due') }, { id: 'soon-too', ...dated(4, 12) }
];
same(byColour(ties, today).map((t) => t.id), ['soon', 'soon-too', 'late', 'undated-first', 'undated-second'], 'ties');
console.log(sorted + ' colour order cases pass');
if (failed) process.exit(1);

/* ---- the words for each colour ---- */
const statusOf = vm.runInContext('statusOf', ctx);
const timeLeft = vm.runInContext('timeLeft', ctx);
let words = 0;
const says = (got, want, what) => {
  if (got !== want) { console.error('FAIL', what, JSON.stringify(got), JSON.stringify(want)); process.exit(1); }
  words++;
};
const label = (t) => { const s = statusOf(t, today); return s.key + ' ' + s.label; };
[['black', 'black Behind'], ['orange', 'orange No time to spare'], ['blue', 'blue On track'], ['red', 'red Start now'],
  ['yellow', 'yellow Starts soon'], ['green', 'green Starts later'], ['done', 'done Done']].forEach(([k, want]) => says(label(one[k]), want, k));
says(label(undated('today')), 'red Do today', 'undated today');
says(label(undated('due')), 'yellow Due', 'undated due');
says(label(undated('idle')), 'none No dates', 'undated idle');
says(timeLeft(dated(-1, 9, today), today), '9 days left', 'nine left');
says(timeLeft(dated(-1, 1, today), today), '1 day left', 'one left');
says(timeLeft(dated(-1, 0, today), today), 'Ends today', 'ends today');
says(timeLeft(dated(-9, -1, today), today), '1 day over', 'one over');
says(timeLeft(dated(4, 20), today), 'Starts in 4 days', 'in four');
says(timeLeft(dated(1, 20), today), 'Starts tomorrow', 'tomorrow');
says(timeLeft(dated(0, 20), today), 'Starts today', 'today');
says(timeLeft(dated(-2, 20), today).startsWith('Due to start '), true, 'past start');
says(timeLeft(one.done, today), '', 'done');
says(timeLeft(undated('due'), today), '', 'undated');
console.log(words + ' wording cases pass');
process.exit(0);
