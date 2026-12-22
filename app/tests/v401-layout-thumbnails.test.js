const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ext = fs.readFileSync(path.join(__dirname,'../extension.js'),'utf8');
const js = fs.readFileSync(path.join(__dirname,'../media/designer.js'),'utf8');
const css = fs.readFileSync(path.join(__dirname,'../media/designer.css'),'utf8');

// Non-destructive UI update: controls remain bound, but are centralized on each card.
for (const id of ['importSlideBtn','moveSlideUpBtn','moveSlideDownBtn','duplicateSlideBtn','deleteSlideBtn','visibilityBtn']) {
  assert(ext.includes(`id="${id}"`),`Removed existing control: ${id}`);
}
assert(ext.includes('↧ Import Slides'), 'Import Slides is missing at top');
assert(css.includes('.slide-action-bar > button:not(#importSlideBtn) {display:none;}'), 'Redundant header actions still visible');
assert(js.includes('actions.appendChild(navigatorButton(\'trash\''), 'Per-slide delete missing');
assert(js.includes('actions.appendChild(navigatorButton(\'copy\''), 'Per-slide duplicate missing');

// Resizable/persisted width splitters with keyboard support.
for(const id of ['leftPaneSplitter','rightPaneSplitter']) {
 assert(ext.includes(`id="${id}"`), `${id} missing`);
 assert(js.includes(`els.${id}`), `${id} not wired`);
}
assert(js.includes('function initPaneSplitters()'), 'Resizing logic missing');
assert(js.includes('handle.setPointerCapture(event.pointerId)'), 'Pointer drag capture missing');
assert(js.includes('leftPaneWidth,') && js.includes('rightPaneWidth,'), 'Panel widths not persisted');
assert(css.includes('grid-template-columns: var(--sidebar-width) 6px minmax(300px, 1fr) 6px var(--properties-width)'), 'Grid splitter columns missing');

// Thumbnails are full slide surfaces, not independently sized text labels.
assert(js.includes('function createSlideThumbnailSurface(slide)'), 'No native-size thumbnail');
assert(js.includes('renderFlowMarkdown(slide.flowContent)'), 'Thumbnails do not reuse Markdown renderer');
assert(js.includes('createThumbnailObject(obj)'), 'Positioned objects missing in thumbnail');
assert(js.includes('surface.style.transform = `scale(${available / CANVAS_W})`'), 'Uniform thumbnail scaling missing');
assert(css.includes('.thumb-slide-surface.slide-canvas'), 'Thumbnail surface not styled');
assert(js.includes("if ((slide.notes || '').trim())"), 'Speaker note badges regressed');
assert(js.includes("if ((slide.comment || '').trim())"), 'TODO badges regressed');
console.log('V4.0.1 resizable panels and uniformly scaled previews passed');
