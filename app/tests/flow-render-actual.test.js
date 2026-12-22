const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'media', 'designer.js'), 'utf8');
const start = src.indexOf('  function renderFlowMarkdown(markdown) {');
const end = src.indexOf('  function markdownIndentWidth(prefix) {', start);
assert(start >= 0 && end > start);
const implementation = src.slice(start, end);

const FRAGMENT_EFFECTS = ['fade-up','fade-down','fade-left','fade-right','fade-out'];
const dotPreviewState = new Map();
const dotSourceByKey = new Map();
const vscode = { postMessage(){} };
const document = { querySelectorAll(){ return []; } };
const CSS = { escape:s=>s };
function escapeHtml(text){return String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function escapeAttr(text){return escapeHtml(text);}
function attrValue(attrs,name){const q=String(attrs).match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`)); if(q)return q[1]; const b=String(attrs).match(new RegExp(`${name}\\s*=\\s*([^\\s}]+)`)); return b?b[1]:'';}
function classNamesFromAttrs(attrs){const without=String(attrs||'').replace(/\b[A-Za-z0-9_-]+\s*=\s*"[^"]*"/g,' '); return [...without.matchAll(/(?:^|\s)\.([A-Za-z_][A-Za-z0-9_-]*)/g)].map(m=>m[1]);}
function normalizeWidth(w){if(!w)return'50%'; if(/^\d+(?:\.\d+)?%$/.test(w))return w; const n=Number(w); return Number.isFinite(n)?`${n*100}%`:'50%';}
function inlineMarkdown(t){return escapeHtml(t);}
function calloutIcon(){return 'i';}
function highlightCode(c){return escapeHtml(c);}
function renderMarkdownLite(md){const t=String(md||'').trim(); return t?`<p>${escapeHtml(t)}</p>`:'';}
// eslint-disable-next-line no-eval
eval(implementation);

const sample = `::: {.columns}\n::: {.column width="45%"}\n\n::: {.callout-note icon="false"}\n\n## Assurance from a variety of considerations\n\n- One\n- Two\n:::\n:::\n\n::: {.column width="55%"}\n\`\`\`{dot}\ndigraph G { A -> B; }\n\`\`\`\n:::\n:::\n\n::: {.fragment}\nFinal message\n:::`;
const html = renderFlowMarkdown(sample);
assert(html.includes('class="md-columns"'));
assert.strictEqual((html.match(/class="md-column"/g)||[]).length,2);
assert(html.includes('flow-callout callout-note'));
assert(html.includes('Assurance from a variety of considerations'));
assert(html.includes('class="dot-preview"'));
assert(html.includes('flow-fragment'));
assert(dotSourceByKey.size === 1);
console.log('actual flow renderer sample passed');
