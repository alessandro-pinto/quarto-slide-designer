'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'media', 'designer.css'), 'utf8');
const extension = fs.readFileSync(path.join(root, 'extension.js'), 'utf8');
const designer = fs.readFileSync(path.join(root, 'media', 'designer.js'), 'utf8');
const pkg = require('../package.json');
const rule = css.match(/\.inline-markdown-editor\s*\{([^}]*)\}/);
assert(rule, 'Inline editor CSS rule must be present');
assert.match(rule[1], /white-space\s*:\s*pre-wrap\s*;/, 'Preserve typed line breaks, allow visual wrapping');
assert.match(rule[1], /overflow-wrap\s*:\s*anywhere\s*;/, 'Long unbroken Markdown paths should wrap');
assert.match(rule[1], /overflow-x\s*:\s*hidden\s*;/, 'No horizontal scroll is needed');
assert.match(rule[1], /overflow-y\s*:\s*auto\s*;/, 'Vertical scrolling remains available');
for(const id of ['normalContentInput','contentInput']) {
  assert.match(extension, new RegExp(`<textarea id="${id}" class="inline-markdown-editor"[^>]*wrap="soft"`), `${id} should have native soft wrapping`);
  assert(designer.includes(`els.${id}.value`), `${id} keeps literal Markdown value synchronization`);
}
assert(pkg.version.localeCompare('1.1.4', undefined, {numeric:true}) >= 0, 'Regression features must persist in releases after V4.1.4');
console.log('V4.1.2: slide & object Markdown content wrap visually without changing source semantics');
