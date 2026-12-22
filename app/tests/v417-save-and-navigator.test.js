'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const host = fs.readFileSync(path.join(__dirname,'../extension.js'),'utf8');
const editor = fs.readFileSync(path.join(__dirname,'../media/designer.js'),'utf8');
const css = fs.readFileSync(path.join(__dirname,'../media/designer.css'),'utf8');

const {createDesignerWriter} = require('../documentSync');
const messages=[];
let disk='## Old\n';
let saveCount=0;
let applyCount=0;
const document = {
  uri:{scheme:'file', toString:()=> 'file:///talk.qmd'},version:3,
  getText() {return this._text}, _text:disk,
  positionAt(x){return x},
  async save(){saveCount++;disk=this._text;return true;}
};
const vscode = {
  Range: class {constructor(a,b){this.start=a;this.end=b;}},
  WorkspaceEdit: class { constructor(){this.changes=[];} replace(uri,range,source){this.changes.push({range,source});}},
  workspace:{
    async applyEdit(edit){applyCount++;for(const c of edit.changes.sort((a,b)=>b.range.start-a.range.start))document._text=document._text.slice(0,c.range.start)+c.source+document._text.slice(c.range.end);document.version++;return true;},
    fs:{async readFile(){return Buffer.from(disk)}}
  }
};
const writer = createDesignerWriter(vscode,document,msg=>messages.push(msg));
(async()=>{
  await writer.submit({source:'## New\n',baseVersion:3,requestId:101});
  assert.equal(disk,'## New\n','disk bytes changed, not just VS Code buffer');
  assert.equal(saveCount,1);
  assert.equal(messages.at(-1).type,'sourceAck');
  assert.equal(messages.at(-1).diskSaved,true);
  assert.equal(messages.at(-1).version,4);

  // A newer external edit may never be overwritten by the designer.
  const prevWrites=applyCount;
  await writer.submit({source:'## Stale draft\n',baseVersion:3,requestId:102});
  assert.equal(messages.at(-1).type,'sourceConflict');
  assert.equal(disk,'## New\n');
  assert.equal(applyCount,prevWrites);

  // Buffer update without successful disk save must never be acknowledged.
  document.save=async()=>false;
  await writer.submit({source:'## Not saved\n',baseVersion:4,requestId:103});
  assert.equal(disk,'## New\n');
  assert.equal(messages.at(-1).type,'sourceWriteFailed');
  assert.equal(messages.at(-1).requestId,103);
  assert.equal(messages.at(-1).applied,true);
  assert.match(messages.at(-1).error,/did not save/);

  // Recovery bypasses source conflict; always writes separate file.
  assert.match(host,/case 'saveDraftAs'/);
  assert.match(host,/target\.toString\(\) === document\.uri\.toString\(\)/);
  assert.match(host,/Recovery file did not verify correctly/);
  assert.match(host,/id="saveNowBtn"/);
  assert.match(host,/id="saveDraftAsBtn"/);
  assert.match(editor,/sourceConflict = true;\s*draftSaveError = 'Previous unsaved draft restored/);
  assert.match(editor,/event\.metaKey \|\| event\.ctrlKey/);
  assert.match(editor,/\.\.\.\(vscode.getState\(\) \|\| \{\}\)/, 'persistent recovery draft survives pane preference changes');
  assert.match(editor,/function refreshCurrentSlideThumbnail\(/);
  assert.match(editor,/const previousScrollTop = els\.slideList\.scrollTop/);
  assert.match(editor,/els\.slideList\.scrollTop = previousScrollTop/);
  assert.match(editor,/Math\.max\(620, available \* 0\.58\)/);
  assert.match(css,/#saveIndicator\[data-status="failed"\]/);
  for (const feature of ['speakerNotesInput','slideCommentInput','sourceDrawerToggle','addDrawioBtn','insertCitationObjectBtn','addMathBlockBtn','addCardBtn']) {
    assert.ok(host.includes(`id="${feature}"`),`Retained ${feature}`);
  }
  console.log('V4.1.7 disk-verified writes, stale-edit protection, recovery controls, thumbnail stability, wide navigator passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
