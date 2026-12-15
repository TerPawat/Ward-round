// Import = merge per patient: keep the copy edited most recently, never bring back a deleted patient.
// Neither input is changed; the result is a new state.

const at = a => a.updatedAt ?? 0;
const sync = s => s.settings?.lastSyncAt ?? 0;

/**
 * @returns {{ state, added, updated, removed, lost: [{ a, from: 'local'|'file' }] }}
 *   lost = a copy with edits not yet synced that was dropped because the other copy is newer.
 */
export function mergeStates(local, file, now = Date.now()) {
  const deleted = new Map();
  for (const d of [...(local.deleted ?? []), ...(file.deleted ?? [])]) deleted.set(d.id, Math.max(d.at, deleted.get(d.id) ?? 0));
  const gone = a => deleted.has(a.id) && deleted.get(a.id) >= at(a);

  const fileById = new Map(file.admissions.map(a => [a.id, a]));
  const out = { added: [], updated: [], removed: [], lost: [] };
  const admissions = [];

  for (const l of local.admissions) {
    const f = fileById.get(l.id);
    fileById.delete(l.id);
    const keep = f && at(f) > at(l) ? f : l, drop = keep === l ? f : l;
    if (gone(keep)) { out.removed.push(l); continue; }
    if (drop && JSON.stringify(drop) !== JSON.stringify(keep)) {
      if (keep === f) out.updated.push(f);
      const dropSide = drop === l ? 'local' : 'file';
      if (at(drop) > sync(dropSide === 'local' ? local : file)) out.lost.push({ a: drop, from: dropSide });
    }
    admissions.push(keep);
  }
  for (const f of fileById.values()) if (!gone(f)) { admissions.push(f); out.added.push(f); }

  const state = structuredClone({ ...local, admissions, deleted: [...deleted].map(([id, t]) => ({ id, at: t })) });
  Object.assign(state.settings, { lastSyncAt: now, lastChangeAt: now });
  return { state, ...out };
}
