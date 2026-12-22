'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'extension.js'),'utf8');
const js=fs.readFileSync(path.join(root,'media/designer.js'),'utf8');
const css=fs.readFileSync(path.join(root,'media/designer.css'),'utf8');

// The slide-only fields must be grouped and excluded from object selection.
const slideStart=html.indexOf('<section id="slidePropertiesSection"');
const slideEnd=html.indexOf('</section>',slideStart);
assert(slideStart>0 && slideEnd>slideStart);
for(const id of ['slideTypeInput','slideTitleInput','slideCommentInput']){
 assert(html.indexOf(`id="${id}"`,slideStart)<slideEnd,`${id} outside slide-only section`);
}
assert(js.includes("els.slidePropertiesSection.classList.toggle('hidden', count !== 0)"));
assert(js.includes("clearSelection(); // Reclicking the active slide"));
assert(js.includes("setRightPaneMode('properties');\n    renderAll();"));
// No extra interaction is required to edit either slide body or object content.
assert(/<textarea id="normalContentInput" class="inline-markdown-editor"/.test(html));
assert(/<textarea id="contentInput" class="inline-markdown-editor"/.test(html));
for(const id of ['editStageContentBtn','editNormalContentBtn','editObjectContentBtn'])
 assert(new RegExp(`id="${id}"[^>]*class="[^"]*hidden`).test(html)||new RegExp(`id="${id}" class="[^"]*hidden`).test(html),`${id} not hidden`);
assert(js.includes('field.scrollIntoView({block: \'nearest\'})'));
assert(css.includes('.inline-markdown-editor {'));

// Test the native Markdown color markup creation without a browser dependency.
const start=js.indexOf('  function applyTextColorRange(');
const end=js.indexOf('  function activeMarkdownField()',start);
assert(start>0&&end>start);
const func=new Function('els','normalizeHexColor',`${js.slice(start,end)}\nreturn applyTextColorRange;`)({textColorInput:{value:'#112233'}},x=>x);
function mockTextarea(value){return {
 value,selectionStart:0,selectionEnd:0,events:[],
 setRangeText(replacement,start,end){this.value=this.value.slice(0,start)+replacement+this.value.slice(end)},
 dispatchEvent(event){this.events.push(event.type)},focus(){this.focused=true}
}}
const ta=mockTextarea('safe systems');
assert.equal(func(ta,0,4,'','#ff0000'),true);
assert.equal(ta.value,'[safe]{style="color: #ff0000;"} systems');
assert.deepEqual(ta.events,['input']);
const tb=mockTextarea('strong proof');
assert.equal(func(tb,7,12,'qsd-color-blue','#000000'),true);
assert.equal(tb.value,'strong [proof]{.qsd-color-blue}');
assert.equal(func(tb,4,4,'','#000000'),false);
assert(html.includes('id="textColorContextMenu"'));
assert(js.includes("textarea.addEventListener('contextmenu', event => openTextColorMenu(event, textarea))"));
assert(js.includes("const start = textarea.selectionStart, end = textarea.selectionEnd;"));
assert(html.includes('<details id="textColorTools"'));
// Critical legacy capabilities remain.
for(const id of ['speakerNotesInput','todosTabContent','todoList','sourceSnapshot','leftPaneSplitter','rightPaneSplitter','addMathBlockBtn','addCardBtn']) assert(html.includes(`id="${id}"`));
console.log('V4.1.1 inline content, slide-only properties, right-click color markup, fallback, and parity passed');
