import { deriveKey, encryptJSON, decryptJSON, randomSalt, b64, unb64 } from './crypto.js';

const FORMAT = 'wardround-backup';

export async function makeBackup(state, password, now = Date.now(), iterations = 310000) {
  const salt = randomSalt();
  const key = await deriveKey(password, salt, iterations);
  // exportedAt stays plain so Import can show the file's age before asking for the password.
  return JSON.stringify({ format: FORMAT, v: 1, exportedAt: now, iterations, salt: b64(salt), ...(await encryptJSON(key, state)) });
}
function parse(text) {
  let o;
  try { o = JSON.parse(text); } catch { throw new Error('NOT_BACKUP'); }
  if (o?.format !== FORMAT || !o.salt || !o.ct || !o.iv) throw new Error('NOT_BACKUP');
  return o;
}
export function peekBackup(text) { return { exportedAt: parse(text).exportedAt }; }
export async function openBackup(text, password) {
  const o = parse(text);
  const key = await deriveKey(password, unb64(o.salt), o.iterations ?? 310000);
  try { return await decryptJSON(key, o); } catch { throw new Error('BAD_PASSWORD'); }
}

const pad = n => String(n).padStart(2, '0');
export function backupFileName(now) {
  const d = new Date(now);
  return `wardround-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.wrbak`;
}
export function exportDue(state, now) {
  const { role, lastExportAt } = state.settings;
  return role === 'main' && (lastExportAt == null || now - lastExportAt > 3 * 86400000);
}
