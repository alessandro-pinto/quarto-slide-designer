'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const designer=fs.readFileSync(path.join(root,'media/designer.js'),'utf8');
const designCss=fs.readFileSync(path.join(root,'media/designer.css'),'utf8');
const runtimeCss=fs.readFileSync(path.join(root,'runtime/qsd.css'),'utf8');
const cellScript=fs.readFileSync(path.join(root,'media/cells.js'),'utf8');
const cellCss=fs.readFileSync(path.join(root,'media/cells.css'),'utf8');
const host=fs.readFileSync(path.join(root,'extension.js'),'utf8');
const pkg=require('../package.json');
const {parseCells,updateCellProperties}=require('../composerCells');
assert.ok(pkg.version.localeCompare('1.3.7',undefined,{numeric:true})>=0);
const runtimeVersion=host.match(/QSD_RUNTIME_VERSION = '([\d.]+)'/)[1];
assert.ok(runtimeVersion.localeCompare('4.1.2',undefined,{numeric:true})>=0);
const start=designer.indexOf('  const BUILTIN_PALETTE = [');
const end=designer.indexOf('  const MATH_BLOCK_TYPES = {',start);
assert(start>0&&end>start);
const builtins=new Function(`${designer.slice(start,end)};return BUILTIN_PALETTE;`)();
assert(builtins.length>=12);
for(const name of ['red','dark-red','blue','dark-blue','teal','green','orange','gold','purple','gray','dark-gray','black','light-blue','light-green']){
  const choice=builtins.find(c=>c.className==='qsd-color-'+name);
  assert(choice,`lost built-in ${name}`);
  assert.match(choice.hex,/^#[0-9a-f]{6}$/i);
  for(const css of [designCss,runtimeCss]){
    assert(css.includes(`:where(.qsd-color-${name})`),`missing template-independent CSS for ${name}`);
    assert(css.toLowerCase().includes(choice.hex.toLowerCase()),`palette mismatch for ${name}`);
  }
}
const extract=designer.slice(designer.indexOf('  function updateTemplatePalette()'),designer.indexOf('  function populatePaletteSelect(',designer.indexOf('  function updateTemplatePalette()')));
function simulatePalette(previewCss){
  const options=[];
  const select={value:'',set innerHTML(_){options.length=0;},appendChild(node){options.push(node);}};
  const document={createElement(){return {value:'',textContent:'',style:{}};}};
  const classHex=new Map([...builtins.map(c=>[c.className,c.hex]),['qsd-color-custom-violet','#8241cc']]);
  const fn=new Function('BUILTIN_PALETTE','previewCss','els','document','colorProbe','renderCanvas','renderProperties',`let templateColors=[];${extract}\nupdateTemplatePalette();return {templateColors,optionsCount:els.textPaletteInput.optionsCount};`);
  const result=fn(builtins,previewCss,{textPaletteInput:select},document,(name)=>classHex.get(name)||'',()=>{},()=>{});
  return {colors:result.templateColors,options};
}
const withoutCss=simulatePalette('');
assert.equal(withoutCss.colors.length,builtins.length,'card palette must work without custom.css');
assert(withoutCss.options.some(opt=>opt.value==='qsd-color-blue'));
assert(withoutCss.options.some(opt=>opt.value==='custom'));
const withCss=simulatePalette('.qsd-color-custom-violet { color: #8241cc }');
assert.equal(withCss.colors.length,builtins.length+1,'template-specific colors should augment, not replace QSD colors');
assert(withCss.colors.some(c=>c.className==='qsd-color-custom-violet'));
assert.match(cellScript,/cardPresetColors/);
assert.match(cellScript,/'--qsd-card-heading-color','Card heading color'/);
assert.match(cellCss,/card-preset-picker/);
const qmd=`# Section\n\n## Cards\n\n::: {.card data-qsd-id="obj-1" style="position: absolute; left: 100px; top: 150px; width: 350px; height: 210px;"}\n\n[My Card]{.card-heading}\n\nSome body content\n\n:::\n`;
const card=parseCells(qmd).cells.find(c=>c.kind==='card');
assert(card);
const changes={style:{'background-color':'#e8f2fe','--qsd-card-heading-color':'#1f4e79'}};
const updated=updateCellProperties(qmd,card,changes);
assert.match(updated.source,/background-color: #e8f2fe;/);
assert.match(updated.source,/--qsd-card-heading-color: #1f4e79;/);
assert(updated.source.includes('[My Card]{.card-heading}'));
assert(updated.source.includes('Some body content'));
assert.equal(parseCells(updated.source).cells.find(c=>c.kind==='card').style['--qsd-card-heading-color'],'#1f4e79');
// The selected colors are literal CSS and work without any named CSS classes.
console.log('V4.3.7 card palette restoration, theme-free colors, optional template expansion and Cell Editor roundtrip passed');
