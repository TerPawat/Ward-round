// Sheets: Admit, Discharge/Transfer, and the ••• menu (Export, Import, lab panels, device role, PIN).
import { app, $, $$, actions, inputs, changed, render, flush, saveSettings, openSheet, closeSheet, formSheet, toast } from '../core.js';
import { admit, findPrevByHN, discharge, bind } from '../model.js';
import { mergeStates } from '../merge.js';
import { buildSummary } from '../summary.js';
import { buildReport, reportFileName } from '../report.js';
import { reportPages, pagesToPdf } from '../pdf.js';
import { makeBackup, peekBackup, openBackup, backupFileName } from '../backup.js';
import { esc } from '../util.js';

// ---------- Admit ----------
actions.admit = () => {
  const wards = [...new Set(app.state.admissions.map(a => a.ward).filter(Boolean))];
  const lastWard = app.state.admissions.at(-1)?.ward ?? '';
  formSheet('Admit คนไข้ใหม่', [
    { key: 'ward', label: 'Ward', value: lastWard, list: 'wards' },
    { key: 'bed', label: 'เตียง', placeholder: 'เช่น 9' },
    { key: 'hn', label: 'HN', inputmode: 'numeric' },
    { key: 'name', label: 'ชื่อ', placeholder: 'ชื่อ หรือชื่อย่อ' },
    { key: 'age', label: 'อายุ', inputmode: 'numeric' },
    { key: 'sex', label: 'เพศ', options: ['M', 'F'] },
    { key: 'admitDate', label: 'วันที่ admit', type: 'date', value: app.today },
    { key: 'dx', label: 'Diagnosis', placeholder: 'Dx' },
    { key: 'allergy', label: 'แพ้ยา', red: true, placeholder: 'ชื่อยา (อาการ) หรือ ปฏิเสธ' },
  ], v => {
    const missing = ['bed', 'name', 'dx'].filter(k => !v[k]);
    for (const l of $$('#sheet label')) l.classList.toggle('bad', missing.includes(l.dataset.key));
    if (missing.length) return 'กรอกเตียง ชื่อ และ Dx';
    if (!v.admitDate || v.admitDate > app.today) return 'วันที่ admit ไม่ถูกต้อง';
    admit(app.state, v);
    app.ui.listTab = 'active';
    changed();
    toast('Admit แล้ว');
  }, {
    note: 'หัวข้ออื่นของ Admission note (CC, PI, PMH, PE, lab แรกรับ, plan) เติมทีหลังได้ในหน้าคนไข้',
    extra: `<datalist id="wards">${wards.map(w => `<option value="${esc(w)}">`).join('')}</datalist>`,
    mount: s => $('input[name=hn]', s).addEventListener('change', e => {
      const prev = findPrevByHN(app.state, e.target.value.trim());
      if (!prev) return;
      $('input[name=name]', s).value = prev.name;
      $('input[name=age]', s).value = prev.age;
      $('select[name=sex]', s).value = prev.sex;
      toast('เติมชื่อจาก admission ก่อนหน้า');
    }),
  });
};

// ---------- Discharge / Transfer ----------
let dirty = false;
function openDC(type, dest = '', date = app.today) {
  const a = app.a;
  app.ui.dtype = type;
  openSheet(`<div class="nav"><button class="navbtn" data-act="closeSheet">ยกเลิก</button><b>${esc(a.name)} · เตียง ${esc(a.bed)}</b><span class="spacer"></span></div>
    <div class="body">
    <div class="segc"><span class="thumb"></span>${['Discharge', 'Transfer'].map(t =>
      `<button data-act="dtype" data-v="${t}" class="${t === type ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="form"><label><span>${type === 'Transfer' ? 'ไปที่' : 'Plan'}</span><input id="dc_dest" data-in="dcRegen" data-ro value="${esc(dest)}"
        placeholder="${type === 'Transfer' ? 'เช่น MICU' : 'เช่น F/U OPD 2 wk'}" autocomplete="off"></label>
      <label><span>วันที่</span><input id="dc_date" data-in="dcRegen" data-ro type="date" value="${date}"></label></div>
    <div class="sech inset">ร่างสรุป · แก้ได้ก่อนคัดลอก</div>
    <textarea class="summary" id="dc_sum" data-in="dcSum" data-ro></textarea>
    <p class="err"></p>
    <div class="btnrow"><button class="b2" data-act="dcCopy">คัดลอก</button><button class="bdanger edit" data-act="dcConfirm">ยืนยันย้ายออก</button></div>
    <p class="note">${app.readOnly ? 'เครื่องดูอย่างเดียว: สร้างสรุปได้ แต่ไม่บันทึก' : 'ยืนยันแล้วคนไข้จะย้ายไปรายชื่อเก่า กด re-admit ได้ถ้ากดผิด'}</p></div>`);
  dirty = false;
  regen();
}
const dcValues = () => ({ type: app.ui.dtype, dest: $('#dc_dest').value.trim(), date: $('#dc_date').value });
function regen() {
  const v = dcValues();
  if (!v.date || v.date < app.a.admitDate) { $('#sheet .err').textContent = 'วันที่ต้องไม่ก่อนวัน admit'; return; }
  $('#sheet .err').textContent = '';
  if (dirty && !confirm('สร้างสรุปใหม่ทับข้อความที่แก้ไว้?')) return;
  $('#dc_sum').value = buildSummary(app.a, v);
  dirty = false;
}
actions.dc = () => openDC(app.ui.dtype ?? 'Discharge');
actions.dtype = el => {
  if (dirty && !confirm('สร้างสรุปใหม่ทับข้อความที่แก้ไว้?')) return;
  const { dest, date } = dcValues();
  openDC(el.dataset.v, dest, date);
};
inputs.dcRegen = regen;
inputs.dcSum = () => { dirty = true; };
actions.dcCopy = async () => {
  try { await navigator.clipboard.writeText($('#dc_sum').value); toast('คัดลอกแล้ว'); }
  catch { $('#dc_sum').select(); toast('คัดลอกไม่ได้ · เลือกข้อความแล้ว กดคัดลอกเอง'); }
};
actions.dcConfirm = () => {
  const v = dcValues(), a = app.a;
  if (!v.date || v.date < a.admitDate) return;
  discharge(app.state, a, v);
  closeSheet();
  app.view = { name: 'list', id: null, tab: 'prob' };
  $('#app').classList.remove('pushed');
  changed();
  toast(`${v.type} แล้ว · ย้ายไปรายชื่อเก่า`);
};

// ---------- ••• menu ----------
const daysAgo = t => Math.floor((Date.now() - t) / 864e5);
actions.menu = el => {
  const m = $('#menu'), s = app.state.settings, r = el.getBoundingClientRect();
  const last = s.lastExportAt == null ? 'ยังไม่เคย' : daysAgo(s.lastExportAt) ? `ล่าสุด ${daysAgo(s.lastExportAt)} วันก่อน` : 'ล่าสุดวันนี้';
  m.innerHTML = `${app.readOnly ? '' : `<button data-act="export">Export ข้อมูล <small>${last}</small></button>`}
    <button data-act="import">Import ข้อมูล</button>
    <button class="edit" data-act="panels">ชุด lab</button>
    <button data-act="role">บทบาทเครื่อง <small>${app.readOnly ? 'ดูอย่างเดียว' : 'เครื่องหลัก'}</small></button>
    <button data-act="changePin">เปลี่ยน PIN</button>
    <button data-act="lock">ล็อกตอนนี้</button>`;
  m.style.top = r.bottom + 4 + 'px';
  m.style.left = Math.max(8, r.right - 250) + 'px';
  m.style.right = 'auto';
  m.classList.toggle('show');
};

// ---------- Export ----------
let pending = null;
actions.export = () => formSheet('Export ข้อมูล', [
  { key: 'pw', label: 'รหัสผ่านไฟล์', type: 'password' },
  { key: 'pw2', label: 'ใส่อีกครั้ง', type: 'password' },
], async v => {
  if (v.pw.length < 8) return 'รหัสผ่านอย่างน้อย 8 ตัว';
  if (v.pw !== v.pw2) return 'รหัสผ่านสองช่องไม่ตรงกัน';
  const now = Date.now();
  pending = { now, name: backupFileName(now), text: await makeBackup(app.state, v.pw, now) };
  // Share needs a fresh tap on iOS (the key derivation above uses up the original tap), so ask for one.
  openSheet(`<div class="nav"><button class="navbtn" data-act="closeSheet">ปิด</button><b>Export ข้อมูล</b><span class="spacer"></span></div>
    <div class="body"><p class="note">ไฟล์ ${esc(pending.name)} พร้อมแล้ว (เข้ารหัสแล้ว) · เก็บไว้ในแอป Files, iCloud Drive หรือส่งให้ตัวเอง</p>
    <div class="btnrow"><button class="b1" data-act="shareFile">แชร์ / บันทึกไฟล์</button></div></div>`);
  return false;
}, { note: 'ใช้รหัสที่ยาวกว่า PIN และจดเก็บไว้นอกมือถือ · ลืมรหัสนี้ = เปิดไฟล์ไม่ได้', saveLabel: 'สร้างไฟล์' });

/** Share sheet on the phone, download on the computer. Returns false if cancelled or failed. */
async function shareOrDownload(file) {
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const url = URL.createObjectURL(file), link = document.createElement('a');
      link.href = url; link.download = file.name; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast('แชร์ไม่สำเร็จ: ' + e.message);
    return false;
  }
  return true;
}
actions.shareFile = async () => {
  const { text, name, now } = pending;
  if (!await shareOrDownload(new File([text], name, { type: 'application/octet-stream' }))) return;
  app.state.settings.lastExportAt = app.state.settings.lastSyncAt = now;   // edits before now are in the file
  pending = null;
  saveSettings();
  closeSheet();
  render();
  toast('Export แล้ว');
};

// ---------- PDF of one case: view here, share only if wanted ----------
actions.pdf = () => {
  const a = app.a;
  const footer = `${a.name} · HN ${a.hn || '-'} · สร้างเมื่อ ${new Date().toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}`;
  let pages;
  try { pages = reportPages(buildReport(a, app.today), footer); }
  catch (e) { toast('สร้าง PDF ไม่สำเร็จ: ' + e.message); return; }
  openSheet(`<div class="nav"><button class="navbtn" data-act="closeSheet">ปิด</button><b>สรุปผู้ป่วย</b><button class="navbtn" data-act="pdfZoom">ขยาย</button></div>
    <div class="body pdfpages">${pages.map((u, i) => `<img src="${u}" alt="สรุปผู้ป่วย หน้า ${i + 1} จาก ${pages.length}">`).join('')}</div>
    <div class="pdfbar"><p class="note">ดูในแอปได้เลย ยังไม่มีไฟล์ออกจากเครื่อง<br><b class="red">⚠ ถ้าแชร์ ไฟล์จะไม่ได้เข้ารหัส และมีชื่อกับ HN</b></p>
    <div class="btnrow"><button class="b2" id="pdf_go">แชร์ / บันทึก PDF</button></div></div>`, s => {
    $('#pdf_go', s).addEventListener('click', () =>
      shareOrDownload(new File([pagesToPdf(pages)], reportFileName(a, app.today), { type: 'application/pdf' })));
  });
};
actions.pdfZoom = el => { el.textContent = $('.pdfpages').classList.toggle('zoom') ? 'ย่อ' : 'ขยาย'; };

// ---------- Import (merge per patient) ----------
let importText = null, merged = null;
const who = a => `เตียง ${esc(a.bed)} ${esc(a.name)}`;
actions.import = () => {
  importText = merged = null;
  openSheet(`<div class="nav"><button class="navbtn" data-act="closeSheet">ยกเลิก</button><b>Import ข้อมูล</b><span class="spacer"></span></div>
    <div class="body"><div class="btnrow"><button class="b2" data-act="pickFile">เลือกไฟล์สำรอง</button></div>
    <input type="file" id="imp_file" hidden>
    <p class="note" id="imp_info">รวมข้อมูลในไฟล์เข้ากับข้อมูลในเครื่องนี้ ทีละคนไข้ เก็บฉบับที่แก้ล่าสุด</p>
    <form class="form" id="imp_form" hidden autocomplete="off"><label><span>รหัสผ่านไฟล์</span><input type="password" id="imp_pw" enterkeyhint="go"></label></form>
    <p class="err"></p>
    <div class="btnrow" id="imp_open" hidden><button class="b1" data-act="openImport">เปิดไฟล์</button></div>
    <div id="imp_sum"></div>
    <div class="btnrow" id="imp_go" hidden><button class="b1" data-act="doImport">รวมข้อมูล</button></div></div>`, s => {
    $('#imp_file', s).addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      const err = $('.err', s);
      err.textContent = ''; merged = null;
      $('#imp_form').hidden = $('#imp_open').hidden = $('#imp_go').hidden = true; $('#imp_sum').innerHTML = '';
      try {
        const text = await f.text(), { exportedAt } = peekBackup(text);
        importText = text;
        $('#imp_info').textContent = `ไฟล์ ${f.name} · Export เมื่อ ${new Date(exportedAt).toLocaleString('th-TH')}`;
        $('#imp_form').hidden = $('#imp_open').hidden = false;
        $('#imp_pw').focus();
      } catch { err.textContent = 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้'; }
    });
    $('#imp_pw', s).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); actions.openImport(); } });
  });
};
actions.pickFile = () => $('#imp_file').click();
actions.openImport = async () => {
  const err = $('#sheet .err');
  let st;
  try { st = await openBackup(importText, $('#imp_pw').value); }
  catch (e) { err.textContent = e.message === 'BAD_PASSWORD' ? 'รหัสผ่านไม่ถูกต้อง' : 'เปิดไฟล์ไม่ได้'; return; }
  if (!Array.isArray(st?.admissions) || !st.settings) { err.textContent = 'ข้อมูลในไฟล์ไม่ถูกต้อง'; return; }
  err.textContent = '';
  await flush();
  merged = mergeStates(app.state, st);
  const { added, updated, removed, lost } = merged;
  const line = (label, list) => list.length ? `<p class="note"><b>${label} ${list.length} คน:</b> ${list.map(who).join(', ')}</p>` : '';
  $('#imp_sum').innerHTML = (added.length + updated.length + removed.length + lost.length === 0
      ? '<p class="note">ข้อมูลในไฟล์ตรงกับในเครื่องแล้ว ไม่มีอะไรเปลี่ยน</p>'
      : line('เพิ่มจากไฟล์', added) + line('ใช้ฉบับในไฟล์ (ใหม่กว่า)', updated) + line('ลบตามไฟล์', removed)) +
    (lost.length ? `<p class="err">⚠ แก้ทั้งสองเครื่อง เก็บฉบับที่แก้ล่าสุด สิ่งที่แก้ในอีกฉบับจะหาย:<br>${
      lost.map(x => `${who(x.a)} (ฉบับ${x.from === 'local' ? 'ในเครื่องนี้' : 'ในไฟล์'})`).join('<br>')}</p>` : '');
  $('#imp_form').hidden = $('#imp_open').hidden = true;
  $('#imp_go').hidden = false;
};
actions.doImport = async () => {
  if (!merged) return;
  await flush();
  const { state } = mergeStates(app.state, await openBackup(importText, $('#imp_pw').value));   // re-merge: local may have changed meanwhile
  await app.vault.save(state);
  app.state = state;
  bind(state);
  importText = merged = null;
  closeSheet();
  app.view = { name: 'list', id: null, tab: 'prob' };
  $('#app').classList.remove('pushed');
  render();
  toast('รวมข้อมูลแล้ว');
};

// ---------- lab panels ----------
actions.panels = () => {
  const text = app.state.settings.labPanels.map(p => `${p.name}: ${p.items.join(', ')}`).join('\n');
  openSheet(`<div class="nav"><button class="navbtn" data-act="closeSheet">ยกเลิก</button><b>ชุด lab</b><button class="navbtn strong" data-act="savePanels">บันทึก</button></div>
    <div class="body"><div class="sec"><textarea class="field" id="panels_txt" rows="8">${esc(text)}</textarea></div>
    <p class="note">บรรทัดละ 1 ชุด · รูปแบบ <b>ชื่อชุด: ค่า, ค่า, ค่า</b> · ลบบรรทัด = ลบชุด</p><p class="err"></p></div>`);
};
actions.savePanels = () => {
  const panels = [];
  for (const line of $('#panels_txt').value.split('\n').map(l => l.trim()).filter(Boolean)) {
    const i = line.indexOf(':'), name = line.slice(0, i).trim(), items = line.slice(i + 1).split(',').map(x => x.trim()).filter(Boolean);
    if (i < 1 || !name || !items.length) { $('#sheet .err').textContent = `บรรทัดนี้ไม่ถูกรูปแบบ: ${line}`; return; }
    panels.push({ name, items });
  }
  app.state.settings.labPanels = panels;
  saveSettings(); closeSheet(); render(); toast('บันทึกชุด lab แล้ว');
};

// ---------- device role & PIN ----------
actions.role = () => {
  const next = app.readOnly ? 'main' : 'viewer';
  if (!confirm(next === 'viewer' ? 'เปลี่ยนเครื่องนี้เป็นเครื่องดูอย่างเดียว? (แก้ข้อมูลไม่ได้)' : 'เปลี่ยนเครื่องนี้เป็นเครื่องหลัก? (แก้ข้อมูลได้)')) return;
  app.state.settings.role = next;
  saveSettings(); render(); toast(next === 'viewer' ? 'เครื่องดูอย่างเดียว' : 'เครื่องหลัก');
};
actions.changePin = () => formSheet('เปลี่ยน PIN', [
  { key: 'old', label: 'PIN เดิม', type: 'password', inputmode: 'numeric' },
  { key: 'pin', label: 'PIN ใหม่', type: 'password', inputmode: 'numeric' },
  { key: 'pin2', label: 'ใส่อีกครั้ง', type: 'password', inputmode: 'numeric' },
], async v => {
  if (!/^\d{6}$/.test(v.pin)) return 'PIN ใหม่ต้องเป็นตัวเลข 6 หลัก';
  if (v.pin !== v.pin2) return 'PIN ใหม่สองช่องไม่ตรงกัน';
  await flush();
  try { await app.vault.changePin(v.old, v.pin); } catch { return 'PIN เดิมไม่ถูกต้อง'; }
  toast('เปลี่ยน PIN แล้ว');
});
