const enc = new TextEncoder(), dec = new TextDecoder();

export function b64(u8) { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); }
export function unb64(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
export const randomSalt = () => crypto.getRandomValues(new Uint8Array(16));

export async function deriveKey(secret, salt, iterations = 310000) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptJSON(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}
export async function decryptJSON(key, { iv, ct }) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct));
  return JSON.parse(dec.decode(pt));
}
