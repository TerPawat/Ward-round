// Case report content. Pure data; pdf.js draws it.
// Blocks: { patient, lines } page title · { title, value, tone } allergy box · { h } section ·
// { name, status?, done? } sub-heading · { label, text, done? } row · { table: { head, rows } }.
import { sortedProblems, timeline, pendingTodos, labTable, vitalsTable } from './model.js';
import { dayNumber, fmtDM, fmtThai } from './dates.js';

const ADM = [['cc', 'CC'], ['pi', 'PI'], ['pmh', 'PMH'], ['homeMeds', 'ยาเดิม'], ['social', 'ประวัติส่วนตัว / ครอบครัว'], ['pe', 'PE'], ['ix', 'Imaging / EKG / อื่นๆ']];
const DAYS = 7;   // date columns that fit an A4 page

function tables({ dates, rows }, label) {
  const out = [];
  for (let i = 0; i < dates.length; i += DAYS) out.push({ table: {
    head: ['', ...dates.slice(i, i + DAYS).map(fmtDM)],
    rows: rows.map(r => [r[label], ...r.values.slice(i, i + DAYS)]).filter(r => r.slice(1).some(Boolean)),
  } });
  return out;
}

export function buildReport(a, today) {
  const D = d => 'D' + dayNumber(a.admitDate, d);
  const section = (h, blocks) => (blocks.length ? [{ h }, ...blocks] : []);
  const stay = a.out
    ? `${a.out.type} ${fmtThai(a.out.date)} (${dayNumber(a.admitDate, a.out.date)} วัน)${a.out.dest ? ' · ' + a.out.dest : ''}`
    : `ข้อมูล ณ ${fmtThai(today)} (${D(today)})`;
  const none = a.allergy === 'ปฏิเสธ';
  return [
    { patient: `${a.name} ${a.age}${a.sex}`, lines: [
      `HN ${a.hn || '-'} · ${a.ward} เตียง ${a.bed}`, `Admit ${fmtThai(a.admitDate)} – ${stay}`, `Dx: ${a.dx || '-'}`] },
    { title: 'แพ้ยา', value: a.allergy || 'ไม่ได้บันทึก', tone: none ? 'none' : a.allergy ? 'alert' : 'unknown' },
    ...section('Admission note', ADM.filter(([k]) => a.adm[k]).map(([k, label]) => ({ label, text: a.adm[k] }))),
    ...section('Problem list', sortedProblems(a).flatMap((p, i) => [
      { name: `${i + 1}. ${p.name}`, status: p.resolvedDate ? `resolved ${D(p.resolvedDate)}` : 'active', done: !!p.resolvedDate },
      ...timeline(a, p).map(x => ({ label: `D${x.day}`, text: x.text })),
    ])),
    ...section('Progress note (S/O)', Object.keys(a.notes).sort().filter(d => a.notes[d].s || a.notes[d].o).flatMap(d => [
      { name: `${D(d)} · ${fmtDM(d)}` },
      ...['s', 'o'].filter(k => a.notes[d][k]).map(k => ({ label: k.toUpperCase(), text: a.notes[d][k] })),
    ])),
    ...section('Event', a.events.map(e => ({ label: `${D(e.date)}${e.time ? ' ' + e.time : ''}`, text: e.text }))),
    ...section('V/S', tables(vitalsTable(a), 'key')),
    ...section('Lab', tables(labTable(a), 'name')),
    ...section('ยา', a.meds.map(m => ({ label: `${D(m.startDate)}–${m.stopDate ? D(m.stopDate) : ''}`, text: m.name + (m.stopDate ? ' · หยุดแล้ว' : ''), done: !!m.stopDate }))),
    ...section('Pending', pendingTodos(a).map(t => ({ label: '☐', text: t.text }))),
  ];
}

// No name or HN: file names show up in share sheets and cloud folders.
export const reportFileName = (a, today) =>
  `ward-bed${a.bed.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')}-${today.replaceAll('-', '')}.pdf`;
