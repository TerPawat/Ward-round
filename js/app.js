// Entry point: boot, lock, global event delegation (no inline handlers: CSP).
import { app, $, actions, inputs, render, flush, segThumbs, autosize } from './core.js';
import { createVault } from './vault.js';
import { idbBackend } from './idb.js';
import { bind } from './model.js';
import { shouldLock } from './dates.js';
import { showInstall, showSetup, showUnlock, hideLock } from './ui/lock.js';
import { renderList } from './ui/list.js';
import { renderDetail } from './ui/patient.js';
import './ui/sheets.js';

app.vault = createVault(idbBackend());
app.renderers.list = renderList;
app.renderers.detail = renderDetail;

function unlocked(state) {
  app.state = state;
  bind(state);
  hideLock();
  $('#app').hidden = false;
  app.view = { name: 'list', id: null, tab: 'prob' };
  $('#app').classList.remove('pushed', 'open');
  render();
}

async function lockNow() {
  if (!app.state) return;
  await flush();   // save what was typed in the last 0.4 s before the key is dropped
  app.vault.lock();
  app.state = null;
  bind(null);
  $('#app').hidden = true;
  for (const id of ['list', 'detail', 'sheet']) $('#' + id).innerHTML = '';   // nothing left in the DOM or app switcher
  showUnlock(unlocked);
}

// Two windows editing at once would overwrite each other's saves. Before a window reads the data,
// it asks the others to save and lock (waits up to 300 ms for an answer).
const chan = 'BroadcastChannel' in self ? new BroadcastChannel('wardround') : null;
chan?.addEventListener('message', async e => {
  if (e.data === 'lock' && app.state) { await lockNow(); chan.postMessage('locked'); }
});
app.lockOthers = () => new Promise(resolve => {
  if (!chan) return resolve();
  const done = () => { clearTimeout(t); chan.removeEventListener('message', on); resolve(); };
  const on = e => e.data === 'locked' && done();
  const t = setTimeout(done, 300);
  chan.addEventListener('message', on);
  chan.postMessage('lock');
});

async function boot() {
  const iphone = /iPhone|iPod/.test(navigator.userAgent);
  if (iphone && !navigator.standalone) return showInstall();
  navigator.storage?.persist?.();
  if (await app.vault.exists()) showUnlock(unlocked); else showSetup(unlocked);
}

// ---------- auto-lock ----------
let hiddenAt = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); flush(); return; }
  if (app.state && shouldLock(hiddenAt, Date.now())) lockNow();
  hiddenAt = null;
});
addEventListener('pagehide', () => flush());

// ---------- delegation ----------
const root = $('#app');
root.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || !root.contains(el)) {
    if (!e.target.closest('#menu')) $('#menu').classList.remove('show');
    return;
  }
  if (el.dataset.act !== 'menu') $('#menu').classList.remove('show');
  if (app.readOnly && el.classList.contains('edit')) return;
  e.stopPropagation();
  actions[el.dataset.act]?.(el, e);
});
root.addEventListener('input', e => {
  const el = e.target.closest('[data-in]');
  if (!el || !app.state) return;
  if (el.tagName === 'TEXTAREA') autosize(el.parentElement);
  if (app.readOnly && !('ro' in el.dataset)) return;   // viewer: only inputs marked data-ro (search, summary)
  inputs[el.dataset.in]?.(el);
});
$('#scrim').addEventListener('click', () => root.classList.remove('open'));
matchMedia('(min-width: 900px)').addEventListener('change', () => app.state && render());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', setTheme);
function setTheme() {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  for (const el of [root, $('#lock')]) el.classList.toggle('dark', dark);
}
setTheme();
addEventListener('resize', segThumbs);

// ---------- nav bar edge on scroll ----------
for (const id of ['list', 'detail']) $('#' + id).addEventListener('scroll', e => {
  e.currentTarget.querySelector('.nav')?.classList.toggle('edge', e.currentTarget.scrollTop > 40);
});

actions.back = () => { root.classList.remove('pushed'); app.view.name = 'list'; };
actions.lock = lockNow;

// ---------- offline + updates ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const offer = w => { const b = $('#update'); b.hidden = false; b.onclick = () => w.postMessage('SKIP_WAITING'); };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', async () => {
    if (reloading) return;
    reloading = true;
    await flush();
    location.reload();
  });
}

boot();
