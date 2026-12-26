/**
 * A small PDF writer: every page is one picture drawn by the browser. The browser joins Arabic letters and orders
 * right-to-left text correctly, which PDF text itself does not do. The price: the text in the file cannot be selected.
 */
export async function pdfFile(pages: { jpeg: Uint8Array; w: number; h: number }[], title: string, password = ''): Promise<Blob> {
  const safe = password ? await lock(password) : null, seal = async (b: Uint8Array) => (safe ? safe.seal(b) : b);
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let size = 0;
  const put = (x: string | Uint8Array) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const obj = async (n: number, body: () => unknown) => { at[n] = size; put(`${n} 0 obj\n`); await body(); put('\nendobj\n'); };
  const text = async (s: string) => hex(await seal(Uint8Array.from([0xfe, 0xff, ...Array.from({ length: s.length }, (_, i) => [s.charCodeAt(i) >> 8, s.charCodeAt(i) & 255]).flat()])));
  put(safe ? '%PDF-1.7\n' : '%PDF-1.4\n'); put(new Uint8Array([37, 0xe2, 0xe3, 0xcf, 0xd3, 10]));
  await obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
  await obj(2, () => put(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(' ')}] >>`));
  await obj(3, async () => put(`<< /Title ${await text(title)} /Author ${await text('Sidi Brahim')} /Creator ${await text('Smart Vision AI')} >>`));
  for (const [i, p] of pages.entries()) {
    const n = 4 + i * 3, draw = await seal(enc.encode('q 595.28 0 0 841.89 0 0 cm /P Do Q')), jpeg = await seal(p.jpeg);
    await obj(n, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`));
    await obj(n + 1, () => { put(`<< /Length ${draw.length} >>\nstream\n`); put(draw); put('\nendstream'); });
    await obj(n + 2, () => { put(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); put(jpeg); put('\nendstream'); });
  }
  const last = 4 + pages.length * 3; if (safe) await obj(last, () => put(safe.dict));
  const start = size, count = last + (safe ? 1 : 0);
  put(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R${safe ? ` /Encrypt ${last} 0 R /ID [${safe.id} ${safe.id}]` : ''} >>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

const hex = (b: Uint8Array) => '<' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').toUpperCase() + '>';
const join = (...a: Uint8Array[]) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of a) { out.set(x, at); at += x.length; } return out; };
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n)), ZERO = new Uint8Array(16);
/** AES-CBC. The browser always adds padding; the parts of the key are whole blocks, so there the extra block is left out. */
async function aes(key: Uint8Array, iv: Uint8Array, data: Uint8Array, padding: boolean) {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, 'AES-CBC', false, ['encrypt']), out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: iv as BufferSource }, k, data as BufferSource));
  return padding ? out : out.slice(0, data.length);
}
/** The password hash of PDF 2.0 (ISO 32000-2, algorithm 2.B). */
async function hash(word: Uint8Array, salt: Uint8Array, user: Uint8Array) {
  const sha = async (n: number, d: Uint8Array) => new Uint8Array(await crypto.subtle.digest(`SHA-${n}`, d as BufferSource));
  let k = await sha(256, join(word, salt, user));
  for (let n = 1; ; n++) {
    const e = await aes(k.slice(0, 16), k.slice(16, 32), join(...Array(64).fill(join(word, k, user))), false);
    k = await sha([256, 384, 512][e.slice(0, 16).reduce((a, b) => a + b, 0) % 3], e);
    if (n >= 64 && e[e.length - 1] <= n - 32) return k.slice(0, 32);
  }
}
/** Standard PDF protection with AES-256 (revision 6): any current PDF reader asks for the password. */
async function lock(password: string) {
  const word = new TextEncoder().encode(password.normalize('NFKC')).slice(0, 127), key = random(32), none = new Uint8Array(0);
  const entry = async (w: Uint8Array, user: Uint8Array) => { const a = random(8), b = random(8); return [join(await hash(w, a, user), a, b), await aes(await hash(w, b, user), ZERO, key, false)]; };
  const [u, ue] = await entry(word, none), [o, oe] = await entry(random(32), u);
  const perms = await aes(key, ZERO, join(new Uint8Array([0xfc, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]), new TextEncoder().encode('Tadb'), random(4)), false);
  return {
    id: hex(random(16)), seal: async (b: Uint8Array) => { const iv = random(16); return join(iv, await aes(key, iv, b, true)); },
    dict: `<< /Filter /Standard /V 5 /R 6 /Length 256 /P -4 /U ${hex(u)} /UE ${hex(ue)} /O ${hex(o)} /OE ${hex(oe)} /Perms ${hex(perms)} /EncryptMetadata true /StmF /StdCF /StrF /StdCF /CF << /StdCF << /CFM /AESV3 /AuthEvent /DocOpen /Length 32 >> >> >>`,
  };
}
