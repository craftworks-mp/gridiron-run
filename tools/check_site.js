// Fails if the staged site is missing anything the game asks for: sw.js's offline list
// plus every local script index.html loads.  Usage: node tools/check_site.js SITEDIR
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2];
const shell = vm.runInNewContext(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8') + ';SHELL', { self: { addEventListener() {} } });
const scripts = [...fs.readFileSync(path.join(dir, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const need = [...new Set([...shell, ...scripts].map(f => f.split('?')[0]).filter(f => f !== './'))];
for (const f of fs.readdirSync(path.join(dir, 'clean'))) if (!shell.includes('clean/' + f)) { console.error('Not in the offline list: clean/' + f); process.exit(1); }
// every code file carries the same version stamp as index.html; a mismatch makes the game reload and wipe its offline copy on every open (h34 to h44 did that)
const rd = f => fs.readFileSync(path.join(dir, f), 'utf8'), build = rd('index.html').match(/const BUILD='(h\d+)'/)[1];
const stamps = { 'econ.js': /const BUILD = '(h\d+)'/, 'engine.js': /GR_BUILD_ENGINE = '(h\d+)'/, 'hooks.js': /api\.BUILD = '(h\d+)'/, 'meta.js': /M\.BUILD = '(h\d+)'/, 'rig.js': /BUILD: '(h\d+)'/ };
const off = Object.keys(stamps).filter(f => (rd(f).match(stamps[f]) || [])[1] !== build).concat(scripts.filter(f => f.includes('?v=') && !f.endsWith('?v=' + build)));
if (off.length) { console.error('Version stamp is not ' + build + ': ' + off.join(', ')); process.exit(1); }
const missing = need.filter(f => !fs.existsSync(path.join(dir, f)));
if (missing.length) { console.error('Not published: ' + missing.join(', ')); process.exit(1); }
console.log('site ok: ' + need.length + ' files');
