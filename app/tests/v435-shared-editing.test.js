'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {parseCells}=require('../composerCells');
const {rebaseSource,diffHunks}=require('../sourceRebase');

// The user report: after inserting image #2, image #1 becomes part of one
// generic Markdown body. Every standalone image must remain independently
// editable even for older .qmd files lacking QSD fenced image wrappers.
const original='## Two images\n\n![First](figures/first.png)\n\n![Second](figures/second.svg)\n\nText beneath.\n';
const parsed=parseCells(original);
const images=parsed.cells.filter(c=>c.kind==='image');
assert.equal(images.length,2);
assert.deepEqual(images.map(c=>c.image),['figures/first.png','figures/second.svg']);
assert.ok(parsed.cells.some(c=>c.kind==='markdown'&&c.content.includes('Text beneath.')));
assert.equal(parsed.cells.map(c=>c.raw).filter(x=>x.includes('![First]')).length,1);
assert.equal(parsed.cells.map(c=>c.raw).filter(x=>x.includes('![Second]')).length,1);
const adjacent=parseCells('## Images\n![First](figures/one.svg)\n![Second](figures/two.svg)\n');
assert.equal(adjacent.cells.filter(c=>c.kind==='image').length,2,'no blank line required');
assert.equal(parseCells('## Images\nThis image ![inline](figures/s.svg) stays inline.\n').cells.filter(c=>c.kind==='image').length,0);
// Stable object identity even if another object was inserted before it.
const wrappedA='::: {.qsd-image data-qsd-id="obj-91"}\n\n![First](figures/first.png)\n\n:::\n';
const wrappedB='::: {.qsd-image data-qsd-id="obj-92"}\n\n![Second](figures/second.png)\n\n:::\n';
const c1=parseCells('## Images\n\n'+wrappedA).cells.find(c=>c.id==='obj-91');
const c2=parseCells('## Images\n\n'+wrappedB+'\n'+wrappedA).cells.find(c=>c.id==='obj-91');
assert.equal(c1.key,c2.key);
assert.equal(c1.kind,'image');
assert.equal(c2.kind,'image');

const base='## Introduction\n\nOriginal introduction.\n\n## Results\n\n![Old](figures/old.svg)\n';
const designer='## Introduction\n\nDesigner changed introduction.\n\n## Results\n\n![Old](figures/old.svg)\n';
const cells='## Introduction\n\nOriginal introduction.\n\n## Results\n\n![Old](figures/old.svg)\n\n![New](figures/new.svg)\n';
const merged=rebaseSource(base,designer,cells);
assert.equal(merged.source,'## Introduction\n\nDesigner changed introduction.\n\n## Results\n\n![Old](figures/old.svg)\n\n![New](figures/new.svg)\n');
assert.equal(merged.merged,true);
assert.equal(rebaseSource(base,base,cells).source,cells);
assert.equal(rebaseSource(base,designer,base).source,designer);
assert.equal(rebaseSource(base,designer,designer).source,designer);
assert.throws(()=>rebaseSource(base,designer,designer.replace('Designer changed','Other view changed')),/same source range/);
const crlf='## First\r\n\r\nOld.\r\n\r\n## Second\r\n\r\nData.\r\n';
assert.equal(rebaseSource(crlf,crlf.replace('Old.','New.'),crlf.replace('Data.','Revised.')).source,crlf.replace('Old.','New.').replace('Data.','Revised.'));
// The partial-workspace-edit strategy must reconstruct the target verbatim.
const diffs=diffHunks(base,merged.source);let result=base;
for(const h of [...diffs].reverse())result=result.slice(0,h.start)+h.value+result.slice(h.end);
assert.equal(result,merged.source);
const host=fs.readFileSync(path.join(__dirname,'../extension.js'),'utf8');
const editor=fs.readFileSync(path.join(__dirname,'../media/designer.js'),'utf8');
const cellHost=fs.readFileSync(path.join(__dirname,'../composerCellEditor.js'),'utf8');
const cellClient=fs.readFileSync(path.join(__dirname,'../media/cells.js'),'utf8');
assert.match(host,/createDesignerWriter\(vscode, document/);
assert.match(editor,/baseSource:hostBaseSource/);
assert.match(host,/case 'saveCurrentDocument'/);
assert.match(host,/case 'resolveDesignerConflict'/);
assert.match(host,/id="resolveConflictBtn"/);
assert.match(cellHost,/freeName\(root,'figures','image-cell','svg'\)/);
assert.ok(cellHost.includes('data-qsd-id="${id}"'));
assert.match(cellClient,/pendingOriginal\.set\(c\.key,c\.content\)/);
assert.match(cellHost,/await saveDocument\(vscode,doc\)/);
console.log('V4.3.5 independent image cells, source merging, guarded conflicts, shared save passed');

// Run the exact host write path with a stale Designer base and a newer Cell
// Editor change. It must save both changes, not reject or overwrite either.
const {createDesignerWriter}=require('../documentSync');
(async()=>{
  let disk=cells;
  const doc={uri:{scheme:'file',toString:()=> 'file:///talk.qmd'},version:11,_text:cells,
    getText(){return this._text;},positionAt(v){return v;},async save(){disk=this._text;return true;}};
  const messages=[];
  const mockVscode={
    Range:class{constructor(start,end){this.start=start;this.end=end;}},
    WorkspaceEdit:class{constructor(){this.changes=[];}replace(_uri,range,value){this.changes.push({range,value});}},
    workspace:{
      async applyEdit(edit){for(const x of edit.changes.sort((a,b)=>b.range.start-a.range.start)){
        doc._text=doc._text.slice(0,x.range.start)+x.value+doc._text.slice(x.range.end);
      }doc.version++;return true;},
      fs:{async readFile(){return Buffer.from(disk);}}
    }
  };
  const writer=createDesignerWriter(mockVscode,doc,msg=>messages.push(msg));
  await writer.submit({source:designer,baseVersion:10,requestId:12,baseSource:base});
  assert.equal(disk,merged.source);
  assert.equal(messages.at(-1).type,'sourceAck');
  assert.equal(messages.at(-1).merged,true);
  assert.equal(messages.at(-1).diskSaved,true);
  // A genuine same-cell conflict protects the original without applying.
  doc._text=designer.replace('Designer changed','Another editor changed');
  const before=doc._text;
  await writer.submit({source:designer,baseVersion:11,requestId:13,baseSource:base});
  assert.equal(messages.at(-1).type,'sourceConflict');
  assert.equal(doc._text,before);
  console.log('V4.3.5 host write path merge and same-cell conflict checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
