const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'media', 'designer.js'), 'utf8');
const start = src.indexOf('  function emptyModel()');
const end = src.indexOf('  function applyPresentationCss()', start);
const implementation = src.slice(start, end);
const FRAGMENT_EFFECTS=[]; let nextId=1; let model=null,selectedSlideIndex=0,selectedObjectId=null,selectedObjectIds=new Set();
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function numberOr(v,f){if(v==null||(typeof v==='string'&&v.trim()===''))return f;const n=Number(v);return Number.isFinite(n)?n:f;}
function normalizeHexColor(v){return v;}
eval(implementation);

const table = '| Name | Score |\n|:-----|------:|\n| Ada  | 10    |';
const input = `## Tables\n\n::: {.qsd-table style="position: absolute; left: 100px; top: 170px; width: 720px; height: 260px; font-size: 22px;" data-qsd-id="obj-1"}\n\n${table}\n\n:::\n`;
const doc = parseDocument(input);
assert.strictEqual(doc.slides[0].objects.length, 1);
assert.strictEqual(doc.slides[0].objects[0].type, 'table');
assert.strictEqual(doc.slides[0].objects[0].content, table);
const output = serializeDocument(doc);
assert(output.includes('.qsd-table'));
assert(output.includes(table));
const reopened = parseDocument(output);
assert.strictEqual(reopened.slides[0].objects[0].content, table);
console.log('native Markdown table object round-trip passed');
