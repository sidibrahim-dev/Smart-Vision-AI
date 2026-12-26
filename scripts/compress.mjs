// Pre-compresses large static files once, so slow connections download less.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { join } from 'node:path';
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
for (const f of walk('dist').filter((n) => /\.(js|css|html|wasm|svg)$/.test(n))) {
  const b = readFileSync(f);
  if (b.length < 1500) continue;
  writeFileSync(f + '.br', brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: b.length > 1e6 ? 6 : 11 } }));
  writeFileSync(f + '.gz', gzipSync(b));
}
console.log('compressed');
