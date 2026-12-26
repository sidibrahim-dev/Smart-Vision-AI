// Makes the package for the hosting: only what is on the list below, never .env, data, tests or backups. Usage: node scripts/pack.mjs [folder]
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const out = process.argv[2] ?? 'release', name = 'smart-vision-ai', to = join(out, name), pkg = JSON.parse(readFileSync('package.json', 'utf8'));
for (const f of ['dist/index.html', 'admin/dist/index.html']) if (!existsSync(f)) throw new Error(`${f} is missing: build first`);
rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
const LIST = ['dist', 'admin/dist', 'admin/LICENSE', 'server', 'deploy', 'src/lib/person.ts', 'src/lib/terms.ts', 'scripts/env.mjs', 'scripts/ready.mjs', 'scripts/admin.mjs', 'scripts/key.mjs', '.env.example'];
// The libraries the server itself uses; the others are already inside dist.
const LIBS = ['hono', '@hono/node-server', 'nodemailer'];
for (const f of [...LIST, ...LIBS.map((l) => `node_modules/${l}`)]) cpSync(f, join(to, f), { recursive: true });
writeFileSync(join(to, 'package.json'), JSON.stringify({ name, version: pkg.version, private: true, type: 'module', engines: { node: '>=22.18 <23' }, dependencies: Object.fromEntries(LIBS.map((l) => [l, JSON.parse(readFileSync(`node_modules/${l}/package.json`, 'utf8')).version])) }, null, 2));
// Shell files must have Linux line ends.
for (const f of ['install.sh', 'Caddyfile', 'smart-vision.service']) { const p = join(to, 'deploy', f); writeFileSync(p, readFileSync(p, 'utf8').replace(/\r\n/g, '\n')); }
// A last look: no secret of this computer and no private kind of file may be inside.
const secrets = (existsSync('.env') ? readFileSync('.env', 'utf8') : '').split(/\r?\n/).filter((x) => !x.startsWith('#') && /(KEY|TOKEN|PASS)\w*=.{10,}/.test(x)).map((x) => x.slice(x.indexOf('=') + 1).trim());
const files = readdirSync(to, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)), wrong = files.filter((f) => /(^|[\\/])(\.env|.*\.(db|pem|key|bak|log|zip|bat))$/i.test(f) || secrets.some((s) => readFileSync(f).includes(s)));
if (wrong.length) { rmSync(to, { recursive: true, force: true }); throw new Error(`Not packed, private: ${wrong.join()}`); }
execFileSync(process.platform === 'win32' ? join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar', ['-czf', `${name}.tar.gz`, name], { cwd: out });
console.log(`${files.length} files, no secrets: ${join(out, name)}.tar.gz`);
