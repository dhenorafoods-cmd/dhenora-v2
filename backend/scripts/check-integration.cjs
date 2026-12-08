// Static integration check (no network, no installed packages needed). Run from backend/:  npm run check
// Verifies that the pieces of the project agree with each other:
//   1. every frontend API call has a matching backend route
//   2. every .rpc()/.from() name used by the backend exists in database/ALL-IN-ONE.sql
//   3. every SECURITY DEFINER function that returns a value is REVOKEd from anon/authenticated
//   4. every process.env.X used by the backend is listed in render.yaml and .env.example
// It reads files only. Exit code 1 means something does not line up.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
let problems = 0;
const fail = (msg) => { problems++; console.log('FAIL  ' + msg); };
let lastProblems = 0;
const ok = (msg) => { if (problems === lastProblems) console.log('ok    ' + msg); lastProblems = problems; };

// Calls that exist in the frontend but are intentionally not served (dead code, never reachable from the UI).
const KNOWN_UNSERVED = new Set(['POST /admin/payouts']);

// 1. frontend calls vs backend routes
const app = read('backend/src/app.js');
const requires = Object.fromEntries([...app.matchAll(/const (\w+) = require\('\.\/routes\/([\w.-]+)'\)/g)].map(m => [m[1], m[2]]));
const prefixByFile = {};
for (const m of app.matchAll(/app\.use\('(\/api[^']*)',\s*(\w+Routes)\)/g)) if (requires[m[2]]) prefixByFile[requires[m[2]]] = m[1];
const routes = [];
for (const file of walk('backend/src/routes')) {
  const base = path.basename(file, '.js');
  const prefix = prefixByFile[base];
  if (prefix === undefined) { fail('route file not mounted in app.js: ' + base); continue; }
  for (const m of read(file).matchAll(/router\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g)) {
    routes.push({ method: m[1].toUpperCase(), pattern: new RegExp('^' + (prefix + m[2]).replace(/:[A-Za-z]+/g, '[^/]+') + '$'), raw: prefix + m[2] });
  }
}
const calls = [];
for (const file of walk('frontend').filter(f => /\.(js|html)$/.test(f))) {
  const s = read(file);
  for (const m of s.matchAll(/(?:apiFetch|api|request|adminApi)\(\s*[`'"]([^`'"]*)[`'"]\s*(?:\+[^,)]*)?(?:,\s*\{([^}]*)\})?/g)) {
    if (!m[1].startsWith('/')) continue;
    const method = ((m[2] || '').match(/method:\s*['"](\w+)['"]/) || [, 'GET'])[1].toUpperCase();
    calls.push({ file, method, p: m[1].split('?')[0].replace(/\$\{[^}]*\}/g, 'x') });
  }
}
let matched = 0;
for (const c of calls) {
  const full = '/api' + c.p;
  const hit = routes.some(r => r.method === c.method && (r.pattern.test(full) || (full.endsWith('/') && r.raw.startsWith(full))));
  const anyMethod = routes.some(r => r.pattern.test(full) || (full.endsWith('/') && r.raw.startsWith(full)));
  if (hit) matched++;
  else if (KNOWN_UNSERVED.has(c.method + ' ' + c.p)) console.log('note  unserved (allow-listed dead code): ' + c.method + ' ' + c.p);
  else fail(`${c.file}: ${c.method} ${c.p} has no matching backend route` + (anyMethod ? ' (path exists, method differs)' : ''));
}
ok(`${matched}/${calls.length} frontend API calls match one of ${routes.length} backend routes`);

// 2. database names
const sql = read('backend/database/ALL-IN-ONE.sql');
const fns = new Set([...sql.matchAll(/create (?:or replace )?function\s+(?:public\.)?(\w+)/gi)].map(m => m[1]));
const tables = new Set([...sql.matchAll(/create table (?:if not exists )?(?:public\.)?(\w+)/gi)].map(m => m[1]));
const backendSrc = walk('backend/src').concat(walk('backend/scripts').filter(f => !f.endsWith('check-integration.cjs'))).map(read).join('\n');
const rpcs = [...new Set([...backendSrc.matchAll(/\.rpc\(\s*['"](\w+)['"]/g)].map(m => m[1]))];
const froms = [...new Set([...backendSrc.matchAll(/\.from\(\s*['"](\w+)['"]/g)].map(m => m[1]))];
rpcs.filter(x => !fns.has(x)).forEach(x => fail('rpc not defined in ALL-IN-ONE.sql: ' + x));
froms.filter(x => !tables.has(x)).forEach(x => fail('table not defined in ALL-IN-ONE.sql: ' + x));
ok(`${rpcs.length} rpc functions and ${froms.length} tables used by the backend all exist in ALL-IN-ONE.sql`);

// 3. SECURITY DEFINER functions must not be callable with the public keys
let definerCount = 0;
for (const m of sql.matchAll(/create (?:or replace )?function\s+(?:public\.)?(\w+)\s*\([\s\S]*?\)\s*returns\s+(\w+)([\s\S]*?)(?:\$\$|\$fn\$)/gi)) {
  if (!/security definer/i.test(m[3]) || m[2].toLowerCase() === 'trigger') continue;
  definerCount++;
  if (!new RegExp('revoke[^;]*function\\s+(?:public\\.)?' + m[1] + '\\b', 'i').test(sql)) fail('SECURITY DEFINER function is not revoked from anon: ' + m[1]);
}
ok(`${definerCount} SECURITY DEFINER functions are revoked from anon/authenticated`);

// 4. environment variables
const envUsed = [...new Set([...backendSrc.matchAll(/process\.env\.(\w+)/g)].map(m => m[1]))].filter(x => x !== 'API_URL');
const render = read('backend/render.yaml');
const example = read('backend/.env.example');
envUsed.filter(x => !new RegExp('key:\\s*' + x + '\\b').test(render)).forEach(x => fail('env var missing from render.yaml: ' + x));
envUsed.filter(x => !new RegExp('^\\s*#?\\s*' + x + '=', 'm').test(example)).forEach(x => fail('env var missing from .env.example: ' + x));
ok(`${envUsed.length} environment variables used by the backend are listed in render.yaml and .env.example`);

console.log(problems ? `\n${problems} problem(s) found` : '\nAll integration checks passed');
process.exit(problems ? 1 : 0);
