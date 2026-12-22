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

let failed = 0;
const expect = (label, got, want) => { if (got !== want) { failed++; console.error(`${label}: expected ${want}, got ${got}`); } };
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
process.exit(failed ? 1 : 0);
