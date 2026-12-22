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
eval(implementation);
const qmd = `## Making the case\n\n::: {.columns}\n::: {.column width="45%"}\n::: {.callout-note icon="false"}\n\n## Assurance from a variety of considerations\n\n- A\n- B\n:::\n:::\n::: {.column width="55%"}\ntext\n:::\n:::\n\n## Next real slide\n\nBody`;
const doc = parseDocument(qmd);
assert.strictEqual(doc.slides.length, 2, 'nested callout ## heading must not create a slide');
assert.strictEqual(doc.slides[0].title, 'Making the case');
assert(doc.slides[0].flowContent.includes('## Assurance from a variety of considerations'));
assert.strictEqual(doc.slides[1].title, 'Next real slide');
console.log('nested fenced-div headings no longer split slides');
