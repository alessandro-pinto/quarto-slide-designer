'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const host = fs.readFileSync(path.join(root, 'extension.js'), 'utf8');
const webview = fs.readFileSync(path.join(root, 'media/designer.js'), 'utf8');
const pkg = require('../package.json');

assert(pkg.version.localeCompare('1.1.4', undefined, {numeric:true}) >= 0, 'Regression features must persist in releases after V4.1.4');
assert.match(host, /\*\*\/\*\.\{png,jpg,jpeg,gif,webp,svg\}/, 'SVG included in project-level watch glob');
assert.match(host, /imageWatcher\.onDidChange\(notifyImageChanged\)/);
assert.match(host, /imageWatcher\.onDidCreate\(notifyImageChanged\)/);
assert.match(host, /imageWatcher\.onDidDelete\(notifyImageChanged\)/);
assert.match(host, /imageWatcher\?\.dispose\(\)/);
assert.match(host, /type: 'imageChanged'/);
assert.match(host, /webviewPanel\.webview\.asWebviewUri\(uri\)/);
assert.match(webview, /if \(message\.type === 'imageChanged'/);
assert.match(webview, /refreshChangedImage\(message\.resourceUrl, message\.revision\)/);
assert.match(webview, /return withImageRevision\(resolved\)/, 'Images still on other slides must load the new revision');

// Run the actual helper functions in a browser-like VM with a fake DOM.
function extract(name) {
  const start = webview.indexOf(`  function ${name}(`);
  assert(start >= 0, `missing ${name}`);
  const brace = webview.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < webview.length; ++i) {
    if (webview[i] === '{') depth++;
    if (webview[i] === '}' && --depth === 0) return webview.slice(start, i + 1);
  }
  throw Error('unclosed helper ' + name);
}
function fakeImage(src) {
  const attrs = { src };
  return { attrs, getAttribute(name) { return attrs[name]; }, setAttribute(name, value) { attrs[name] = value; } };
}
const prefix = 'https://file+.vscode-resource.vscode-cdn.net/work/slide/';
const a = fakeImage(prefix + 'figures/architecture.drawio.svg');
const aDuplicate = fakeImage(prefix + 'figures/architecture.drawio.svg');
const b = fakeImage(prefix + 'figures/other.svg');
const dataImage = fakeImage('data:image/svg+xml;base64,AAA');
const context = {
  URL,
  resourceBase: prefix.replace(/\/$/, ''),
  imageRevisions: new Map(),
  document: { baseURI: 'https://webview.example.test', querySelectorAll: () => [a, aDuplicate, b, dataImage] }
};
vm.runInNewContext([ 'imageUrlKey', 'withImageRevision', 'refreshChangedImage', 'resolveResource' ].map(extract).join('\n'), context);
assert.equal(context.resolveResource('figures/architecture.drawio.svg'), a.attrs.src);
context.refreshChangedImage(prefix + 'figures/architecture.drawio.svg', 7);
for (const img of [a, aDuplicate]) {
  assert.equal(new URL(img.attrs.src).searchParams.get('qsdImageRevision'), '7', 'visible images refresh');
}
assert.equal(b.attrs.src, prefix + 'figures/other.svg', 'unrelated figure untouched');
assert.equal(dataImage.attrs.src, 'data:image/svg+xml;base64,AAA', 'embedded image untouched');
assert.equal(new URL(context.resolveResource('./figures/architecture.drawio.svg')).searchParams.get('qsdImageRevision'), '7', 'future thumbnails/canvas use newest revision');
context.refreshChangedImage(prefix + 'figures/architecture.drawio.svg', 8);
assert.equal(new URL(a.attrs.src).searchParams.get('qsdImageRevision'), '8', 'subsequent saves refresh again');
assert.equal(a.attrs.src.includes('figures/architecture.drawio.svg'), true, 'same linked source path');
assert.match(host, /sourcePostSerial/, 'source synchronization still available');
assert.match(webview, /speakerNotesInput/, 'speaker notes preserved');
assert.match(webview, /slideCommentInput/, 'TODOs preserved');
console.log('V4.1.3 linked Draw.io SVG / image change refresh passed');
