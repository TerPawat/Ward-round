const pad = n => String(n).padStart(2, '0');
const parts = iso => iso.split('-').map(Number);

// Local calendar date — never toISOString(), which is UTC and shifts the day in Thailand.
export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
export function addDays(iso, n) {
  const [y, m, d] = parts(iso);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export function dayNumber(admitDate, date) {
  const [y1, m1, d1] = parts(admitDate), [y2, m2, d2] = parts(date);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
}
export function fmtDM(iso) { const [, m, d] = parts(iso); return `${pad(d)}/${pad(m)}`; }
export function fmtThai(iso) { const [y, m, d] = parts(iso); return `${pad(d)}/${pad(m)}/${y + 543}`; }
export const shouldLock = (hiddenAt, now) => hiddenAt != null && now - hiddenAt > 15 * 60 * 1000;
