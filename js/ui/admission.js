// Page 5: admission note. V/S, labs and plans here ARE the admit-day entries of the patient's data (not copies).
import { app, $$, actions, inputs, edited, render } from '../core.js';
import { setAP, mark } from '../model.js';
import { fmtDM } from '../dates.js';
import { esc } from '../util.js';
import { locked, panelButtons, labNames, saveVitals } from './patient.js';

const VS = [['t', 'T'], ['sbp', 'SBP'], ['dbp', 'DBP'], ['hr', 'HR'], ['rr', 'RR'], ['spo2', 'SpO2'], ['pain', 'Pain']];

export function renderAdmission(a) {
  const ro = locked(a) ? 'readonly' : '', d1 = a.admitDate, v = a.vitals[d1] ?? {}, labs = a.labs[d1] ?? {};
  const f = (k, l, rows = 2) => `<div class="sec"><div class="sech"><span>${l}</span></div>
    <textarea class="field" data-in="admField" data-k="${k}" rows="${rows}" placeholder="${l}…" ${ro}>${esc(a.adm[k])}</textarea></div>`;
  return `<div class="nav"><button class="navbtn" data-act="admBack">‹ เตียง ${esc(a.bed)}</button><span class="small">Admission note</span><span class="saved"></span></div>
    <div class="fadein"><div class="largetitle t2">Admission note</div>
    <div class="sub">${esc(a.name)} ${esc(a.age)}${esc(a.sex)} · HN ${esc(a.hn)} · admit ${fmtDM(d1)} (D1)</div>
    ${f('cc', 'CC', 1)}${f('pi', 'PI', 4)}${f('pmh', 'PMH')}${f('homeMeds', 'ยาเดิม')}
    <div class="sec"><div class="sech"><span>แพ้ยา</span></div>
      <textarea class="field" data-in="allergy" rows="1" placeholder="ชื่อยา (อาการ) หรือ ปฏิเสธ" ${ro}>${esc(a.allergy)}</textarea></div>
    ${f('social', 'ประวัติส่วนตัว / ครอบครัว')}
    <div class="sec"><div class="sech"><span>V/S แรกรับ</span><span class="linked">→ คอลัมน์ D1 ในตาราง V/S</span></div>
      <div class="vsgrid">${VS.map(([k, l]) => `<label>${l}<input data-in="admVs" data-k="${k}" value="${esc(v[k])}" inputmode="decimal" enterkeyhint="next" ${ro}></label>`).join('')}</div></div>
    ${f('pe', 'PE', 4)}
    <div class="sec"><div class="sech"><span>Lab แรกรับ</span><span class="linked">→ คอลัมน์ D1 ในตาราง Lab</span></div>
      ${panelButtons()}${Object.keys(labs).length
        ? `<table class="tbl">${Object.entries(labs).map(([k, x]) => `<tr><td>${esc(k)}</td><td>${esc(x)}</td></tr>`).join('')}</table>`
        : '<p class="note">ยังไม่มีผล lab แรกรับ</p>'}${labNames()}</div>
    ${f('ix', 'Imaging / EKG / อื่นๆ')}
    <div class="sec"><div class="sech"><span>Problem list &amp; Plan</span><span class="linked">→ problem list + บันทึก D1</span></div>
      ${a.problems.map((p, i) => `<div class="apbox"><div class="aph"><span>${i + 1}. ${esc(p.name)}</span></div>
        <textarea class="field" data-in="admAp" data-pid="${p.id}" rows="1" placeholder="plan แรกรับ" ${ro}>${esc(p.ap[d1])}</textarea></div>`).join('')}
      <button class="addrow edit" data-act="addProb">＋ problem</button></div></div>`;
}

const A = () => app.a;
actions.admBack = () => { app.view.name = 'patient'; render(); };
inputs.admField = el => { A().adm[el.dataset.k] = el.value; mark(A()); edited(); };
inputs.allergy = el => { A().allergy = el.value.trim(); mark(A()); edited(); };
inputs.admAp = el => { setAP(A(), el.dataset.pid, A().admitDate, el.value); edited(); };
inputs.admVs = el => {
  const a = A(), v = Object.fromEntries($$('[data-in=admVs]').map(i => [i.dataset.k, i.value.trim()]));
  saveVitals(a, a.admitDate, v); edited();
};
