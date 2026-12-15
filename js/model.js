// All admission operations. Every mutator edits state in place, stamps lastChangeAt,
// and stamps the admission's updatedAt (Import uses it to keep the newer copy of each patient).
import { dayNumber, fmtDM } from './dates.js';
import { uid } from './util.js';

const touch = s => { s.settings.lastChangeAt = Date.now(); };
let current = null; // state of the last mutator call, so per-admission helpers can stamp it
export const mark = a => { a.updatedAt = Date.now(); if (current) touch(current); return a; };
export function bind(state) { current = state; } // app.js binds the live state once unlocked

const byBed = (a, b) => String(a.bed).localeCompare(String(b.bed), 'th', { numeric: true });
const matches = (a, q) => !q || [a.name, a.hn, a.bed, a.dx].join(' ').toLowerCase().includes(q.toLowerCase());

// ---------- admissions ----------
export function admit(state, f) {
  current = state;
  const a = {
    id: uid(), hn: f.hn ?? '', name: f.name ?? '', age: f.age ?? '', sex: f.sex ?? '',
    ward: f.ward ?? '', bed: String(f.bed ?? ''), admitDate: f.admitDate, dx: f.dx ?? '', allergy: f.allergy ?? '',
    status: 'active', out: null, roundedOn: null, updatedAt: Date.now(),
    adm: { cc: '', pi: '', pmh: '', homeMeds: '', social: '', pe: '', ix: '' },
    problems: [], notes: {}, events: [], vitals: {}, labs: {}, meds: [], todos: [],
  };
  if (a.dx) a.problems.push(newProblem(a.dx, a.admitDate));
  state.admissions.push(a);
  touch(state);
  return a;
}
export function findPrevByHN(state, hn) {
  const hits = state.admissions.filter(a => hn && a.hn === hn).sort((x, y) => x.admitDate.localeCompare(y.admitDate));
  const a = hits.at(-1);
  return a ? { name: a.name, age: a.age, sex: a.sex } : null;
}
export function activeList(state, query = '') {
  const groups = new Map();
  for (const a of state.admissions) {
    if (a.status !== 'active' || !matches(a, query)) continue;
    if (!groups.has(a.ward)) groups.set(a.ward, []);
    groups.get(a.ward).push(a);
  }
  return [...groups].map(([ward, items]) => ({ ward, items: items.sort(byBed) }));
}
export function outList(state, query = '') {
  return state.admissions.filter(a => a.status === 'out' && matches(a, query))
    .sort((x, y) => y.out.date.localeCompare(x.out.date));
}
export function discharge(state, a, { type, dest, date }) {
  a.status = 'out'; a.out = { type, dest, date }; a.updatedAt = Date.now(); touch(state);
}
export function readmit(state, a, today) {
  const o = a.out;
  a.status = 'active'; a.out = null;
  addEventRaw(a, today, '', `กลับเข้า ward หลัง ${o.type} ${fmtDM(o.date)}`);
  a.updatedAt = Date.now();
  touch(state);
}
export function removeAdmission(state, id) {
  state.admissions = state.admissions.filter(a => a.id !== id);
  (state.deleted ??= []).push({ id, at: Date.now() });   // so Import from another device doesn't bring it back
  touch(state);
}

// ---------- round status ----------
export const isRounded = (a, today) => a.roundedOn === today;
export function toggleRounded(a, today) { a.roundedOn = isRounded(a, today) ? null : today; mark(a); }
export function roundProgress(state, today) {
  const act = state.admissions.filter(a => a.status === 'active');
  return { done: act.filter(a => isRounded(a, today)).length, total: act.length };
}

// ---------- problems ----------
function newProblem(name, date) { return { id: uid(), name, startDate: date, resolvedDate: null, ap: {} }; }
const prob = (a, id) => a.problems.find(p => p.id === id);
export function activeProblemsOn(a, date) {
  return a.problems.filter(p => p.startDate <= date && (!p.resolvedDate || p.resolvedDate >= date));
}
export function addProblem(a, name, date) { const p = newProblem(name, date); a.problems.push(p); mark(a); return p; }
export function setAP(a, problemId, date, text) {
  const p = prob(a, problemId);
  if (text) p.ap[date] = text; else delete p.ap[date];
  mark(a);
}
export function resolveProblem(a, problemId, date) { prob(a, problemId).resolvedDate = date; mark(a); }
export function reopenProblem(a, problemId) { prob(a, problemId).resolvedDate = null; mark(a); }
export function timeline(a, problem) {
  return Object.keys(problem.ap).sort().map(date => ({ day: dayNumber(a.admitDate, date), date, text: problem.ap[date] }));
}
export function sortedProblems(a) {
  return [...a.problems.filter(p => !p.resolvedDate), ...a.problems.filter(p => p.resolvedDate)];
}

// ---------- notes, events, todos ----------
export function setNote(a, date, field, text) {
  a.notes[date] ??= { s: '', o: '', other: '' };
  a.notes[date][field] = text;
  mark(a);
}
export function yesterdayValue(a, date, kind) {
  const p = prob(a, kind);
  const src = p ? p.ap : Object.fromEntries(Object.entries(a.notes).map(([d, n]) => [d, n[kind]]));
  const prev = Object.keys(src).filter(d => d < date && src[d]).sort().at(-1);
  return prev ? src[prev] : '';
}
function addEventRaw(a, date, time, text) {
  a.events.push({ date, time, text });
  a.events.sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
}
export function addEvent(a, date, time, text) { addEventRaw(a, date, time, text); mark(a); }
export const pendingTodos = a => a.todos.filter(t => !t.done);
export function addTodo(a, text) { const t = { id: uid(), text, done: false }; a.todos.push(t); mark(a); return t; }
export function toggleTodo(a, id) { const t = a.todos.find(x => x.id === id); t.done = !t.done; mark(a); }

// ---------- vitals, labs, meds ----------
export function setVitals(a, date, v) { a.vitals[date] = { ...v }; mark(a); }
export function setLabs(a, date, values) {
  const day = (a.labs[date] ??= {});
  for (const [k, v] of Object.entries(values)) if (v !== '' && v != null) day[k] = String(v);
  if (!Object.keys(day).length) delete a.labs[date];
  mark(a);
}
export function labTable(a) {
  const dates = Object.keys(a.labs).sort();
  const names = [];
  for (const d of dates) for (const k of Object.keys(a.labs[d])) if (!names.includes(k)) names.push(k);
  return { dates, rows: names.map(name => ({ name, values: dates.map(d => a.labs[d][name] ?? '') })) };
}
export function vitalsTable(a) {
  const dates = Object.keys(a.vitals).sort(), v = d => a.vitals[d];
  const row = (key, f) => ({ key, values: dates.map(d => f(v(d)) ?? '') });
  return {
    dates,
    rows: [
      row('T', x => x.t),
      row('BP', x => (x.sbp || x.dbp) ? `${x.sbp}/${x.dbp}` : ''),
      row('HR', x => x.hr), row('RR', x => x.rr), row('SpO2', x => x.spo2), row('Pain', x => x.pain),
    ],
  };
}
export function addMed(a, name, startDate) { const m = { id: uid(), name, startDate, stopDate: null }; a.meds.push(m); mark(a); return m; }
export function stopMed(a, id, date) { a.meds.find(m => m.id === id).stopDate = date; mark(a); }
