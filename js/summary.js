import { sortedProblems, timeline, pendingTodos, labTable } from './model.js';
import { dayNumber, fmtThai } from './dates.js';

export function buildSummary(a, { type, dest, date }) {
  const course = sortedProblems(a).map((p, i) => {
    const tl = timeline(a, p);
    const res = p.resolvedDate ? ` (resolved D${dayNumber(a.admitDate, p.resolvedDate)})` : '';
    const body = tl.length ? tl.map(x => `D${x.day} ${x.text}`).join(' → ') : '⚠ ไม่มีบันทึก';
    return `${i + 1}. ${p.name}${res}: ${body}`;
  });
  const events = a.events.map(e => `Event D${dayNumber(a.admitDate, e.date)}${e.time ? ' ' + e.time : ''}: ${e.text}`);

  const lastVsDate = Object.keys(a.vitals).sort().at(-1);
  const v = lastVsDate && a.vitals[lastVsDate];
  const vs = v ? `T ${v.t} BP ${v.sbp}/${v.dbp} HR ${v.hr} RR ${v.rr} SpO2 ${v.spo2}% Pain ${v.pain}` : '-';

  const labs = labTable(a).rows.map(r => `  ${r.name} ${r.values.filter(Boolean).join('→')}`);
  const meds = a.meds.filter(m => !m.stopDate).map(m => m.name).join(', ') || '-';
  const pending = pendingTodos(a).map(t => t.text).join(', ') || '-';

  return [
    `${a.name} ${a.age}${a.sex} HN ${a.hn}`,
    `Admit ${fmtThai(a.admitDate)} – ${type} ${fmtThai(date)} (${dayNumber(a.admitDate, date)} วัน)`,
    type === 'Transfer' ? `→ ${dest}` : `Plan: ${dest}`,
    `แพ้ยา: ${a.allergy || 'ไม่ได้บันทึก'}`,
    '',
    `Dx: ${a.dx}`,
    `CC: ${a.adm.cc || '-'}`,
    '',
    'Hospital course:',
    ...course,
    ...events,
    '',
    `V/S ล่าสุด: ${vs}`,
    'Lab:',
    ...(labs.length ? labs : ['  -']),
    '',
    `ยาที่ใช้อยู่: ${meds}`,
    `Pending: ${pending}`,
  ].join('\n');
}
