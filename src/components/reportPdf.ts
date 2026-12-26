import type { Dict } from '../i18n/ar';
import { pdfFile } from '../lib/pdf';
import { BOX, markUrl } from './brand';
import type { Section } from './reportModel';

const W = 1240, H = 1754, M = 92, FOOT = 120; // A4 at 150 points per inch
const SANS = '"IBM Plex Sans Arabic", sans-serif', HEAD = '"Alexandria Variable", "IBM Plex Sans Arabic", sans-serif';
const C = { navy: '#0e1b33', ink: '#1d2940', muted: '#5a677d', line: '#dfe4ec', mist: '#f5f7fa', gold: '#c9a961', goldInk: '#7d6128' };
const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** Draws the report on A4 pages, photos included, and returns the PDF. Everything happens in the browser. */
export async function reportPdf(t: Dict, sections: Section[], who = '', password = ''): Promise<Blob> {
  const rtl = t.dir === 'rtl', r = t.exam.report, sample = 'أبجد Œil 0123';
  await Promise.all([`400 24px ${SANS}`, `600 24px ${SANS}`, `600 40px ${HEAD}`].map((f) => document.fonts.load(f, sample)));
  const [onDark, onLight] = await Promise.all([picture(markUrl(true)), picture(markUrl(false))]), canvases: HTMLCanvasElement[] = [];
  let g!: CanvasRenderingContext2D, y = 0;
  const X = (from: number, width = 0) => (rtl ? W - M - from - width : M + from), inner = W - 2 * M; // distance from the reading start
  const font = (size: number, bold = false, face = SANS) => { g.font = `${bold ? 600 : 400} ${size}px ${face}`; };
  const text = (s: string, from: number, base: number, color = C.ink) => { g.fillStyle = color; g.textAlign = rtl ? 'right' : 'left'; g.fillText(s, X(from), base); };
  const wrap = (s: string, width: number) => { const out: string[] = []; let line = ''; for (const w of s.split(' ')) { const next = line ? `${line} ${w}` : w; if (line && g.measureText(next).width > width) { out.push(line); line = w; } else line = next; } out.push(line); return out; };
  const page = () => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; canvases.push(c); g = c.getContext('2d')!; g.direction = rtl ? 'rtl' : 'ltr'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = C.navy; g.fillRect(0, 0, W, 14); g.fillStyle = C.gold; g.fillRect(0, 14, W, 4); y = 110;
    // From the second page on: whose report this is, should the sheets be separated.
    if (canvases.length > 1) { brand(onLight, 44, 32, 21, C.navy, C.goldInk); if (who) { font(20); g.fillStyle = C.muted; g.textAlign = rtl ? 'left' : 'right'; g.fillText(`\u2068${who}\u2069`, rtl ? M : W - M, 68); } }
  };
  /** Mark and name together, at the reading start. The name reads left to right in both languages. */
  const brand = (mark: HTMLImageElement, top: number, high: number, letters: number, color: string, ai: string) => {
    g.save(); g.direction = 'ltr'; g.textAlign = 'left'; font(letters, true, HEAD); const a = 'Smart Vision ', size = (high * BOX.w) / BOX.h, wide = g.measureText(a).width, x = X(0, size * 1.15 + wide + g.measureText('AI').width), base = top + high / 2 + letters * 0.35;
    g.drawImage(mark, x, top, size, high); g.fillStyle = color; g.fillText(a, x + size * 1.15, base); g.fillStyle = ai; g.fillText('AI', x + size * 1.15 + wide, base); g.restore();
  };
  const room = (h: number) => { if (y + h > H - FOOT) page(); };
  const para = (s: string, size = 24, color = C.ink, bold = false, from = 0) => { font(size, bold); for (const l of wrap(s, inner - from)) { room(size * 1.7); font(size, bold); text(l, from, y + size, color); y += size * 1.65; } };

  page();
  g.fillStyle = C.navy; g.fillRect(0, 0, W, 150); g.fillStyle = C.gold; g.fillRect(0, 150, W, 5); brand(onDark, 34, 82, 40, '#fff', C.gold);
  y = 188; font(36, true, HEAD); text(r.title, 0, y + 36, C.navy); y += 60; para(r.preliminary, 22, C.muted); y += 14;

  for (const s of sections) {
    if (s.card) {
      const rows = s.blocks.flatMap((b) => (b.kind === 'rows' ? b.rows : [])), half = (inner - 90) / 2; font(25, true);
      // The name takes the whole width, the rest stands in pairs.
      const cells = rows.map((row, i) => ({ row, lines: wrap(row.value, i ? half : inner - 60), col: i ? (i - 1) % 2 : 0, line: i ? Math.floor((i - 1) / 2) + 1 : 0 })), tall: number[] = []; for (const c of cells) tall[c.line] = Math.max(tall[c.line] ?? 0, 46 + c.lines.length * 36);
      const h = 86 + tall.reduce((a, b) => a + b, 0); room(h + 24); g.fillStyle = C.mist; g.beginPath(); g.roundRect(M, y, inner, h, 18); g.fill(); g.fillStyle = C.gold; g.fillRect(X(0, 6), y + 18, 6, h - 36);
      font(27, true, HEAD); text(s.title, 30, y + 48, C.navy);
      for (const c of cells) { const top = y + 72 + tall.slice(0, c.line).reduce((a, b) => a + b, 0), from = 30 + c.col * (half + 30); font(20); text(c.row.label, from, top + 24, C.muted); font(25, true); c.lines.forEach((l, i) => text(l, from, top + 58 + i * 36, C.navy)); }
      y += h + 24; continue;
    }
    if (s.level) {
      // The advice sits in a box, so its height is measured first.
      font(24); const lines = s.blocks.flatMap((b) => (b.kind === 'text' ? wrap(b.text, inner - 60).map((l) => ({ l, strong: b.tone === 'partial' })) : b.kind === 'list' ? b.items.flatMap((i) => wrap(`• ${i}`, inner - 60).map((l) => ({ l, strong: false }))) : []));
      const h = 84 + lines.length * 40; room(h + 20);
      g.fillStyle = s.level === 'urgent' ? '#fdecec' : s.level === 'visit' ? '#f6efdf' : C.mist; g.beginPath(); g.roundRect(M, y, inner, h, 18); g.fill();
      const color = s.level === 'urgent' ? '#7f1d1d' : C.ink; font(28, true, HEAD); text(s.title, 30, y + 48, s.level === 'urgent' ? color : C.navy);
      lines.forEach((l, i) => { font(24, l.strong); text(l.l, 30, y + 92 + i * 40, color); }); y += h + 24; continue;
    }
    const first = s.blocks[0]; room(130 + (first?.kind === 'photos' ? 240 : 0));
    y += 26; font(28, true, HEAD); text(s.title, 0, y + 28, C.navy); g.fillStyle = C.gold; g.fillRect(X(0, 64), y + 44, 64, 4); y += 66;
    for (const b of s.blocks) {
      if (b.kind === 'text') { para(b.text, b.tone === 'note' ? 21 : 24, b.tone === 'note' ? C.muted : C.ink, b.tone === 'strong' || b.tone === 'partial'); y += 8; }
      if (b.kind === 'list') for (const i of b.items) { font(23); const l = wrap(i, inner - 30); room(l.length * 38); l.forEach((x, k) => { font(23); if (!k) text('•', 0, y + 26, C.goldInk); text(x, 30, y + 26); y += 38; }); }
      if (b.kind === 'rows') for (const row of b.rows) {
        const left = inner * 0.46, right = inner - left - 24;
        font(23); const a = wrap(row.label, left - (row.state ? 36 : 0)); font(23, true); const v = wrap(row.value, right), h = Math.max(a.length, v.length) * 36 + 18; room(h);
        if (row.state) { // a tick for what was seen, a dash for what was not
          const x = X(0, 22); g.strokeStyle = row.state === 'ok' ? '#047857' : C.goldInk; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath();
          if (row.state === 'ok') { g.moveTo(x + 2, y + 24); g.lineTo(x + 9, y + 31); g.lineTo(x + 21, y + 16); } else { g.moveTo(x + 3, y + 24); g.lineTo(x + 19, y + 24); } g.stroke();
        }
        font(23); a.forEach((l, i) => text(l, row.state ? 36 : 0, y + 32 + i * 36)); font(23, true); v.forEach((l, i) => text(l, left + 24, y + 32 + i * 36, C.navy));
        y += h; g.fillStyle = C.line; g.fillRect(M, y - 2, inner, 1.5);
      }
      if (b.kind === 'photos') {
        const gap = 20, w = (inner - 2 * gap) / 3, h = w * 0.65; y += 16;
        for (let i = 0; i < b.photos.length; i += 3) {
          room(h + 84);
          for (const [k, p] of b.photos.slice(i, i + 3).entries()) {
            const from = k * (w + gap), x = X(from, w); g.save(); g.beginPath(); g.roundRect(x, y, w, h, 12); g.clip(); g.drawImage(await picture(p.url), x, y, w, h); g.restore();
            font(22, true); text(p.caption, from, y + h + 30, C.navy); font(18); text(p.detail, from, y + h + 58, C.muted);
          }
          y += h + 80;
        }
        font(19); para(r.photos, 19, C.muted);
      }
    }
  }
  for (const [i, c] of canvases.entries()) {
    g = c.getContext('2d')!; g.fillStyle = C.line; g.fillRect(M, H - 92, inner, 1.5);
    font(20); text(t.common.notMedical, 0, H - 58, C.muted); font(20, true); text(t.common.by, 0, H - 28, C.goldInk);
    font(20); g.fillStyle = C.muted; g.textAlign = rtl ? 'left' : 'right'; g.fillText(`${r.page} \u2066${i + 1} / ${canvases.length}\u2069`, rtl ? M : W - M, H - 28);
  }
  const jpegs = await Promise.all(canvases.map((c) => new Promise<Uint8Array>((ok, no) => c.toBlob((b) => (b ? b.arrayBuffer().then((x) => ok(new Uint8Array(x)), no) : no(new Error('page'))), 'image/jpeg', 0.92))));
  return pdfFile(jpegs.map((jpeg) => ({ jpeg, w: W, h: H })), `Smart Vision AI – ${r.title}`, password);
}
