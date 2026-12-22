const assert = require('assert');
// Mirrors the V3.9 intended semantics: ordinary slides swap with the adjacent
// item, including a # section heading; section headings themselves move blocks.
let model={slides:[
 {level:1,title:'A'}, {level:2,title:'A1'}, {level:2,title:'A2'},
 {level:1,title:'B'}, {level:2,title:'B1'}, {level:2,title:'B2'}
]};
let selectedSlideIndex=4;
function currentSlide(){return model.slides[selectedSlideIndex]||null;}
function sectionBoundsAt(index){if(model.slides[index]?.level!==1)return null;let end=index+1;while(end<model.slides.length&&model.slides[end].level!==1)end++;return{start:index,end};}
function canMoveSlide(direction){const slide=currentSlide();if(!slide)return false;if(slide.level!==1)return direction<0?selectedSlideIndex>0:selectedSlideIndex+1<model.slides.length;if(direction<0){let prev=selectedSlideIndex-1;while(prev>=0&&model.slides[prev].level!==1)prev--;return prev>=0;}const current=sectionBoundsAt(selectedSlideIndex);return !!current&&current.end<model.slides.length&&model.slides[current.end].level===1;}
function moveSlide(direction){if(!canMoveSlide(direction))return;const slide=currentSlide();if(slide.level!==1){const other=selectedSlideIndex+direction;[model.slides[selectedSlideIndex],model.slides[other]]=[model.slides[other],model.slides[selectedSlideIndex]];selectedSlideIndex=other;}}
moveSlide(-1);
assert.deepStrictEqual(model.slides.map(s=>s.title),['A','A1','A2','B1','B','B2']);
assert.strictEqual(selectedSlideIndex,3);
selectedSlideIndex=2; moveSlide(1);
assert.deepStrictEqual(model.slides.map(s=>s.title),['A','A1','B1','A2','B','B2']);
console.log('cross-section ordinary slide movement semantics passed');
