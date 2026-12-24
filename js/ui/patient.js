// Page 2: one patient, problem-oriented tabs.
import { app, $, actions, inputs, changed, edited, render, formSheet, toast } from '../core.js';
import * as M from '../model.js';
import { dayNumber, fmtDM } from '../dates.js';
import { esc } from '../util.js';
import { renderAdmission } from './admission.js';

export const locked = a => app.readOnly || a.status === 'out';
const ro = a => (locked(a) ? 'readonly' : '');
const D = (a, d) => dayNumber(a.admitDate, d);
const range = (a, s, e) => `D${D(a, s)}–${e ? 'D' + D(a, e) : ''}`;
const nowHM = () => new Date().toTimeString().slice(0, 5);

export function header(a) {
  const allergy = a.allergy && a.allergy !== 'ปฏิเสธ' ? `<div class="allergy">⚠ แพ้ยา: ${esc(a.allergy)}</div>` : '';
  const dn = D(a, a.status === 'out' ? a.out.date : app.today);
  return `<div class="nav">${app.isWide() ? '<span class="spacer"></span>' : '<button class="navbtn" data-act="back">‹ รายชื่อ</button>'}
      <span class="small">เตียง ${esc(a.bed)} · ${esc(a.name)}</span><span class="saved"></span></div>
    <div class="largetitle t2">เตียง ${esc(a.bed)} · ${esc(a.name)} ${esc(a.age)}${esc(a.sex)}</div>
    <div class="sub">HN ${esc(a.hn)} · admit ${fmtDM(a.admitDate)} · <span class="dn">D${dn}</span>${
      a.status === 'out' ? ` · ${esc(a.out.type)} ${fmtDM(a.out.date)}` : ''}</div>
    ${allergy}
    <div class="head"><div class="row"><span class="k">Dx</span><input data-in="dx" value="${esc(a.dx)}" ${ro(a)} aria-label="Diagnosis"></div>
      <button class="admrow" data-act="adm"><span>📋 Admission note</span><span>›</span></button>
      <button class="admrow" data-act="pdf"><span>📄 สรุปเป็น PDF</span><span>›</span></button></div>`;
}

const table = (dates, rows, label) => dates.length
  ? `<div class="tblwrap"><table class="tbl"><tr><th></th>${dates.map(d => `<th>${fmtDM(d)}</th>`).join('')}</tr>${
      rows.map(r => `<tr><td>${esc(r[label])}</td>${r.values.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>`
  : '<p class="note">ยังไม่มีข้อมูล</p>';

export const labNames = () => {
  const s = new Set(app.state.settings.labPanels.flatMap(p => p.items));
  for (const a of app.state.admissions) for (const d of Object.values(a.labs)) for (const k of Object.keys(d)) s.add(k);
  return `<datalist id="labnames">${[...s].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
};
export const panelButtons = () => `<div class="panels edit">${app.state.settings.labPanels.map((p, i) =>
  `<button data-act="labPanel" data-i="${i}">${esc(p.name)}</button>`).join('')}<button data-act="labOne">＋ ทีละตัว</button></div>`;

function tabProblems(a) {
  const ps = M.sortedProblems(a), act = ps.filter(p => !p.resolvedDate).length;
  return `<div class="sec"><div class="sech"><span>Active ${act} · Resolved ${ps.length - act}</span></div>${ps.map(p => {
    const tl = M.timeline(a, p);
    return `<div class="prob ${p.resolvedDate ? 'resolved' : ''}">
      <div class="ph"><span class="dot"></span><span>${esc(p.name)}</span><span class="rng">${range(a, p.startDate, p.resolvedDate)}</span>
        <span class="st">${p.resolvedDate ? `resolved D${D(a, p.resolvedDate)}` : 'active'}</span>
        ${p.resolvedDate ? `<button class="mini edit" data-act="reopen" data-pid="${p.id}">เปิดกลับ</button>` : ''}</div>
      ${tl.length ? `<div class="tl">${tl.map(x => `<div><b>D${x.day}</b>${esc(x.text)}</div>`).join('')}</div>`
                  : '<div class="note tight">ยังไม่มีบันทึก · เขียนใน A&amp;P ของแท็บ Note</div>'}</div>`;
  }).join('')}<button class="addrow edit" data-act="addProb">＋ problem ใหม่</button></div>`;
}

function prevNotes(a) {
  const dates = new Set(Object.keys(a.notes));
  for (const p of a.problems) for (const d of Object.keys(p.ap)) dates.add(d);
  return [...dates].filter(d => d < app.today).sort().reverse().map(d => {
    const n = a.notes[d] ?? {};
    const lines = [['S', n.s], ['O', n.o], ...a.problems.map(p => [p.name, p.ap[d]]), ['อื่นๆ', n.other]].filter(([, v]) => v);
    return `<details class="prev"><summary>D${D(a, d)} · ${fmtDM(d)}</summary>${lines.map(([k, v]) => `<div><b>${esc(k)}</b>${esc(v)}</div>`).join('')}</details>`;
  }).join('');
}

function tabNote(a) {
  const t = app.today, n = a.notes[t] ?? {};
  const copyBtn = k => M.yesterdayValue(a, t, k) ? `<button class="copy edit" data-act="copyY" data-k="${k}">คัดลอกจากเมื่อวาน</button>` : '';
  const so = (k, l) => `<div class="sec"><div class="sech"><span>${l}</span>${copyBtn(k)}</div>
    <textarea class="field" data-in="note" data-k="${k}" rows="2" placeholder="${l}…" ${ro(a)}>${esc(n[k])}</textarea></div>`;
  const aps = M.activeProblemsOn(a, t).map((p, i) => {
    const ok = p.resolvedDate === t;
    return `<div class="apbox"><div class="aph"><span>${i + 1}. ${esc(p.name)}</span><span class="acts">${copyBtn(p.id)}
      <button class="rs edit ${ok ? 'ok' : ''}" data-act="resolve" data-pid="${p.id}"><span class="box">${ok ? '✓' : ''}</span>resolved</button></span></div>
      <textarea class="field" data-in="ap" data-pid="${p.id}" rows="1" placeholder="assessment / plan ของ ${esc(p.name)}" ${ro(a)}>${esc(p.ap[t])}</textarea></div>`;
  }).join('');
  const prev = prevNotes(a);
  return `<div class="sec daybar"><b>${fmtDM(t)} · D${D(a, t)}</b><span class="saved"></span></div>
    ${so('s', 'S')}${so('o', 'O')}
    <div class="sec"><div class="sech"><span>A&amp;P · แยกราย problem</span></div>${aps}
      <div class="aph"><span class="muted">อื่นๆ</span></div>
      <textarea class="field" data-in="note" data-k="other" rows="1" placeholder="เช่น plan D/C, สื่อสารกับญาติ" ${ro(a)}>${esc(n.other)}</textarea>
      <button class="addrow edit" data-act="addProb">＋ problem ใหม่</button></div>
    <div class="sec"><div class="sech"><span>Event</span></div>${a.events.map(e =>
      `<div class="ev"><b>D${D(a, e.date)}</b><time>${esc(e.time)}</time><span>${esc(e.text)}</span></div>`).join('')}
      <button class="addrow edit" data-act="addEvent">＋ เพิ่ม event</button></div>
    ${prev ? `<div class="sec"><div class="sech"><span>Note วันก่อนหน้า</span></div>${prev}</div>` : ''}`;
}

function tabVS(a) {
  const v = M.vitalsTable(a);
  return `<div class="sec">${table(v.dates, v.rows, 'key')}<button class="addrow edit" data-act="vs">＋ บันทึก V/S วันนี้</button></div>`;
}
function tabLab(a) {
  const l = M.labTable(a);
  return `<div class="sec">${panelButtons()}${table(l.dates, l.rows, 'name')}${labNames()}</div>`;
}
function tabMeds(a) {
  return `<div class="sec"><div class="sech"><span>ยาที่ใช้อยู่ / หยุดแล้ว</span></div><div class="list-g">${a.meds.map(m =>
    `<div class="med"><span class="${m.stopDate ? 'off' : ''}">${esc(m.name)}<small>${range(a, m.startDate, m.stopDate)}${m.stopDate ? ' · หยุดแล้ว' : ''}</small></span>
      ${m.stopDate ? '' : `<button class="mini edit" data-act="stopMed" data-mid="${m.id}">หยุด</button>`}</div>`).join('')
    || '<div class="med muted">ยังไม่มีรายการยา</div>'}</div><button class="addrow edit" data-act="addMed">＋ เพิ่มยา</button></div>`;
}
function tabTodo(a) {
  return `<div class="sec"><div class="list-g">${a.todos.map(t =>
    `<button class="todo ${t.done ? 'ok' : ''}" data-act="todo" data-tid="${t.id}"><span class="box">${t.done ? '✓' : ''}</span><span>${esc(t.text)}</span></button>`).join('')
    || '<div class="todo muted">ไม่มี to-do</div>'}</div><button class="addrow edit" data-act="addTodo">＋ เพิ่ม to-do</button></div>`;
}

const TABS = [['prob', 'Problems', tabProblems], ['note', 'Note', tabNote], ['vs', 'V/S', tabVS], ['lab', 'Lab', tabLab], ['med', 'ยา', tabMeds], ['todo', 'To-do', tabTodo]];

export function renderDetail() {
  const el = $('#detail'), a = app.a;
  if (!a || app.view.name === 'list') {
    if (app.isWide() || !a) el.innerHTML = '<div class="empty">เลือกคนไข้จากรายชื่อ</div>';
    return;
  }
  el.classList.toggle('ro', locked(a));
  if (app.view.name === 'admission') { el.innerHTML = renderAdmission(a); return; }
  const pd = M.pendingTodos(a).length, tab = TABS.find(t => t[0] === app.view.tab) ?? TABS[0];
  el.innerHTML = header(a) +
    `<div class="segc six"><span class="thumb"></span>${TABS.map(([k, l]) =>
      `<button data-act="ptab" data-k="${k}" class="${k === tab[0] ? 'on' : ''}">${l}${k === 'todo' && pd ? `<span class="badge">${pd}</span>` : ''}</button>`).join('')}</div>
    ${tab[2](a)}
    ${a.status === 'out'
      ? `<button class="danger edit" data-act="readmit" data-id="${a.id}">re-admit</button>`
      : '<button class="danger" data-act="dc">Discharge / Transfer</button>'}`;
}

// ---------- actions ----------
const A = () => app.a;
actions.ptab = el => { app.view.tab = el.dataset.k; render(); };
actions.adm = () => { app.view.name = 'admission'; render(); $('#detail').scrollTop = 0; };

inputs.dx = el => { A().dx = el.value; M.mark(A()); edited(); };
inputs.note = el => { M.setNote(A(), app.today, el.dataset.k, el.value); edited(); };
inputs.ap = el => { M.setAP(A(), el.dataset.pid, app.today, el.value); edited(); };

actions.copyY = el => {
  const a = A(), k = el.dataset.k, v = M.yesterdayValue(a, app.today, k);
  if (k === 's' || k === 'o') M.setNote(a, app.today, k, v); else M.setAP(a, k, app.today, v);
  changed();
};
actions.resolve = el => {
  const a = A(), p = a.problems.find(x => x.id === el.dataset.pid);
  if (p.resolvedDate === app.today) M.reopenProblem(a, p.id);
  else { M.resolveProblem(a, p.id, app.today); toast(`${p.name} → resolved D${D(a, app.today)}`); }
  changed();
};
actions.reopen = el => { M.reopenProblem(A(), el.dataset.pid); changed(); };
actions.addProb = () => formSheet('Problem ใหม่', [{ key: 'name', label: 'Problem', placeholder: 'เช่น Hypokalemia' }], v => {
  if (!v.name) return 'ใส่ชื่อ problem';
  M.addProblem(A(), v.name, app.view.name === 'admission' ? A().admitDate : app.today); changed();
});
actions.addEvent = () => formSheet('Event', [
  { key: 'time', label: 'เวลา', type: 'time', value: nowHM() },
  { key: 'text', label: 'เกิดอะไร', placeholder: 'เช่น desat 88% → O2 cannula' }], v => {
  if (!v.text) return 'ใส่รายละเอียด event';
  M.addEvent(A(), app.today, v.time, v.text); changed();
});

const VS = [['t', 'T'], ['sbp', 'SBP'], ['dbp', 'DBP'], ['hr', 'HR'], ['rr', 'RR'], ['spo2', 'SpO2'], ['pain', 'Pain']];
export function saveVitals(a, date, v) {
  if (Object.values(v).every(x => !x)) { delete a.vitals[date]; M.mark(a); } else M.setVitals(a, date, v);
}
actions.vs = () => {
  const a = A(), cur = a.vitals[app.today] ?? {};
  formSheet(`V/S ${fmtDM(app.today)}`, VS.map(([key, label]) => ({ key, label, value: cur[key], inputmode: 'decimal' })),
    v => { saveVitals(a, app.today, v); changed(); });
};

export function openLabSheet(a, items, fixedDate) {
  formSheet(fixedDate ? `Lab แรกรับ ${fmtDM(fixedDate)}` : 'Lab', [
    ...(fixedDate ? [] : [{ key: '__date', label: 'วันที่', type: 'date', value: app.today }]),
    ...(items ? items.map(n => ({ key: n, label: n })) : [{ key: '__name', label: 'ชื่อ lab', list: 'labnames' }, { key: '__value', label: 'ค่า' }]),
  ], v => {
    const date = fixedDate ?? v.__date;
    if (!date) return 'ใส่วันที่';
    if (date < a.admitDate || date > app.today) return 'วันที่ต้องอยู่ระหว่างวัน admit กับวันนี้';
    const values = items ? Object.fromEntries(items.map(n => [n, v[n]])) : (v.__name ? { [v.__name]: v.__value } : {});
    M.setLabs(a, date, values); changed();
  });
}
actions.labPanel = el => {
  const p = app.state.settings.labPanels[+el.dataset.i];
  openLabSheet(A(), p.items, app.view.name === 'admission' ? A().admitDate : null);
};
actions.labOne = () => openLabSheet(A(), null, app.view.name === 'admission' ? A().admitDate : null);

actions.addMed = () => formSheet('เพิ่มยา', [
  { key: 'name', label: 'ยา', placeholder: 'ชื่อ ขนาด route ความถี่' },
  { key: 'date', label: 'เริ่ม', type: 'date', value: app.today }], v => {
  if (!v.name) return 'ใส่ชื่อยา';
  M.addMed(A(), v.name, v.date || app.today); changed();
});
actions.stopMed = el => {
  const a = A(), m = a.meds.find(x => x.id === el.dataset.mid);
  if (!confirm(`หยุด ${m.name} วันนี้?`)) return;
  M.stopMed(a, m.id, app.today); changed();
};
actions.todo = el => { if (locked(A())) return; M.toggleTodo(A(), el.dataset.tid); changed(); };
actions.addTodo = () => formSheet('To-do', [{ key: 'text', label: 'งาน', placeholder: 'เช่น f/u CXR' }], v => {
  if (!v.text) return 'ใส่งาน';
  M.addTodo(A(), v.text); changed();
});
