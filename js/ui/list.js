// Page 1: the round list.
import { app, $, actions, inputs, changed, saveSettings, go, render, segThumbs, toast } from '../core.js';
import { activeList, outList, roundProgress, toggleRounded, isRounded, pendingTodos, sortedProblems, readmit, removeAdmission } from '../model.js';
import { dayNumber, fmtDM } from '../dates.js';
import { exportDue } from '../backup.js';
import { esc } from '../util.js';

const who = a => `<span class="bed">เตียง ${esc(a.bed)} <span class="who">· ${esc(a.name)} ${esc(a.age)}${esc(a.sex)}</span></span>`;
const sel = a => (app.isWide() && app.view.name !== 'list' && app.view.id === a.id ? 'sel' : '');

function probLine(a) {
  const ps = sortedProblems(a), act = ps.filter(p => !p.resolvedDate), res = ps.filter(p => p.resolvedDate);
  return esc(act.map(p => p.name).join(' · ')) +
    (res.length ? `${act.length ? ' · ' : ''}<span class="res">${esc(res.map(p => p.name).join(' · '))}</span>` : '');
}

function card(a) {
  const pd = pendingTodos(a), r = isRounded(a, app.today);
  return `<div class="card ${r ? 'rounded' : ''} ${sel(a)}" role="button" tabindex="0" data-act="open" data-id="${a.id}">
    <div class="t">${who(a)}</div><span class="dn">D${dayNumber(a.admitDate, app.today)}</span>
    <button class="rnd edit ${r ? 'on' : ''}" aria-label="ราวด์แล้ว" data-act="round" data-id="${a.id}"><span>${r ? '✓' : ''}</span></button>
    <div class="dx">${probLine(a)}</div>
    ${pd.length ? `<div class="todos">${pd.map(t => `<span class="chip">${esc(t.text)}</span>`).join('')}</div>` : '<div class="done">✓ ไม่มีงานค้าง</div>'}</div>`;
}

function outCard(a) {
  return `<div class="card ${sel(a)}" role="button" tabindex="0" data-act="open" data-id="${a.id}">
    <div class="t">${who(a)}</div><div class="dx">${esc(a.dx)}</div>
    <div class="outline"><span>${esc(a.out.type)} ${fmtDM(a.out.date)}${a.out.dest ? ' · ' + esc(a.out.dest) : ''}</span>
      <button class="lnk edit" data-act="readmit" data-id="${a.id}">re-admit</button>
      <button class="lnk red edit" data-act="del" data-id="${a.id}">ลบ</button></div></div>`;
}

function body() {
  const q = app.ui.q.trim();
  if (app.ui.listTab === 'old') {
    const out = outList(app.state, q);
    return `<div class="ward"><div class="wardh"><span>ย้ายออกแล้ว</span><span>${out.length} คน</span></div>${out.map(outCard).join('') || '<p class="note">ยังไม่มี</p>'}</div>`;
  }
  const groups = activeList(app.state, q);
  if (!groups.length) return `<p class="note">${q ? 'ไม่พบ' : 'ยังไม่มีคนไข้ · กด ＋ Admit'}</p>`;
  const closed = new Set(app.state.settings.collapsedWards);
  return groups.map(g => `<div class="ward ${closed.has(g.ward) && !q ? 'closed' : ''}">
    <button class="wardh" data-act="ward" data-w="${esc(g.ward)}"><span><span class="chev">▾</span>${esc(g.ward || 'ไม่ระบุ ward')}</span><span>${g.items.length} คน</span></button>
    <div class="wardbody"><div>${g.items.map(card).join('')}</div></div></div>`).join('');
}

export function renderList() {
  const s = app.state, act = s.admissions.filter(a => a.status === 'active');
  const todo = act.reduce((n, a) => n + pendingTodos(a).length, 0);
  const { done, total } = roundProgress(s, app.today);
  const date = new Date().toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
  let banner = '';
  if (exportDue(s, Date.now())) {
    const last = s.settings.lastExportAt;
    banner = `<button class="banner" data-act="export">${last ? `ไม่ได้ Export มา ${Math.floor((Date.now() - last) / 864e5)} วัน` : 'ยังไม่เคย Export ข้อมูล'}<span>Export ›</span></button>`;
  }
  $('#list').innerHTML = `<div class="nav"><span class="small">Ward round</span><span class="navr">
      <button class="pill edit" data-act="admit">＋ Admit</button><button class="navbtn" data-act="menu" aria-label="เมนู">•••</button></span></div>
    <div class="largetitle">Ward round</div>
    <div class="sub">${date} · ${act.length} คน · to-do ค้าง ${todo} งาน</div>
    ${banner}
    <div class="prog edit"><span>ราวด์แล้ว ${done}/${total}</span><span class="bar2"><i></i></span></div>
    <label class="search">⌕<input data-in="search" data-ro type="search" placeholder="ค้นหาชื่อ / HN / เตียง" value="${esc(app.ui.q)}" autocomplete="off"></label>
    <div class="segc"><span class="thumb"></span>
      <button data-act="listTab" data-t="active" class="${app.ui.listTab === 'active' ? 'on' : ''}">กำลังนอน (${act.length})</button>
      <button data-act="listTab" data-t="old" class="${app.ui.listTab === 'old' ? 'on' : ''}">รายชื่อเก่า</button></div>
    <div id="lbody">${body()}</div>`;
  $('#list .bar2 i').style.width = (total ? done / total * 100 : 0) + '%';
}

inputs.search = el => { app.ui.q = el.value; $('#lbody').innerHTML = body(); };
actions.listTab = el => { app.ui.listTab = el.dataset.t; renderList(); segThumbs(); };
actions.ward = el => {
  const w = el.dataset.w, list = app.state.settings.collapsedWards, i = list.indexOf(w);
  if (i >= 0) list.splice(i, 1); else list.push(w);
  if (!app.ui.q.trim()) el.parentElement.classList.toggle('closed', i < 0);
  saveSettings();
};
const byId = el => app.state.admissions.find(a => a.id === el.dataset.id);
actions.open = el => go({ name: 'patient', id: el.dataset.id, tab: 'prob' });
actions.round = el => { toggleRounded(byId(el), app.today); changed(); };
actions.readmit = el => {
  const a = byId(el);
  readmit(app.state, a, app.today);
  app.ui.listTab = 'active';
  changed();
  toast(`re-admit เตียง ${a.bed} แล้ว`);
};
actions.del = el => {
  const a = byId(el);
  if (!confirm(`ลบ ${a.name} (HN ${a.hn}) ถาวร?\nกู้คืนไม่ได้`)) return;
  removeAdmission(app.state, a.id);
  if (app.view.id === a.id) { app.view = { name: 'list', id: null, tab: 'prob' }; $('#app').classList.remove('pushed'); }
  changed();
  render();
};
