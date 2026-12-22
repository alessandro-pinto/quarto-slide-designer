const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'media', 'designer.js'), 'utf8');
const start = src.indexOf('  function emptyModel()');
const end = src.indexOf('  function applyPresentationCss()', start);
assert(start >= 0 && end > start);
const implementation = src.slice(start, end);

const FRAGMENT_EFFECTS = ['fade-up','fade-down','fade-left','fade-right','fade-out','fade-in-then-out','fade-in-then-semi-out','grow','shrink','semi-fade-out','strike','highlight-red','highlight-green','highlight-blue'];
let nextId = 1;
let model = null, selectedSlideIndex = 0, selectedObjectId = null, selectedObjectIds = new Set();
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function numberOr(v,f){if(v==null||(typeof v==='string'&&v.trim()===''))return f;const n=Number(v);return Number.isFinite(n)?n:f;}
function normalizeHexColor(value){const v=String(value||'').trim();return /^#[0-9a-f]{6}$/i.test(v)?v:'#333333';}
// eslint-disable-next-line no-eval
eval(implementation);

const input = `## Legacy\n\n::: {.qsd-textbox style="position: absolute; left: 10px; top: 20px; width: 300px; height: 100px; font-size: 24px;"}\n\nNo opacity authored.\n\n:::\n\n::: {.card style="position: absolute; left: 20px; top: 160px; width: 300px; height: 120px; font-size: 22px; opacity: 0;"}\n\nExplicit zero.\n\n:::\n\n::: {.qsd-textbox style="position: absolute; left: 20px; top: 300px; width: 300px; height: 100px; font-size: 24px; opacity: 0.25;"}\n\nTwenty five.\n\n:::\n\n::: {.qsd-textbox style="position: absolute; left: 20px; top: 420px; width: 300px; height: 100px; font-size: 24px; opacity: 1;"}\n\nExplicit one hundred.\n\n:::\n`;
const doc = parseDocument(input);
assert.deepStrictEqual(doc.slides[0].objects.map(o => o.opacity), [100,0,25,100]);
assert.deepStrictEqual(doc.slides[0].objects.map(o => o.opacityExplicit), [false,true,true,true]);
const output = serializeDocument(doc);
const firstBlock = output.slice(output.indexOf('.qsd-textbox'), output.indexOf(':::', output.indexOf('.qsd-textbox') + 5));
assert(!/opacity\s*:/.test(firstBlock), 'legacy missing opacity must not be invented');
assert(output.includes('opacity: 0;'), 'explicit zero must survive');
assert(output.includes('opacity: 0.25;'), 'explicit 25% must survive');
assert(output.includes('opacity: 1;'), 'explicit 100% must survive');
console.log('actual legacy opacity open→serialize round-trip passed');
