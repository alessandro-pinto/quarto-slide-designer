'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'../runtime/qsd.css'),'utf8');
const js=fs.readFileSync(path.join(__dirname,'../runtime/qsd.js'),'utf8');
const host=fs.readFileSync(path.join(__dirname,'../extension.js'),'utf8');
// Named and unnamed QSD cards must have core styling without custom.css.
assert.match(css,/\.card\[data-qsd-id\]:not\(\[data-qsd-card-template\]\)\s*\{/);
assert.match(css,/\.card\[data-qsd-id\]:not\(\[data-qsd-card-template\]\)\s+\.card-heading/);
assert.match(css,/\.card\[data-qsd-card-template\]\s*\{/);
assert.doesNotMatch(css,/(?:^|\n)\s*\.card\s*\{/, 'no global card style: Quarto cards unmodified');
const version=host.match(/QSD_RUNTIME_VERSION = '([\d.]+)'/)[1];
assert.ok(version.localeCompare('4.1.2',undefined,{numeric:true})>=0);
assert.equal(js.match(/^\/\/ V([\d.]+):/m)[1],version);
assert.match(host,/for \(const name of \['qsd.css', 'qsd.js', 'qsd-after-body.html'\]\)/);
console.log('V4.3.6 template-independent QSD card CSS and install workflow passed');
