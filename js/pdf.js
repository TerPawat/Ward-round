// Report blocks → PDF. Pages are drawn on a canvas because the system then shapes Thai text correctly;
// no PDF library or embedded Thai font is needed.
// shortcut: text in the PDF is an image (not selectable), embed a Thai font if that is ever needed.
import { unb64 } from './crypto.js';

const W = 595, H = 842, M = 40, SCALE = 2.5;   // A4 in points; 2.5 = 180 dpi
const FONT = 'system-ui, -apple-system, "Sukhumvit Set", "Thonburi", sans-serif';
const INK = '#1C1C1E', GREY = '#6B7280', LINE = '#D9DEE6', TINT = '#EEF3FA', BLUE = '#1D5FAF';
const TONES = { alert: ['#FDECEC', '#C0271C'], unknown: ['#FFF4E0', '#9A5B00'], none: ['#EEF6F0', '#2C6E3F'] };   // allergy box: [fill, ink]
const segment = (s, granularity) => [...new Intl.Segmenter('th', { granularity }).segment(s)].map(x => x.segment);

/** Break text into lines no wider than max. Thai has no spaces, so break at dictionary words. */
export function wrap(text, measure, max) {
  return String(text).split('\n').flatMap(par => {
    const lines = [];
    let line = '';
    for (const word of segment(par, 'word')) {
      for (const part of measure(word) > max ? segment(word, 'grapheme') : [word]) {
        if (line && measure(line + part) > max) { lines.push(line.trimEnd()); line = part.trimStart(); }
        else line += part;
      }
    }
    return [...lines, line.trimEnd()];
  });
}

/** pages: [{ jpeg: Uint8Array, w, h }] in pixels → PDF bytes, one A4 page per image. */
export function jpegPdf(pages) {
  const enc = new TextEncoder(), parts = [], offsets = [];
  let size = 0;
  const put = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); size += u.length; };
  const obj = (dict, stream) => {
    offsets.push(size);
    put(`${offsets.length} 0 obj\n${dict}\n`);
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  put('%PDF-1.4\n');
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  const draw = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
  pages.forEach((p, i) => {
    const n = 3 + i * 3;
    obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${n + 1} 0 R /Resources << /XObject << /I ${n + 2} 0 R >> >> >>`);
    obj(`<< /Length ${draw.length} >>`, draw);
    obj(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`, p.jpeg);
  });
  const xref = size;
  put(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Draw the report. Returns one JPEG data URL per A4 page: shown in the app as is, or packed by pagesToPdf. */
export function reportPages(blocks, footer) {
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  const c = canvas.getContext('2d'), full = W - 2 * M;
  const font = (size, weight = 400) => { c.font = `${weight} ${size}px ${FONT}`; };
  const width = s => c.measureText(s).width;
  const text = (s, x, y, size, color = INK, weight = 400, max) => { font(size, weight); c.fillStyle = color; c.fillText(s, x, y, max); };
  const box = (x, y, w, h, color, r = 0) => { c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const fit = (s, size, weight, max) => { font(size, weight); return wrap(s, width, max); };

  // 1. Lay out: every item knows its height, so pages can be filled before drawing.
  const items = [];   // { h, keep?, head?, draw(y) } — keep: never last on a page; head: repeated when a table continues
  const add = (h, draw, more) => items.push({ h, draw, ...more });
  let indent = 0;
  blocks.forEach((b, i) => {
    if (b.patient) {
      const name = fit(b.patient, 19, 700, full - 32), lines = b.lines.flatMap(l => fit(l, 11, 400, full - 32));
      const h = 22 + name.length * 25 + lines.length * 17;
      add(h + 8, y => {
        box(M, y, full, h, TINT, 8); box(M, y, 5, h, BLUE, 2.5);
        name.forEach((l, j) => text(l, M + 18, y + 28 + j * 25, 19, INK, 700));
        lines.forEach((l, j) => text(l, M + 18, y + 25 + name.length * 25 + j * 17, 11));
      });
    } else if (b.tone) {
      const [fill, ink] = TONES[b.tone], lines = fit(b.value, 12, 600, full - 90), h = 12 + lines.length * 17;
      add(h + 4, y => {
        box(M, y, full, h, fill, 6);
        text(b.title, M + 18, y + 18, 11, ink);
        lines.forEach((l, j) => text(l, M + 72, y + 18 + j * 17, 12, ink, 600));
      });
    } else if (b.h) {
      indent = 0;
      add(36, y => { text(b.h, M, y + 25, 14, BLUE, 700); box(M, y + 31, full, 1, BLUE); }, { keep: true });
    } else if (b.name) {
      indent = 14;
      font(10); const chip = b.status ? width(b.status) + 16 : 0;
      const lines = fit(b.name, 11.5, 600, full - chip - 10);
      lines.forEach((l, j) => add(j ? 17 : 23, y => {
        const top = j ? y : y + 6;
        text(l, M, top + 13, 11.5, b.done ? GREY : INK, 600);
        if (j || !chip) return;
        box(W - M - chip, top + 1, chip, 16, b.done ? '#ECEEF1' : '#FFF0DC', 8);
        text(b.status, W - M - chip + 8, top + 12.5, 10, b.done ? GREY : '#9A5B00');
      }, { keep: true }));
    } else if (b.table) {
      const { head, rows } = b.table, first = 90, col = (full - first) / 7;
      const row = (r, n) => y => {
        if (!n || n % 2 === 0) box(M, y, full, 18, n ? '#F7F9FC' : TINT);
        r.forEach((v, j) => text(v, j ? M + first + (j - 1) * col : M + 6, y + 12.5, 10, n ? INK : BLUE, n && j ? 400 : 600, (j ? col : first) - 8));
        box(M, y + 17.5, full, 0.5, LINE);
      };
      const top = { h: 18, draw: row(head, 0) };
      add(6, () => {}, { keep: true });
      items.push({ ...top, keep: true });
      rows.forEach((r, n) => add(18, row(r, n + 1), { head: n ? top : null }));
    } else {
      // Rows under one heading share a label column as wide as their longest label.
      let from = i, to = i;
      while (blocks[from - 1]?.label) from--;
      while (blocks[to + 1]?.label) to++;
      font(10, 600);
      const labelW = Math.min(92, Math.max(18, ...blocks.slice(from, to + 1).map(x => width(x.label)))) + 1;
      const x = M + indent, tx = x + labelW + 10;
      const labels = fit(b.label, 10, 600, labelW), lines = fit(b.text, 11, 400, W - M - tx);
      const n = Math.max(labels.length, lines.length);
      for (let j = 0; j < n; j++) add(j === n - 1 ? 19 : 16.5, y => {
        if (labels[j]) text(labels[j], x, y + 13, 10, GREY, 600);
        if (lines[j]) text(lines[j], tx, y + 13, 11, b.done ? GREY : INK);
      }, { keep: n <= 6 && j < n - 1 });   // short rows never split from their label across pages
    }
  });

  const pages = [[]], bottom = H - M - 18;
  let y = M;
  items.forEach((it, i) => {
    let need = it.h;
    for (let j = i; items[j].keep && items[j + 1]; j++) need += items[j + 1].h;
    if (y + need > bottom && pages.at(-1).length) {
      pages.push([]); y = M;
      if (it.head) { pages.at(-1).push([it.head, y]); y += it.head.h; }
    }
    pages.at(-1).push([it, y]);
    y += it.h;
  });

  // 2. Draw each page on the same canvas (iOS limits total canvas memory). The footer names the patient on every page.
  const urls = pages.map((page, i) => {
    c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    box(0, 0, W, H, '#fff');
    for (const [it, top] of page) it.draw(top);
    box(M, H - M - 9, full, 0.5, LINE);
    text(footer, M, H - M + 5, 9, GREY, 400, full - 60);
    c.textAlign = 'right'; text(`หน้า ${i + 1} / ${pages.length}`, W - M, H - M + 5, 9, GREY); c.textAlign = 'left';
    const url = canvas.toDataURL('image/jpeg', 0.9);
    if (!url.startsWith('data:image/jpeg')) throw new Error('หน่วยความจำไม่พอ');
    return url;
  });
  canvas.width = canvas.height = 0;   // free the memory now
  return urls;
}
export const pagesToPdf = urls => jpegPdf(urls.map(u => ({ jpeg: unb64(u.split(',')[1]), w: Math.floor(W * SCALE), h: H * SCALE })));
