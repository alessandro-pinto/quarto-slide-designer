'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(path.join(root,'media/designer.js'),'utf8');
const html = fs.readFileSync(path.join(root,'extension.js'),'utf8');
const css = fs.readFileSync(path.join(root,'runtime/qsd.css'),'utf8');
const start = src.indexOf('  function emptyModel()');
const end = src.indexOf('  function applyPresentationCss()',start);
const registryStart = src.indexOf('  const CARD_TEMPLATES');
const registryEnd = src.indexOf('  const FRAGMENT_EFFECTS', registryStart);
const uniqueStart = src.indexOf('  function mathLabelInUse(');
const uniqueEnd = src.indexOf('  function addObject(', uniqueStart);
assert(start > 0 && end > start && registryStart > 0 && registryEnd > registryStart && uniqueStart > 0 && uniqueEnd > uniqueStart);
const lib = new Function(`
  const FRAGMENT_EFFECTS = ['fade-up','fade-down','fade-left','fade-right','grow','fade-out'];
  let nextId = 1, model = null;
  const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
  const numberOr=(x,d)=>x==null || x === '' ? d : Number.isFinite(Number(x)) ? Number(x) : d;
  const normalizeHexColor=x=>x;
  ${src.slice(registryStart,registryEnd)}
  ${src.slice(start,end)}
  ${src.slice(uniqueStart,uniqueEnd)}
  return {parseDocument,serializeDocument,serializeObject, parseObject, mathKindFromLabel, uniqueMathLabel, setModel:x=>{model=x}, CARD_TEMPLATES,MATH_BLOCK_TYPES};
`)();

assert.equal(lib.CARD_TEMPLATES.length,8);
assert.deepEqual(Object.keys(lib.MATH_BLOCK_TYPES),['theorem','lemma','proposition','corollary','definition','conjecture','example','exercise','remark','solution','proof']);

const qmd = `---
title: Assurance Talk
format: revealjs
---

# Introduction

<!-- QSD-COMMENT
Review timing.
-->

::: {.notes}
Say the main objective.
:::

## Safety theorem

Ordinary **flow** Markdown.

::: {#def-existing}
## Existing Definition

This block must stay in normal flow.
:::

:::: {.qsd-mathblock .fit-text style="position: absolute; left: 200px; top: 180px; width: 680px; height: 270px; font-size: 24px;" data-qsd-id="obj-8"}

::: {#thm-safe-states}
## Safety Preservation

If $s_0 \\in S$ and $S$ is invariant, then $s_t \\in S$ for every $t$.
:::

::::

:::: {.qsd-mathblock style="position: absolute; left: 225px; top: 490px; width: 580px; height: 140px; font-size: 20px;" data-qsd-id="obj-9"}

::: {.proof}
By induction.
:::

::::

::: {.card style="position: absolute; left: 50px; top: 400px; width: 340px; height: 180px; font-size: 20px;" data-qsd-card-template="metric" data-qsd-id="obj-10"}

[2.4×]{.card-heading}

**Faster** than baseline.

:::

::: {.notes}
Mention that the theorem uses a native Quarto ID and proof is unnumbered.
:::
`;
const parsed=lib.parseDocument(qmd);
lib.setModel(parsed);
assert.equal(parsed.slides.length,2,'nested theorem title split a slide');
assert.equal(parsed.slides[0].comment,'Review timing.');
assert.equal(parsed.slides[0].notes,'Say the main objective.');
assert.equal(parsed.slides[1].objects.length,3);
assert.equal(parsed.slides[1].objects[0].type,'mathblock');
assert.equal(parsed.slides[1].objects[0].mathKind,'theorem');
assert.equal(parsed.slides[1].objects[0].mathTitle,'Safety Preservation');
assert.equal(parsed.slides[1].objects[0].mathLabel,'thm-safe-states');
assert(parsed.slides[1].objects[0].content.includes('$s_0'));
assert.equal(parsed.slides[1].objects[1].mathKind,'proof');
assert.equal(parsed.slides[1].objects[1].mathLabel,'');
assert.equal(parsed.slides[1].objects[2].cardTemplate,'metric');
assert(parsed.slides[1].flowContent.includes('#def-existing'),'ordinary native theorem was swallowed or altered');
assert(parsed.slides[1].notes.includes('native Quarto ID'));
const output=lib.serializeDocument(parsed);
assert(output.includes(':::: {.qsd-mathblock .fit-text'));
assert(output.includes('::: {#thm-safe-states}'));
assert(output.includes('::: {.proof}'));
assert(output.includes('data-qsd-card-template="metric"'));
assert(output.includes('::: {#def-existing}'));
const roundtrip=lib.parseDocument(output);
assert.equal(roundtrip.slides.length,2);
assert.deepEqual(roundtrip.slides.map(s=>s.notes),parsed.slides.map(s=>s.notes));
assert.deepEqual(roundtrip.slides.map(s=>s.comment),parsed.slides.map(s=>s.comment));
assert.deepEqual(roundtrip.slides[1].objects.map(o=>[o.type,o.mathKind||'',o.mathLabel||'',o.cardTemplate||'']),parsed.slides[1].objects.map(o=>[o.type,o.mathKind||'',o.mathLabel||'',o.cardTemplate||'']));
assert.equal(lib.uniqueMathLabel('theorem','Safety Preservation'),'thm-safety-preservation');
assert.equal(lib.uniqueMathLabel('definition','existing'),'def-existing-2','native flow IDs must be protected');
assert.equal(lib.uniqueMathLabel('theorem','safe-states'),'thm-safe-states-2','existing positioned IDs must be protected');
const qmdMath = lib.serializeObject({...parsed.slides[1].objects[0], mathKind:'definition',mathLabel:'def-safety',mathTitle:'Safe Set'});
assert(qmdMath.includes('::: {#def-safety}'));
assert(qmdMath.includes('## Safe Set'));
const qmdProof = lib.serializeObject({...parsed.slides[1].objects[1],mathKind:'proof',mathLabel:''});
assert(qmdProof.includes('::: {.proof}'));
assert(!qmdProof.includes('#proof-'));
assert(html.includes('id="addMathBlockBtn"') && html.includes('id="galleryOverlay"') && html.includes('id="mathLabelInput"'));
assert(css.includes('data-qsd-card-template="metric"') && css.includes('.qsd-mathblock'));
console.log('V4.1 cards and mathematical blocks: native Quarto round-trip, labels, notes, TODOs and UI controls passed');
