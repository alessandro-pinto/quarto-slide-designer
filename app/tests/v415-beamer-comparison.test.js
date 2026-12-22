'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'media/designer.js'), 'utf8');
const canvasCss = fs.readFileSync(path.join(root, 'media/designer.css'), 'utf8');
const runtimeCss = fs.readFileSync(path.join(root, 'runtime/qsd.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'extension.js'), 'utf8');
const start = src.indexOf('  function emptyModel()');
const end = src.indexOf('  function applyPresentationCss()', start);
const registryStart = src.indexOf('  const CARD_TEMPLATES');
const registryEnd = src.indexOf('  const FRAGMENT_EFFECTS', registryStart);
const uniqueStart = src.indexOf('  function mathLabelInUse(');
const uniqueEnd = src.indexOf('  function addObject(', uniqueStart);
const lib = new Function(`
  const FRAGMENT_EFFECTS = ['fade-up','fade-down','fade-left','fade-right','grow','fade-out'];
  let nextId = 1, model = null;
  const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
  const numberOr=(x,d)=>x==null || x === '' ? d : Number.isFinite(Number(x)) ? Number(x) : d;
  const normalizeHexColor=x=>x;
  ${src.slice(registryStart,registryEnd)}
  ${src.slice(start,end)}
  ${src.slice(uniqueStart,uniqueEnd)}
  return {parseDocument,serializeDocument,serializeObject, CARD_TEMPLATES, setModel:x=>{model=x}};
`)();
const comparison = lib.CARD_TEMPLATES.find(t=>t.id==='comparison');
assert(comparison.content.includes('| Before | After |'), 'comparison template must use a native Markdown two-column table');
assert(!comparison.content.includes('**Before:**'), 'old unstructured comparison template retained');
const qmd=`---\ntitle: Layout test\nformat: revealjs\n---\n\n## Study\n\n<!-- QSD-COMMENT\nReview layout\n-->\n\n::: {.card style="position: absolute; left: 80px; top: 180px; width: 620px; height: 300px; font-size: 24px;" data-qsd-card-template="comparison" data-qsd-compare-layout="stacked" data-qsd-id="obj-1"}\n\n${comparison.content}\n\n:::\n\n:::: {.qsd-mathblock style="position: absolute; left: 90px; top: 490px; width: 680px; height: 150px; font-size: 23px;" data-math-kind="definition" data-qsd-id="obj-2"}\n\n::: {#def-invariant}\n## Invariant Set\nAn invariant set is preserved by transitions.\n:::\n\n::::\n\n::: {.notes}\nSpeaker note should not be changed.\n:::\n`;
const parsed=lib.parseDocument(qmd);
lib.setModel(parsed);
assert.equal(parsed.slides.length,1);
assert.equal(parsed.slides[0].objects.length,2);
assert.equal(parsed.slides[0].objects[0].cardTemplate,'comparison');
assert.equal(parsed.slides[0].objects[0].comparisonLayout,'stacked');
assert.equal(parsed.slides[0].objects[1].mathKind,'definition');
assert.equal(parsed.slides[0].objects[1].mathLabel,'def-invariant');
const saved=lib.serializeDocument(parsed);
assert(saved.includes('data-qsd-compare-layout="stacked"'));
assert(saved.includes('::: {#def-invariant}'));
assert(saved.includes('<!-- QSD-COMMENT'));
assert(saved.includes('Speaker note should not be changed.'));
const reopened=lib.parseDocument(saved);
assert.equal(reopened.slides[0].objects[0].comparisonLayout,'stacked');
assert.equal(reopened.slides[0].objects[0].content, comparison.content);
assert.equal(reopened.slides[0].objects[1].mathKind,'definition');
assert.equal(reopened.slides[0].notes,parsed.slides[0].notes);
assert.equal(reopened.slides[0].comment,parsed.slides[0].comment);
assert(html.includes('id="comparisonLayoutInput"'));
assert(src.includes("els.comparisonLayoutInput.addEventListener('change'"));
for(const css of [runtimeCss,canvasCss]) {
  assert(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
  assert(css.includes('grid-template-columns:minmax(0,1fr)'));
  assert(css.includes('--qsd-math-head:#2d527f'));
  assert(css.includes('#e8eef5'));
  assert(css.includes('qsd-step'));
}
// CSS includes both older legacy rules and final overrides; verify final
// comparison/process backgrounds no longer use the diagonal or mint colors.
assert(runtimeCss.lastIndexOf('background:#f9fbfe') > runtimeCss.indexOf('linear-gradient(135deg'));
assert(canvasCss.lastIndexOf('background:#f9fbfe') > canvasCss.indexOf('linear-gradient(135deg'));
assert(src.includes('const displayName = obj.mathTitle ?'));
assert(src.includes('Quarto remains authoritative for numbering'));
for (const id of ['speakerNotesInput','todoList','sourceSnapshot','leftPaneSplitter','rightPaneSplitter'])
 assert(html.includes(`id="${id}"`), `legacy feature ${id} removed`);
console.log('V4.1.5 comparison layouts and math styles round trip; notes/TODOs preserved');
