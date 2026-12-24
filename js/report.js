// Case report content. Pure data; pdf.js draws it.
// Blocks: { h } heading · { p, b?, indent? } paragraph · { table: { head, rows } }.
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
  return [
    { p: `${a.name} ${a.age}${a.sex} · HN ${a.hn || '-'}`, b: true },
    { p: `${a.ward} เตียง ${a.bed} · Admit ${fmtThai(a.admitDate)} – ${stay}` },
    { p: `แพ้ยา: ${a.allergy || 'ไม่ได้บันทึก'}`, b: true },
    { p: `Dx: ${a.dx || '-'}`, b: true },
    ...section('Admission note', ADM.filter(([k]) => a.adm[k]).map(([k, l]) => ({ p: `${l}: ${a.adm[k]}` }))),
    ...section('Problem list', sortedProblems(a).flatMap((p, i) => [
      { p: `${i + 1}. ${p.name}${p.resolvedDate ? ` (resolved ${D(p.resolvedDate)})` : ''}`, b: true },
      ...timeline(a, p).map(x => ({ p: `D${x.day} ${x.text}`, indent: true })),
    ])),
    ...section('Progress note (S/O)', Object.keys(a.notes).sort().filter(d => a.notes[d].s || a.notes[d].o).flatMap(d => [
      { p: `${D(d)} · ${fmtDM(d)}`, b: true },
      ...['s', 'o'].filter(k => a.notes[d][k]).map(k => ({ p: `${k.toUpperCase()}: ${a.notes[d][k]}`, indent: true })),
    ])),
    ...section('Event', a.events.map(e => ({ p: `${D(e.date)}${e.time ? ' ' + e.time : ''}  ${e.text}` }))),
    ...section('V/S', tables(vitalsTable(a), 'key')),
    ...section('Lab', tables(labTable(a), 'name')),
    ...section('ยา', a.meds.map(m => ({ p: `${m.name} (${D(m.startDate)}–${m.stopDate ? D(m.stopDate) + ' หยุดแล้ว' : ''})` }))),
    ...section('Pending', pendingTodos(a).map(t => ({ p: `• ${t.text}` }))),
  ];
}

// No name or HN: file names show up in share sheets and cloud folders.
export const reportFileName = (a, today) =>
  `ward-bed${a.bed.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')}-${today.replaceAll('-', '')}.pdf`;
