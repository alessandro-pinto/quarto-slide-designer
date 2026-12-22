const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src=fs.readFileSync(path.join(__dirname,'../media/designer.js'),'utf8');
const start=src.indexOf('  function moveSlideByDrop(');
const end=src.indexOf('  function renderSlideList()',start);
assert(start>0 && end>start);
let model,selectedSlideIndex, renderCount=0, syncCount=0;
const collapsedSections=new Set();
function sectionBoundsAt(index){if(model.slides[index]?.level!==1)return null;let end=index+1;while(end<model.slides.length&&model.slides[end].level!==1)end++;return{start:index,end};}
function clearSelection(){}
function renderAll(){renderCount++}
function syncNow(){syncCount++}
eval(src.slice(start,end));
const a={level:1,title:'A',notes:'Speak A',comment:'TODO A'}, x={level:2,title:'X',notes:'Speak X',comment:'TODO X'}, b={level:1,title:'B'}, y={level:2,title:'Y'},c={level:1,title:'C'}, z={level:2,title:'Z'};
model={slides:[a,x,b,y,c,z]}; selectedSlideIndex=0;
moveSlideByDrop(0,4);
assert.deepStrictEqual(model.slides.map(s=>s.title),['B','Y','C','Z','A','X']);
assert.strictEqual(model.slides[4].notes,'Speak A');
assert.strictEqual(model.slides[5].comment,'TODO X');
assert.strictEqual(selectedSlideIndex,4);
// Move a normal slide across a section boundary.
moveSlideByDrop(5,0);
assert.deepStrictEqual(model.slides.map(s=>s.title),['X','B','Y','C','Z','A']);
assert.strictEqual(model.slides[0].notes,'Speak X');
assert.strictEqual(syncCount,2);
console.log('V4 section-block and normal-slide drag reordering retains TODOs and notes');
