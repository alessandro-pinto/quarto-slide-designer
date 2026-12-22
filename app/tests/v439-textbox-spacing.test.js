'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const runtime = read('runtime/qsd.css');
const designer = read('media/designer.css');
const client = read('media/designer.js');
const version = read('extension.js').match(/const QSD_RUNTIME_VERSION = '([^']+)'/)[1];
assert.ok(version.localeCompare('4.1.3',undefined,{numeric:true}) >= 0, 'Setup must update talks with old textbox spacing');

function properties(sheet, selector) {
  const rule = sheet.split('\n'+selector+' {')[1];
  assert.ok(rule, 'Missing '+selector);
  return Object.fromEntries(rule.split('}')[0].trim().split(';').filter(s=>s.trim()).map(s=>s.split(':').map(x=>x.trim())));
}
const box = properties(runtime, '.qsd-textbox');
const p = properties(runtime, '.reveal .qsd-textbox > p');
const last = properties(runtime, '.reveal .qsd-textbox > p:last-child');
assert.equal(box.padding, properties(designer, ':where(.qsd-object.textbox)').padding);
assert.equal(p.margin, properties(designer, ':where(.qsd-content p)').margin);
assert.equal(last['margin-bottom'], properties(designer, ':where(.qsd-content p:last-child)')['margin-bottom']);
assert.equal(p['line-height'], 'inherit');
const previewHeight = Number(client.match(/const lineHeight = .*? : ([\d.]+);/)[1]);
assert.equal(Number(box['line-height']),previewHeight);
// At 24px, one line fits exactly inside 38px. A default Reveal paragraph
// with a 12px top margin and 1.3 leading used to run 9.2px beyond the box.
assert.equal(2*parseFloat(box.padding) + parseFloat(p.margin) + 24*previewHeight + Number(last['margin-bottom']),38);
assert.doesNotMatch(runtime,/^\.reveal\s+p\s*\{/m,'ordinary paragraphs must retain the presentation theme');
console.log('QSD textbox spacing matches Designer and leaves Reveal paragraphs outside textboxes alone');
