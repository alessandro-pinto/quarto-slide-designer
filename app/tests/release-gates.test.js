const assert = require('assert');
const fs = require('fs');
const path = require('path');
const designer = fs.readFileSync(path.join(__dirname, '..', 'media', 'designer.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'media', 'designer.css'), 'utf8');
const extension = fs.readFileSync(path.join(__dirname, '..', 'extension.js'), 'utf8');

assert(designer.includes('openContentEditor'), 'large content editor missing');
assert(designer.includes('bodyFontSize'), 'slide body font-size support missing');
assert(designer.includes('selectedSlideIndex > 0'), 'cross-section slide movement missing');
assert(css.includes('--qsd-code-font-size, .55em'), 'code-object 0.55 multiplier missing');
assert(extension.includes("spawn('dot', ['-Tsvg']"), 'Graphviz SVG preview missing');
assert(designer.includes("typeof active.blur === 'function'"), 'selection/property refresh guard missing');
assert(extension.includes('contentEditorPane'), 'content editor UI missing');
console.log('V3.9 release gates passed');

// V3.9.2: double-click/content-editor interaction must survive canvas rerenders.
assert(designer.includes('isObjectDoubleActivation'), 'model-level double activation tracker missing');
assert(designer.includes('activateObjectContent'), 'content activation helper missing');
assert(designer.includes('DOUBLE_ACTIVATION_MS'), 'double activation timing constant missing');
