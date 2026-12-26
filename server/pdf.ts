/**
 * Is this a report made by src/lib/pdf.ts, and nothing else? The file is taken apart with the lengths it states itself:
 * the pictures must be JPEG, the drawing must be the one line we write, and around them only the words we use may stand.
 * (Searching the whole file for bad words refused one sound report in ten: a picture holds every short word by chance.)
 */
const WORDS = new Set('Type Catalog Pages Count Kids Title Author Creator Page Parent MediaBox Resources XObject P Contents Length Subtype Image Width Height ColorSpace DeviceRGB BitsPerComponent Filter DCTDecode Size Root Info'.split(' '));
export function isReport(file: Buffer): boolean {
  const s = file.toString('latin1'), head = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; if (!s.startsWith(head) || !s.endsWith('\n%%EOF')) return false;
  let at = head.length, rest = '', pictures = 0;
  for (;;) {
    const i = s.indexOf('stream\n', at); if (i < 0) break;
    const before = s.slice(at, i), n = /\/Length (\d{1,8}) >>\n$/.exec(before); if (!n) return false;
    const from = i + 7, to = from + Number(n[1]); if (!s.startsWith('\nendstream', to)) return false;
    if (/\/DCTDecode/.test(before.slice(before.lastIndexOf('obj')))) { if (!s.startsWith('\xff\xd8\xff', from)) return false; pictures++; } else if (!/^q [\d. ]{1,60} cm \/P Do Q$/.test(s.slice(from, to))) return false;
    rest += before; at = to + 10;
  }
  rest += s.slice(at, -6);
  return pictures > 0 && !/[%()#\\\x80-\xff]/.test(rest) && [...rest.matchAll(/\/([^\s<>[\]/]*)/g)].every((m) => WORDS.has(m[1]));
}
