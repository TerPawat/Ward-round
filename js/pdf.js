// Report blocks → PDF. Pages are drawn on a canvas because the system then shapes Thai text correctly;
// no PDF library or embedded Thai font is needed.
// shortcut: text in the PDF is an image (not selectable), embed a Thai font if that is ever needed.
import { unb64 } from './crypto.js';

const W = 595, H = 842, M = 40, SCALE = 2.5;   // A4 in points; 2.5 = 180 dpi
const FONT = '-apple-system, "Thonburi", "Sukhumvit Set", system-ui, sans-serif';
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

/** footer is printed on every page, so a loose sheet can still be matched to its patient. */
export function reportPdf(blocks, footer) {
  // 1. Lay out: every item knows its height, so pages can be filled before drawing.
  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  const c = canvas.getContext('2d');
  const font = (size, bold) => { c.font = `${bold ? 600 : 400} ${size}px ${FONT}`; };
  const width = s => c.measureText(s).width;
  const items = [];   // { h, keep?, draw(y) } — keep: never the last thing on a page
  for (const b of blocks) {
    if (b.h) {
      items.push({ h: 30, keep: true, draw: y => {
        font(13, true); c.fillText(b.h, M, y + 20);
        c.fillRect(M, y + 25, W - 2 * M, 0.7);
      } });
    } else if (b.table) {
      const { head, rows } = b.table, first = 90, col = (W - 2 * M - first) / 7;
      [head, ...rows].forEach((r, i) => items.push({ h: 17, keep: i === 0, draw: y => {
        r.forEach((v, j) => {
          font(10, i === 0 || j === 0);
          c.fillText(v, j ? M + first + (j - 1) * col : M, y + 12, (j ? col : first) - 6);
        });
        c.fillRect(M, y + 16.5, W - 2 * M, 0.25);
      } }));
      items.push({ h: 8, draw() {} });
    } else {
      const x = M + (b.indent ? 16 : 0);
      font(11, b.b);
      wrap(b.p, width, W - M - x).forEach(line => items.push({ h: 17, keep: b.b, draw: y => { font(11, b.b); c.fillText(line, x, y + 13); } }));
    }
  }
  const pages = [[]];
  let y = M;
  const bottom = H - M - 16;
  items.forEach((it, i) => {
    let need = it.h;
    for (let j = i; items[j].keep && items[j + 1] && j < i + 4; j++) need += items[j + 1].h;
    if (y + need > bottom && pages.at(-1).length) { pages.push([]); y = M; }
    pages.at(-1).push([it, y]);
    y += it.h;
  });

  // 2. Draw each page on the same canvas (iOS limits total canvas memory).
  const out = pages.map((page, i) => {
    c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#000';
    for (const [it, top] of page) it.draw(top);
    font(9); c.fillText(footer, M, H - M + 4, W - 2 * M - 60);
    c.textAlign = 'right'; c.fillText(`${i + 1} / ${pages.length}`, W - M, H - M + 4); c.textAlign = 'left';
    return { jpeg: unb64(canvas.toDataURL('image/jpeg', 0.9).split(',')[1]), w: canvas.width, h: canvas.height };
  });
  canvas.width = canvas.height = 0;   // free the memory and the patient image now
  return jpegPdf(out);
}
