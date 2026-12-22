const assert = require('assert');
const fs = require('fs');
const path = require('path');
const js = fs.readFileSync(path.join(__dirname,'../media/designer.js'),'utf8');
const ext = fs.readFileSync(path.join(__dirname,'../extension.js'),'utf8');
const css = fs.readFileSync(path.join(__dirname,'../media/designer.css'),'utf8');

// Frozen complete baseline DOM ID list: no existing controls can disappear.
const fullBaselineIds = require('./v313-dom-ids.json');
for (const id of fullBaselineIds) assert(ext.includes(`id="${id}"`), `V3.13 UI ID removed: ${id}`);
// Saved baseline controls (V3.13.0): these must all remain available in V4.
const requiredUi = [
  'slidesTabBtn','todosTabBtn','todoCountBadge','todoSummary','todoList','slideCommentInput',
  'propertiesTabBtn','drawTabBtn','notesTabBtn','speakerNotesInput',
  'contentEditorPane','contentEditorTextarea','normalContentInput','sourceBtn','sourceSnapshot',
  'importSlideBtn','visibilityBtn','moveSlideUpBtn','moveSlideDownBtn','duplicateSlideBtn','deleteSlideBtn',
  'renderBtn','previewBtn','runtimeBtn','addSlideBtn','addSectionBtn',
  'addDotBtn','addMermaidBtn','editTableBtn','insertTableFlowBtn',
  'gridToggle','snapToggle','leftPaneToggle','rightPaneToggle'
];
for (const id of requiredUi) {
  assert(ext.includes(`id="${id}"`), `V3.13 control removed: ${id}`);
  assert(js.includes(`'${id}'`) || js.includes(`els.${id}`), `V3.13 control unbound: ${id}`);
}
for (const feature of [
  'importSlideAssets','pasteSlideClipboard','copySlideClipboard',
  'sourceConflict','sourceAck','baseVersion',
  'renderMarkdownTable','editTableGrid','requestDotPreviews',
  'slide.comment','slide.notes','slideVisibility', 'FRAGMENT_EFFECTS'
]) assert(js.includes(feature) || ext.includes(feature), `Existing feature missing: ${feature}`);
assert(js.includes('function renderSlideList()'));
assert(js.includes('function navigatorButton('));
assert(js.includes('function moveSlideByDrop('));
assert(css.includes('.thumb-actions'));
console.log(`V4 UI feature parity passed: ${fullBaselineIds.length} existing controls, ${14} services`);
