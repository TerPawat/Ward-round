// Shared UI state and helpers. Views import from here (not from app.js) so there are no import cycles.
import { todayISO } from './dates.js';
import { esc } from './util.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const actions = {};   // data-act="name"  → actions.name(el, event)
export const inputs = {};    // data-in="name"   → inputs.name(el)   (typing: save, no re-render)

export const app = {
  state: null, vault: null, today: todayISO(),
  view: { name: 'list', id: null, tab: 'prob' },   // name: list | patient | admission
  ui: { listTab: 'active', q: '' },
  renderers: {},          // set by app.js: list(), detail()
  get a() { return app.state?.admissions.find(x => x.id === app.view.id) ?? null; },
  get readOnly() { return app.state?.settings.role === 'viewer'; },
  isWide: () => matchMedia('(min-width: 900px)').matches,
};

// ---------- saving ----------
let timer = null, saving = Promise.resolve();
function setSaved(text) { for (const el of $$('.saved')) el.textContent = text; }
async function doSave() {
  timer = null;
  if (!app.state) return;
  const snapshot = app.state;
  saving = saving.then(() => app.vault.save(snapshot)).then(
    () => setSaved('✓ บันทึกแล้ว'),
    e => { setSaved('บันทึกไม่สำเร็จ'); toast('บันทึกไม่สำเร็จ: ' + e.message); });
  return saving;
}
function schedule() { setSaved('กำลังบันทึก…'); clearTimeout(timer); timer = setTimeout(doSave, 400); }
/** Patient data edited while typing: stamp, save later, no re-render (keeps focus). */
export function edited() { app.state.settings.lastChangeAt = Date.now(); schedule(); }
/** Patient data changed by a button: stamp, re-render, save later. */
export function changed() { edited(); render(); }
/** Settings only (collapsed wards, last export): save without marking patient data newer. */
export function saveSettings() { schedule(); }
export function flush() { if (timer) { clearTimeout(timer); return doSave(); } return saving; }

// ---------- rendering & navigation ----------
export function render() {
  app.today = todayISO();
  const root = $('#app');
  root.classList.toggle('desk', app.isWide());
  root.classList.toggle('phone', !app.isWide());
  root.classList.toggle('ro', app.readOnly);
  app.renderers.list();
  app.renderers.detail();
  segThumbs();
  autosize();
}
export function go(view) {
  Object.assign(app.view, view);
  render();
  $('#detail').scrollTop = 0;
  $('#app').classList.toggle('pushed', app.view.name !== 'list');
}
export function segThumbs() {
  for (const c of $$('.segc')) {
    const b = c.querySelector('button.on'), th = c.querySelector('.thumb');
    if (b && th) { th.style.left = b.offsetLeft + 'px'; th.style.width = b.offsetWidth + 'px'; }
  }
}
// Safari has no field-sizing:content yet: grow textareas to fit.
export function autosize(root = document) {
  for (const t of $$('textarea.field', root)) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
}

// ---------- sheet, menu, toast ----------
export function openSheet(html, onMount) {
  const s = $('#sheet');
  s.innerHTML = (app.isWide() ? '' : '<div class="grab"></div>') + html;
  $('#app').classList.add('open');
  onMount?.(s);
  segThumbs();
}
export function closeSheet() { $('#app').classList.remove('open'); }
let tt;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 1800);
}

/**
 * Small form sheet used for every "add" dialog.
 * fields: [{ key, label, value?, type?, inputmode?, placeholder?, list?, red?, options? }]
 * onSave(values) → string (error to show) | false (keep open, sheet replaced) | void (close) | Promise of those.
 */
export function formSheet(title, fields, onSave, { note = '', saveLabel = 'บันทึก', extra = '', mount } = {}) {
  const row = f => `<label data-key="${f.key}"><span class="${f.red ? 'red' : ''}">${esc(f.label)}</span>${
    f.options
      ? `<select name="${f.key}">${f.options.map(o => `<option${o === f.value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input name="${f.key}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" placeholder="${esc(f.placeholder ?? '')}"
         ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} ${f.list ? `list="${f.list}"` : ''} enterkeyhint="next" autocomplete="off">`}</label>`;
  openSheet(`<div class="nav"><button class="navbtn" data-act="closeSheet">ยกเลิก</button><b>${esc(title)}</b>
    <button class="navbtn strong" data-act="sheetSave">${esc(saveLabel)}</button></div>
    <div class="body"><form class="form" autocomplete="off">${fields.map(row).join('')}</form><p class="err"></p>${note ? `<p class="note">${note}</p>` : ''}${extra}</div>`,
  s => {
    const els = $$('input,select', s);
    els.at(-1)?.setAttribute('enterkeyhint', 'done');
    els.forEach((el, i) => el.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (i < els.length - 1) els[i + 1].focus(); else actions.sheetSave();
    }));
    mount?.(s);
    if (!app.isWide()) setTimeout(() => els[0]?.focus(), 350);
    sheetSaver = async () => {
      const values = Object.fromEntries(els.map(el => [el.name, el.value.trim()]));
      const err = await onSave(values);
      if (err === false) return;   // onSave replaced the sheet itself
      if (err) { $('.err', s).textContent = err; return; }
      closeSheet();
    };
  });
}
let sheetSaver = null;
actions.sheetSave = () => sheetSaver?.();
actions.closeSheet = closeSheet;
