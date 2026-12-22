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
process.exit(failed ? 1 : 0);
