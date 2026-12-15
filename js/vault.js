import { deriveKey, encryptJSON, decryptJSON, randomSalt, b64, unb64 } from './crypto.js';

export function emptyState() {
  return {
    v: 1,
    settings: {
      role: 'main',
      labPanels: [
        { name: 'CBC', items: ['Hb', 'Hct', 'WBC', 'Plt'] },
        { name: 'BUN/Cr', items: ['BUN', 'Cr'] },
        { name: 'Electrolytes', items: ['Na', 'K', 'Cl', 'HCO3'] },
        { name: 'LFT', items: ['AST', 'ALT', 'ALP', 'TB', 'DB', 'Alb'] },
      ],
      collapsedWards: [], lastExportAt: null, lastChangeAt: null, lastSyncAt: null,
    },
    admissions: [],
    deleted: [],
  };
}

export function createVault(backend, { iterations = 310000 } = {}) {
  let key = null, salt = null;

  async function open(pin) {
    const rec = await backend.get('vault');
    const s = unb64(rec.salt);
    const k = await deriveKey(pin, s, iterations);
    try { return { k, s, state: await decryptJSON(k, rec) }; }
    catch { throw new Error('BAD_PIN'); }
  }
  async function write(k, s, state) {
    await backend.put('vault', { salt: b64(s), ...(await encryptJSON(k, state)) });
  }

  return {
    async exists() { return (await backend.get('vault')) !== undefined; },
    async setup(pin, state) {
      salt = randomSalt(); key = await deriveKey(pin, salt, iterations);
      await write(key, salt, state);
      return state;
    },
    async unlock(pin) { const r = await open(pin); key = r.k; salt = r.s; return r.state; },
    async save(state) {
      if (!key) throw new Error('LOCKED');
      await write(key, salt, state);
    },
    lock() { key = null; salt = null; },
    async changePin(oldPin, newPin) {
      const { state } = await open(oldPin);
      const s = randomSalt(), k = await deriveKey(newPin, s, iterations);
      await write(k, s, state);
      key = k; salt = s;
    },
    async wipe() { await backend.del('vault'); key = null; salt = null; },
  };
}
