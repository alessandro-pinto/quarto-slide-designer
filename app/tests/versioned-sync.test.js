'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createDesignerWriter, queueWrite, saveDocument} = require('../documentSync');

// Exercise the webview's real event handlers, parser, serializer and status
// indicator. Only the canvas layout and painting require a browser.
function designer(initialState = {}) {
  let state = initialState;
  const outgoing = [], elements = {};
  function element() {
    return {
      dataset:{}, style:{setProperty(){}}, classList:{add(){},remove(){},toggle(){}},
      setAttribute(){}, addEventListener(type, fn){this[type]=fn;}
    };
  }
  const window = element(), document = element();
  document.getElementById = id => elements[id] ||= element();
  const script = fs.readFileSync(path.join(__dirname,'../media/designer.js'),'utf8');
  vm.runInNewContext(script.replace('  const saved = vscode.getState()', `
    renderAll = () => { els.slideTitleInput.value = currentSlide()?.title; updateStatus(); };
    renderSlideList = renderSlideTitle = applyPresentationCss = applyPreviewTheme = () => {};
    const saved = vscode.getState()`), {
    document, window, requestAnimationFrame(){}, ResizeObserver:class{observe(){}},
    acquireVsCodeApi:()=>({getState:()=>state, setState:value=>{state=value;}, postMessage:msg=>outgoing.push(msg)})
  });
  const receive = data => window.message({data});
  return {
    receive, outgoing, elements,
    source:(source, version, diskSaved=true)=>receive({type:'source',source,version,diskSaved}),
    type(title){elements.slideTitleInput.value=title;elements.slideTitleInput.input();return outgoing.at(-1);},
    get status(){return elements.saveIndicator.dataset.status;},
    get recovery(){return state.recoveryDraft;}
  };
}

function workspace(text) {
  let disk=text, saves=0;
  const document = {
    uri:{scheme:'file',toString:()=>'file:///slides.qmd'}, version:1, isDirty:false,
    getText:()=>text,positionAt:i=>i,
    change(next){text=next;this.version++;this.isDirty=true;},
    async save(){saves++;disk=text;this.isDirty=false;return true;}
  };
  const vscode = {
    Range:class {constructor(start,end){this.start=start;this.end=end;}},
    WorkspaceEdit:class {changes=[];replace(uri,range,value){this.changes.push({...range,value});}},
    workspace:{
      async applyEdit(edit){
        let result=text;
        for(const h of edit.changes.reverse())result=result.slice(0,h.start)+h.value+result.slice(h.end);
        document.change(result);
        return true;
      },
      fs:{async readFile(){return Buffer.from(disk);}}
    }
  };
  return {vscode,document,get disk(){return disk;},get saves(){return saves;}};
}

test('coalesced Designer typing survives disposal and the next Cells/Markdown edits refresh the canvas',async()=>{
  const base='## Intro\n\nBody\n';
  const ws=workspace(base), view=designer();
  view.source(base,1);
  const writer=createDesignerWriter(ws.vscode,ws.document,view.receive);
  writer.submit(view.type('A'));
  writer.submit(view.type('AB'));
  assert.equal(view.status,'pending');
  assert.equal(ws.saves,0);
  assert.equal(view.recovery,'## AB\n\nBody\n');
  await writer.flush(); // onDidDispose
  assert.equal(ws.saves,1);
  assert.equal(ws.disk,'## AB\n\nBody\n');
  assert.equal(view.status,'saved');
  assert.equal(view.recovery,null);
  view.source('## Cells\n',3);
  view.source('## Markdown\n',4);
  view.source('## Delayed old echo\n',2);
  assert.equal(view.elements.slideTitleInput.value,'Markdown');
  assert.equal(view.status,'saved');
  assert.equal(view.type('Move').baseSource,'## Markdown\n');
});

test('unsaved shared text is never a Designer draft and Save Now preserves noncanonical Markdown',()=>{
  const raw='##   Markdown\r\n\r\n\r\nBody  ';
  const view=designer();
  view.source(raw,2,false);
  assert.equal(view.recovery,null);
  assert.match(view.elements.saveIndicator.textContent,/Unsaved/);
  view.elements.saveNowBtn.click();
  assert.equal(view.outgoing.at(-1).type,'saveCurrentDocument');
  view.receive({type:'documentSaved',source:raw,version:2});
  assert.equal(view.status,'saved');
  assert.equal(view.recovery,null);
  const restored=designer({recoveryDraft:'## Title\n'});
  restored.source('## Title\r\n',3);
  restored.source('## Revised\r\n',4);
  assert.equal(restored.status,'saved');
  assert.equal(restored.elements.slideTitleInput.value,'Revised');
});

test('earlier acknowledgements cannot settle newer typing, including a merged write',async()=>{
  const base='## A\n\nBody\n',view=designer(),ws=workspace(base);
  view.source(base,1);
  const replies=[];
  const writer=createDesignerWriter(ws.vscode,ws.document,m=>replies.push(m));
  ws.document.change('## A\n\nEdited in Cells\n');
  writer.submit(view.type('B'));
  await writer.flush();
  writer.submit(view.type('C'));
  view.receive(replies[0]);
  assert.equal(view.status,'pending');
  assert.ok(view.recovery.includes('## C'));
  await writer.flush();
  assert.equal(ws.disk,'## C\n\nEdited in Cells\n');
  view.source('## Newer Markdown\n',5,false);
  view.receive(replies[1]);
  assert.equal(view.elements.slideTitleInput.value,'Newer Markdown');
  assert.equal(view.recovery,null);
});

test('failed disk save is retryable without reapplying the edit or treating it as a conflict',async()=>{
  const ws=workspace('## Start\n'), view=designer();
  view.source(ws.disk,1);
  const writer=createDesignerWriter(ws.vscode,ws.document,view.receive);
  const save=ws.document.save;
  ws.document.save=async()=>false;
  writer.submit(view.type('Keep'));
  await writer.flush();
  assert.equal(ws.disk,'## Start\n');
  assert.equal(view.status,'failed');
  assert.equal(view.elements.saveNowBtn.disabled,false);
  assert.equal(view.elements.resolveConflictBtn.disabled,true);
  view.elements.saveNowBtn.click();
  assert.equal(view.outgoing.at(-1).type,'saveCurrentDocument');
  ws.document.save=save;
  view.receive({type:'documentSaved',...await saveDocument(ws.vscode,ws.document)});
  assert.equal(ws.disk,'## Keep\n');
  assert.equal(ws.document.version,2);
  assert.equal(view.status,'saved');
});

test('concurrent overlapping changes preserve both versions for explicit recovery',async()=>{
  const ws=workspace('## Start\n'),view=designer();
  view.source(ws.disk,1);
  const writer=createDesignerWriter(ws.vscode,ws.document,view.receive);
  writer.submit(view.type('Local'));
  ws.document.change('## Other\n');
  await writer.flush();
  assert.equal(ws.document.getText(),'## Other\n');
  assert.equal(view.recovery,'## Local\n');
  assert.equal(view.elements.saveNowBtn.disabled,true);
  assert.equal(view.elements.resolveConflictBtn.disabled,false);
  view.receive({type:'sourceReload',source:'## Other\n',version:2,diskSaved:false});
  assert.equal(view.elements.slideTitleInput.value,'Other');
  assert.equal(view.recovery,null);
  assert.equal(view.elements.saveNowBtn.disabled,false);
});

test('CRLF, UTF-8 BOM, save-time formatting and disk mismatch',async()=>{
  const ws=workspace('## Title\r\n\r\nBody\r\n'), view=designer();
  view.source(ws.disk,1);
  const writer=createDesignerWriter(ws.vscode,ws.document,view.receive);
  ws.vscode.workspace.fs.readFile=async()=>Buffer.from('\uFEFF'+ws.disk);
  writer.submit(view.type('New'));
  await writer.flush();
  assert.equal(ws.disk,'## New\r\n\r\nBody\r\n');
  assert.equal(view.status,'saved');
  const save=ws.document.save.bind(ws.document);
  ws.document.save=()=>{ws.document.change(ws.document.getText().trimEnd());return save();};
  writer.submit(view.type('Formatted'));
  await writer.flush();
  assert.equal(ws.disk,'## Formatted\r\n\r\nBody');
  assert.equal(view.status,'saved');
  ws.vscode.workspace.fs.readFile=async()=>Buffer.from('unexpected');
  await assert.rejects(saveDocument(ws.vscode,ws.document),/on-disk/);
});

test('per-file writes stay ordered even across a failed operation',async()=>{
  const {document}=workspace('');
  const order=[];
  const first=queueWrite(document,async()=>{order.push(1);await Promise.resolve();order.push(2);throw Error('retry');});
  const second=queueWrite({uri:document.uri},async()=>order.push(3));
  await assert.rejects(first,/retry/);
  await second;
  assert.deepEqual(order,[1,2,3]);
});
