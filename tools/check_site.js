// Fails if the staged site is missing anything the game asks for: sw.js's offline list
// plus every local script index.html loads.  Usage: node tools/check_site.js SITEDIR
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2];
const shell = vm.runInNewContext(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8') + ';SHELL', { self: { addEventListener() {} } });
const scripts = [...fs.readFileSync(path.join(dir, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const need = [...new Set([...shell, ...scripts].map(f => f.split('?')[0]).filter(f => f !== './'))];
const missing = need.filter(f => !fs.existsSync(path.join(dir, f)));
if (missing.length) { console.error('Not published: ' + missing.join(', ')); process.exit(1); }
console.log('site ok: ' + need.length + ' files');
