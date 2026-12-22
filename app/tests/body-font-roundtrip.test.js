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
let doc=parseDocument('## Title {.smaller}\n\nText\n');
assert.strictEqual(doc.slides[0].bodyFontSize,null);
doc.slides[0].bodyFontSize=24;
let out=serializeDocument(doc);
assert(out.startsWith('## Title {.smaller style="font-size: 24px;"}'));
doc=parseDocument(out);
assert.strictEqual(doc.slides[0].bodyFontSize,24);
doc.slides[0].bodyFontSize=null;
out=serializeDocument(doc);
assert(out.startsWith('## Title {.smaller}'));
console.log('slide body font-size heading attribute round-trip passed');
