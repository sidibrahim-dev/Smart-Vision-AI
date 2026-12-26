// stop.bat: stops this site (and with it the panel), and nothing else. Usage: node scripts/stop.mjs
import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(dirname(dirname(fileURLToPath(import.meta.url))));
const { value } = await import('./env.mjs'), port = Number(process.env.PORT || value('PORT')) || 5180;
const ours = await fetch(`http://localhost:${port}/api/status`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).then((j) => typeof j.ai === 'boolean', () => false);
if (!ours) console.log('The site is not running.');
else {
  // Only the program that answers at this port, and only if it is the server of a site like this one.
  const ps = `$n = @(Get-NetTCPConnection -State Listen -LocalPort ${port} | Select-Object -ExpandProperty OwningProcess -Unique); foreach ($i in $n) { $p = Get-CimInstance Win32_Process -Filter "ProcessId=$i"; if ($p.Name -eq 'node.exe' -and $p.CommandLine -match 'server[\\\\/]index\\.ts') { Stop-Process -Id $i -Force; 'stopped' } }`;
  const out = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' });
  console.log(out.includes('stopped') ? 'The site and the panel are stopped.' : `Port ${port} belongs to another program. Nothing was stopped.`);
}
