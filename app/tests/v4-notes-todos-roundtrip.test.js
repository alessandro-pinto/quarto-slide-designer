const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname,'../media/designer.js'),'utf8');
const start = src.indexOf('  function emptyModel()');
const end = src.indexOf('  function applyPresentationCss()',start);
assert(start >= 0 && end > start);
const FRAGMENT_EFFECTS = ['fade-up','fade-down','fade-left','fade-right','fade-out','fade-in-then-out','fade-in-then-semi-out','grow','shrink','semi-fade-out','strike','highlight-red','highlight-green','highlight-blue'];
let nextId=1,model=null,selectedSlideIndex=0,selectedObjectId=null,selectedObjectIds=new Set();
function clamp(v,min,max){return Math.max(min,Math.min(max,v));}
function numberOr(v,f){if(v==null||(typeof v==='string'&&v.trim()===''))return f; const n=Number(v);return Number.isFinite(n)?n:f;}
function normalizeHexColor(v){return v;}
eval(src.slice(start,end));
const source=`---
title: Research talk
format: revealjs
---

# Research {.smaller}

<!-- QSD-COMMENT
Check intro timing.
Add diagram on slide 2.
-->

## Initial architecture {data-visibility="hidden"}

Flow paragraph.

::: {.notes}
These are **speaker notes**.
- Explain the assumptions.
- Leave time for questions.
:::

## Proof sketch

<!-- QSD-COMMENT
Replace draft equation.
-->

::: {.notes}
Say this out loud to the audience.
:::
`;
const doc=parseDocument(source);
assert.strictEqual(doc.slides.length,3);
assert(doc.slides[0].comment.includes('Check intro timing'));
assert(doc.slides[1].notes.includes('Explain the assumptions'));
assert(doc.slides[2].comment.includes('Replace draft equation'));
assert(doc.slides[2].notes.includes('Say this out loud'));
const saved=serializeDocument(doc);
const reopened=parseDocument(saved);
assert.deepStrictEqual(reopened.slides.map(s=>s.comment),doc.slides.map(s=>s.comment),'TODO contents changed');
assert.deepStrictEqual(reopened.slides.map(s=>s.notes),doc.slides.map(s=>s.notes),'speaker notes changed');
assert(reopened.slides[1].headingAttrs.includes('data-visibility="hidden"'),'slide visibility lost');
assert(reopened.slides[1].flowContent.includes('Flow paragraph.'),'slide content lost');
console.log('V4 native TODO, speaker note, slide visibility and content round-trip passed');
