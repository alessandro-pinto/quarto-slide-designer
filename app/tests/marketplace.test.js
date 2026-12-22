'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pkg = require('../package.json');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

assert.ok(pkg.publisher && pkg.publisher !== 'local');
assert.equal(pkg.displayName, 'Quarto Slide Designer');
assert.equal(pkg.version, require('../package-lock.json').packages[''].version);
assert.equal(require('../package-lock.json').name, pkg.name);
assert.ok(fs.existsSync(path.join(root, pkg.main)));
const icon = fs.readFileSync(path.join(root, pkg.icon));
assert.equal(icon.toString('hex', 0, 8), '89504e470d0a1a0a');
assert.equal(icon.readUInt32BE(16), icon.readUInt32BE(20));
assert.ok(icon.readUInt32BE(16) >= 128);
assert.ok(read('CHANGELOG.md').includes('## ' + pkg.version));
for (const person of [pkg.author, ...pkg.contributors]) {
  assert.ok(read('README.md').includes(person.name));
  assert.ok(read('README.md').includes(person.role));
}
assert.equal(pkg.capabilities.untrustedWorkspaces.supported, false);
assert.equal(new Set(pkg.contributes.commands.map(c => c.command)).size, pkg.contributes.commands.length);

// A blank slide can show a hint. A positioned textbox already occupies the canvas.
const client = read('media/designer.js');
const start = client.indexOf('  function renderFlow() {');
const end = client.indexOf("  els.flowLayer.addEventListener(", start);
assert.ok(start >= 0 && end > start);
const render = new Function('currentSlide', 'els', 'selectionCount', 'typesetMath', 'requestDotPreviews',
  client.slice(start, end) + '\nrenderFlow();');
const flowLayer = {classList:{toggle(){}}, style:{removeProperty(){}}};
const noop = () => {};
for (const [level, objects, expectHint] of [[2, [], true], [2, [{type:'textbox'}], false], [1, [], false]]) {
  render(() => ({level, objects}), {flowLayer}, () => 0, noop, noop);
  assert.equal(flowLayer.innerHTML.includes('flow-placeholder'), expectHint);
}
