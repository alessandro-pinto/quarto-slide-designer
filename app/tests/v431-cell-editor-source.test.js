'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {parseCells,replaceCellContent,updateStyle,updateCellProperties}=require('../composerCells');
const CRLF='\r\n';
const src=[
  '---','title: Controller architecture','---','','## Controller logic {data-background-color="#eef1f4"}',
  '','::: {.qsd-textbox .fragment style="position: absolute; left: 420px; top: 100px; width: 440px; height: 120px; font-size: 24px; opacity: 1;" data-qsd-id="obj-374" fragment-index="2"}',
  '[Controlling environment: $In(a)$]{.qsd-color-dark-red}','','- Sends commands to $a$','- Receives observations from $a$',
  ':::','','::: {.qsd-textbox data-qsd-id="obj-375" style="left: 422px; top: 540px; width: 460px; font-size: 24px;"}',
  '[Controlled environment: $Out(a)$]{.qsd-color-dark-red}','','- Receives commands from $a$',
  ':::','','::: {.qsd-arrow .fragment data-qsd-id="obj-377" data-x1="362" data-y1="382" data-x2="458" data-y2="381" data-stroke-color="#ff0000"}',
  ':::','','::: {.card style="position: absolute; left: 110px; top: 140px;"}',
  '[Safety goal]{.card-heading}','','Claim and evidence',':::','',
  '::: {.callout-note .fragment title="SA protocol" style="width: 245px; font-size: 22px;"}',
  'Reads **input** observations.', ':::','',
  '::: {.notes}','Talk about the controller.',':::','','<!-- QSD-COMMENT','Add citation later','-->',
  '','## Next slide','',':::: {.columns}','::: {.column width="50%"}','A',':::','::: {.column width="50%"}','B',':::','::::',''
].join(CRLF);
const parsed=parseCells(src);
assert.deepEqual(parsed.slides.map(s=>s.title),['Controller logic','Next slide']);
assert(parsed.cells.some(c=>c.kind==='textbox'&&c.content.includes('Controlling environment')));
assert(parsed.cells.some(c=>c.kind==='arrow'&&c.readOnly));
assert(parsed.cells.some(c=>c.kind==='card'&&c.title==='Safety goal'&&c.content==='Claim and evidence'));
assert(parsed.cells.some(c=>c.kind==='notes'));
assert(parsed.cells.some(c=>c.kind==='todo'&&c.content==='Add citation later'));
assert(parsed.cells.some(c=>c.kind==='callout'&&c.title==='SA protocol'));
assert(parsed.cells.some(c=>c.kind==='columns'));
const textbox=parsed.cells.find(c=>c.kind==='textbox');
assert.match(textbox.header,/font-size: 24px/);
const changed=replaceCellContent(src,textbox,'Updated source with $a$ and **bold**');
assert.equal(changed.source.slice(0,changed.start),src.slice(0,changed.start));
assert.equal(changed.source.slice(changed.start+changed.replacement.length),src.slice(changed.end));
assert.match(changed.source,/font-size: 24px/);
assert.match(changed.source,/data-qsd-id="obj-377"/);
assert.match(changed.source,/Add citation later/);
assert.match(changed.source,/\r\n:::\r\n/);
const prop=updateCellProperties(src,textbox,{style:{'font-size':'31px',left:'320px'},'fragment-index':'7'});
assert.match(prop.replacement,/font-size: 31px/);
assert.match(prop.replacement,/left: 320px/);
assert.match(prop.replacement,/fragment-index="7"/);
assert.match(prop.replacement,/data-qsd-id="obj-374"/);
assert(prop.source.includes('data-qsd-id="obj-377"'));
assert.equal(prop.source.slice(prop.start+prop.replacement.length),src.slice(prop.end));
assert.match(updateStyle('## A',{'font-size':'30px'}),/\{style="font-size: 30px;"\}/);
const heading=parsed.cells.find(c=>c.kind==='heading');
assert.match(updateCellProperties(src,heading,{'data-visibility':'hidden'}).replacement,/data-visibility="hidden"/);
assert.throws(()=>updateCellProperties(src,textbox,{rawHeader:'::: {.card}\n## injection'}),/single valid/);
assert.throws(()=>replaceCellContent(src,textbox,42),/Invalid/);
assert.throws(()=>updateStyle(textbox.header,{'font-size':'\" onmouseover=alert(1)'}),/Invalid/);
const host=fs.readFileSync(path.join(__dirname,'../composerCellEditor.js'),'utf8');
assert.match(host,/workspace\.applyEdit/);assert.match(host,/onDidChangeTextDocument/);
assert.match(host,/attachOverviewSession/);assert.match(host,/onNavigate/);
const manifest=require('../package.json');assert.ok(manifest.version.localeCompare('1.3.7',undefined,{numeric:true})>=0);
assert(manifest.contributes.customEditors.some(e=>e.viewType==='quartoSlideDesigner.v3.cells'));
assert(manifest.contributes.commands.some(e=>e.command==='quartoSlideDesigner.v3.cells'));
console.log('V4.3.1 source preserving cell model, properties, and embedded overview passed');
