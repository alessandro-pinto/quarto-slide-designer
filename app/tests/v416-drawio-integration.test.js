'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const webview = fs.readFileSync(path.join(root, 'media/designer.js'), 'utf8');
const host = fs.readFileSync(path.join(root, 'extension.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'media/designer.css'), 'utf8');
const { starterDrawioSvg, managedDrawioPath, isDrawioReferenced } = require('../drawioSupport');
const pkg = require('../package.json');
assert.ok(pkg.version.localeCompare('1.1.6', undefined, {numeric:true}) >= 0, 'Draw.io must remain supported in subsequent releases');
const svg = starterDrawioSvg();
assert.match(svg, /^<\?xml version="1.0"/);
assert.match(svg, /<svg\b/);
assert.match(svg, /content="&lt;mxfile /, 'Editable Draw.io model embedded in the SVG');
assert.match(svg, /&lt;mxGraphModel /, 'editable graph model');
assert.match(svg, /<rect/, 'normal Quarto SVG figure preview');
assert.equal(managedDrawioPath('figures/diagram.drawio.svg'), 'figures/diagram.drawio.svg');
assert.equal(managedDrawioPath('figures/diagram-2.drawio.svg'), 'figures/diagram-2.drawio.svg');
for (const unsafe of ['../diagram.drawio.svg','figures/../secret.drawio.svg','/tmp/test.drawio.svg','figures/diagram.svg', 'figures/nested/diagram.drawio.svg','figures/evil;rm.drawio.svg']) {
  assert.equal(managedDrawioPath(unsafe), null, `unsafe path refused: ${unsafe}`);
}
assert.equal(isDrawioReferenced('![](figures/diagram.drawio.svg)', 'diagram.drawio.svg'), true);
assert.equal(isDrawioReferenced('ordinary Markdown content', 'diagram.drawio.svg'), false);
assert.match(host, /'vscode.openWith', fileUri, 'hediet.vscode-drawio-text'/);
assert.match(host, /'createDrawio'/);
assert.match(host, /'requestDeleteDrawio'/);
assert.match(host, /await document.save\(\)/, 'save QMD before file cleanup');
assert.match(host, /useTrash:true/, 'file cleanup is recoverable');
assert.match(host, /assetUsedByOtherTalk/, 'reuse check prevents deletion of shared drawing');
assert.match(webview, /isObjectDoubleActivation\(obj, event\)/);
assert.match(webview, /type:'openDrawio'/);
assert.match(webview, /pendingDrawioTrash = null/, 'failed sync must retain files');
assert.match(css, /:where\(\.qsd-object.drawio\)/, 'same canvas styling as image');
assert.match(host, /id="addDrawioBtn"/);

// Exercise the real parser/serializer and verify lossless native Quarto
// speaker notes, TODOs, and managed drawing status across reopen.
const start = webview.indexOf('  function emptyModel()');
const end = webview.indexOf('  function applyPresentationCss()', start);
assert(start > 0 && end > start);
const lib = new Function(`
  const FRAGMENT_EFFECTS=['fade-up','fade-down','fade-left','fade-right','grow'];
  let nextId=1, model=null;
  const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
  const numberOr=(x,d)=>x == null || x === '' ? d : Number.isFinite(Number(x)) ? Number(x) : d;
  const normalizeHexColor=x=>x;
  ${webview.slice(start,end)}
  return {parseDocument,serializeDocument,serializeObject};
`)();
const qmd = `---
title: Linked Draw.io Test
format: revealjs
---

## Architecture

<!-- QSD-COMMENT
Revisit communication protocol.
-->

::: {.qsd-drawio .qsd-image style="position: absolute; left: 100px; top: 160px; width: 500px; height: 300px; opacity: 1;" data-qsd-id="obj-42" data-qsd-managed="true"}

![](figures/diagram.drawio.svg)

:::

::: {.notes}
Discuss the controllers and assumptions.
:::
`;
const first = lib.parseDocument(qmd);
assert.equal(first.slides.length, 1);
assert.equal(first.slides[0].objects.length, 1);
const object = first.slides[0].objects[0];
assert.equal(object.type, 'drawio');
assert.equal(object.drawioManaged, true);
assert.equal(object.content, 'figures/diagram.drawio.svg');
assert.equal(first.slides[0].comment, 'Revisit communication protocol.');
assert.equal(first.slides[0].notes, 'Discuss the controllers and assumptions.');
const serialized = lib.serializeDocument(first);
assert.match(serialized, /\.qsd-drawio \.qsd-image/);
assert.match(serialized, /data-qsd-managed="true"/);
assert.match(serialized, /!\[\]\(figures\/diagram.drawio.svg\)/);
const second = lib.parseDocument(serialized);
assert.equal(second.slides[0].objects[0].type, 'drawio');
assert.equal(second.slides[0].objects[0].drawioManaged, true);
assert.equal(second.slides[0].objects[0].content, 'figures/diagram.drawio.svg');
assert.equal(second.slides[0].comment, first.slides[0].comment);
assert.equal(second.slides[0].notes, first.slides[0].notes);
console.log('V4.1.6 Draw.io file creation, editable SVG, guarded Trash deletion, and Quarto round-trip passed');
