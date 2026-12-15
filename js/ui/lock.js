// Full-screen screens shown instead of the app: install guide, first-time setup, PIN entry.
import { app, $ } from '../core.js';
import { emptyState } from '../vault.js';

const screen = html => { const l = $('#lock'); l.hidden = false; l.innerHTML = html; return l; };
export const hideLock = () => { const l = $('#lock'); l.hidden = true; l.innerHTML = ''; };

export function showInstall() {
  screen(`<h1>ติดตั้งแอปก่อนใช้</h1>
    <p>แตะปุ่ม Share (สี่เหลี่ยมมีลูกศรขึ้น) ด้านล่างของ Safari แล้วเลือก <b>"เพิ่มไปยังหน้าจอโฮม"</b></p>
    <p>จากนั้นเปิดแอปจากไอคอนบนหน้าจอโฮม ข้อมูลจะเก็บอยู่ในแอปนั้นเท่านั้น</p>`);
}

/** Ask for 6 digits; calls onPin(pin) which may return an error string to show. */
function pinScreen(title, text, onPin, extra = '') {
  const l = screen(`<h1>${title}</h1><p>${text}</p>
    <input class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-label="PIN 6 หลัก">
    <p class="err"></p>${extra}`);
  const inp = $('.pin', l), err = $('.err', l);
  inp.focus();
  inp.addEventListener('input', async () => {
    inp.value = inp.value.replace(/\D/g, '').slice(0, 6);
    if (inp.value.length < 6) return;
    inp.disabled = true; err.textContent = '';
    const e = await onPin(inp.value);
    if (e) { err.textContent = e; inp.disabled = false; inp.value = ''; inp.focus(); }
  });
  return l;
}

export function showSetup(onDone) {
  const l = screen(`<h1>ตั้งค่าเครื่องนี้</h1><p>เครื่องนี้ใช้ทำอะไร</p>
    <div class="choice">
      <button data-role="main">เครื่องหลัก<small>บันทึกและแก้ข้อมูลคนไข้ (iPhone หรือ Mac)</small></button>
      <button data-role="viewer">เครื่องดูอย่างเดียว<small>ดูข้อมูลที่ Import มา แก้ไม่ได้</small></button>
    </div>`);
  l.onclick = e => {
    const role = e.target.closest('[data-role]')?.dataset.role;
    if (!role) return;
    l.onclick = null;
    pinScreen('ตั้ง PIN 6 หลัก', '<span class="warn">ถ้าลืม PIN จะเปิดข้อมูลไม่ได้อีก ทางเดียวคือล้างแอปแล้ว Import จากไฟล์สำรอง</span>', first =>
      void pinScreen('ใส่ PIN อีกครั้ง', 'ยืนยัน PIN', async second => {
        if (second !== first) { showSetupPinMismatch(role, onDone); return; }
        const s = emptyState(); s.settings.role = role;
        onDone(await app.vault.setup(first, s));
      }));
  };
}
function showSetupPinMismatch(role, onDone) {
  showSetup(onDone);
  $('#lock [data-role="' + role + '"]').click();
  $('#lock .err').textContent = 'PIN สองครั้งไม่ตรงกัน ลองใหม่';
}

export function showUnlock(onDone) {
  const l = pinScreen('Ward round', 'ใส่ PIN', async pin => {
    await app.lockOthers?.();
    try { onDone(await app.vault.unlock(pin)); }
    catch (e) { return e.message === 'BAD_PIN' ? 'PIN ไม่ถูกต้อง' : 'เปิดข้อมูลไม่ได้: ' + e.message; }
  }, '<button class="lnk red" data-forgot>ลืม PIN</button>');
  $('[data-forgot]', l).onclick = async () => {
    if (!confirm('ลบข้อมูลทั้งหมดในเครื่องนี้แล้วเริ่มใหม่?\nกู้คืนได้จากไฟล์ Export เท่านั้น')) return;
    if (!confirm('ยืนยันอีกครั้ง: ลบข้อมูลถาวร กู้คืนไม่ได้')) return;
    await app.vault.wipe();
    showSetup(onDone);
  };
}
