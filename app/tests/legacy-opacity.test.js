const assert = require('assert');

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function attrValue(attrs, name) {
  const quoted = attrs.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`));
  if (quoted) return quoted[1];
  const bare = attrs.match(new RegExp(`${name}\\s*=\\s*([^\\s}]+)`));
  return bare ? bare[1] : '';
}
function styleValue(style, prop) {
  const escaped = String(prop).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = String(style || '').match(new RegExp(`(?:^|;)\\s*${escaped}\\s*:\\s*([^;]+)`, 'i'));
  return m ? m[1].trim() : '';
}
function opacityPercentFromStyle(style, fallback = 100) {
  const token = styleValue(style, 'opacity');
  if (token === '') return fallback;
  const raw = Number(token);
  return Number.isFinite(raw) ? clamp(raw * 100, 0, 100) : fallback;
}
function numberAttr(attrs, name, fallback) {
  const raw = attrValue(attrs, name);
  if (raw == null || String(raw).trim() === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

// Legacy objects with no opacity must render at 100 in memory, but remain
// distinguishable from explicit opacity so serialization does not invent it.
assert.strictEqual(opacityPercentFromStyle('position: absolute; left: 60px;', 100), 100);
assert.strictEqual(styleValue('position: absolute; left: 60px;', 'opacity'), '');
assert.strictEqual(numberAttr('data-x1="220"', 'data-opacity', 100), 100);
assert.strictEqual(attrValue('data-x1="220"', 'data-opacity'), '');

// Every explicit opacity remains valid, including intentional zero.
for (const [css, expected] of [['0',0],['0.25',25],['0.5',50],['1',100]]) {
  assert.strictEqual(opacityPercentFromStyle(`opacity: ${css};`, 100), expected);
  assert.notStrictEqual(styleValue(`opacity: ${css};`, 'opacity'), '');
}
for (const value of [0,25,50,100]) assert.strictEqual(numberAttr(`data-opacity="${value}"`, 'data-opacity', 100), value);

const designerSource = require('fs').readFileSync(require('path').join(__dirname, '..', 'media', 'designer.js'), 'utf8');
assert(!designerSource.includes('recoverAllZeroOpacityRegression'), 'future releases must not bulk-rewrite opacity');
assert(designerSource.includes('opacityExplicit'), 'parser must retain whether opacity was explicitly authored');
assert(designerSource.includes("if (obj.opacityExplicit !== false)"), 'serializer must avoid inventing opacity for legacy objects');
console.log('opacity compatibility tests passed');
