'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {CellEditorProvider}=require('../composerCellEditor');
const {parseCells}=require('../composerCells');
const {queueWrite}=require('../documentSync');
(async()=>{
  const src='## Evidence\n\n::: {.qsd-textbox style="position: absolute; left: 100px; font-size: 24px;" data-qsd-id="obj-7"}\n\nOriginal **content**\n\n:::\n\n::: {.notes}\nNotes preserved\n:::\n\n## Conclusion\n\nFinal slide\n';
  let disk=src,saveCount=0;
  const doc={uri:{scheme:'file',fsPath:'/tmp/qsd-tests/talk.qmd',toString(){return this.fsPath}},version:1,isDirty:false,_src:src,
    async save(){saveCount++;disk=this._src;this.isDirty=false;return true;},
    getText(){return this._src},positionAt(offset){const t=this._src.slice(0,offset).split('\n');return {line:t.length-1,character:t.at(-1).length}},
    offsetAt(p){const lines=this._src.split('\n');return lines.slice(0,p.line).reduce((a,b)=>a+b.length+1,0)+p.character}};
  const posted=[],receivers=[],changeListeners=[],disposes=[];
  const panel={viewColumn:1,webview:{cspSource:'qsd-local',html:'',options:{},asWebviewUri(u){return {toString:()=>`qsd://${u.fsPath}`}},
    postMessage(msg){posted.push(msg);return Promise.resolve()},onDidReceiveMessage(f){receivers.push(f);return {dispose(){}}}},onDidDispose(f){disposes.push(f)}};
  const vscode={ViewColumn:{Active:1,One:1,Beside:2},Uri:{joinPath:(base,...parts)=>({fsPath:path.join(base.fsPath,...parts)}),file:p=>({scheme:'file',fsPath:p,toString(){return p}})},
    Range:class{constructor(a,b){this.start=a;this.end=b}},WorkspaceEdit:class{replace(uri,range,replacement){this.uri=uri;this.range=range;this.replacement=replacement}},
    workspace:{fs:{async readFile(){return Buffer.from(disk);}},onDidChangeTextDocument(f){changeListeners.push(f);return {dispose(){}}},async applyEdit(e){
      const a=doc.offsetAt(e.range.start),b=doc.offsetAt(e.range.end);
      doc._src=doc._src.slice(0,a)+e.replacement+doc._src.slice(b);doc.version++;doc.isDirty=true;
      changeListeners.forEach(f=>f({document:doc}));return true;
    }},window:{showErrorMessage(){},showWarningMessage:async()=>undefined,showOpenDialog:async()=>undefined},commands:{executeCommand:async()=>{}},extensions:{getExtension(){return null}}};
  const provider=new CellEditorProvider(vscode,{extensionUri:{fsPath:'/tmp/qsd-ext'}});
  await provider.resolveCustomTextEditor(doc,panel);
  assert.match(panel.webview.html,/id="overviewLayer"/);
  assert.match(panel.webview.html,/id="propertiesLayer"/);
  async function dispatch(msg){await Promise.all(receivers.map(fn=>fn(msg)));}
  await dispatch({type:'cellReady'});
  const initial=posted.filter(m=>m.type==='cells').at(-1);
  const cell=initial.cells.find(c=>c.kind==='textbox');
  assert(cell);assert(!cell.content.includes('style="'));
  const before=doc._src;
  await dispatch({type:'cellContent',key:cell.key,version:doc.version,content:'Updated **content**'});
  assert(doc._src.includes('Updated **content**'));
  assert(doc._src.includes('Notes preserved'));
  assert(doc._src.includes('data-qsd-id="obj-7"'));
  assert(!doc._src.includes('Original **content**'));
  assert.equal(doc.version,2);
  assert.equal(disk,doc._src);
  assert.ok(posted.some(m=>m.type==='cellSaved'&&m.diskSaved));
  await dispatch({type:'cellProperties',key:cell.key,version:doc.version,properties:{style:{'font-size':'32px'}}});
  assert.match(doc._src,/font-size: 32px/);
  const current=doc._src;
  await dispatch({type:'cellContent',key:cell.key,version:1,content:'Should not overwrite'});
  assert.equal(doc._src,current);
  assert(posted.some(m=>m.type==='cellError'&&/changed/.test(m.message)));
  const slide0=parseCells(doc._src).slides[0];
  await dispatch({type:'insertCell',version:doc.version,slideIndex:slide0.index,kind:'card'});
  assert(doc._src.includes('[Card title]{.card-heading}'));
  assert(doc._src.includes('Notes preserved'));
  const latest=doc.version;
  await dispatch({type:'move',version:latest,from:1,before:0});
  assert(doc._src.indexOf('## Conclusion')<doc._src.indexOf('## Evidence'));
  assert.equal(parseCells(doc._src).slides.length,2);
  await dispatch({type:'navigate',version:doc.version,index:0});
  assert(posted.some(m=>m.type==='navigateCellSlide'&&m.index===0));
  // Switching editors can dispose the panel without a field blur. Only the
  // latest staged value should be applied, preserving independent edits.
  const parsed=parseCells(doc._src);
  const heading=parsed.cells.find(c=>c.kind==='heading');
  const stage={type:'stageCell',key:heading.key,kind:heading.kind,field:'cellContent',original:heading.content,version:doc.version};
  const beforeStage=saveCount;
  await dispatch({...stage,content:'Discarded'});
  await dispatch({type:'discardCell',key:heading.key});
  const other=parsed.cells.find(c=>c.kind==='heading'&&c.key!==heading.key);
  const second={...stage,key:other.key,original:other.content};
  await dispatch({...second,content:'Partial'});
  await dispatch({...second,content:'Latest'});
  assert.equal(saveCount,beforeStage);
  doc._src=doc._src.replace('Final slide','Markdown edit');
  doc.version++;
  for(const dispose of disposes)dispose();
  await queueWrite(doc,()=>{});
  assert.equal(saveCount,beforeStage+1);
  assert.equal(disk,doc._src);
  assert.ok(disk.includes('## Latest')&&disk.includes('Markdown edit'));
  assert.ok(!disk.includes('Discarded')&&!disk.includes('Partial'));
  console.log('V4.3.1 custom editor live-workspace edits, properties, source integrity, stale version guard, cell insert and Overview overlay route passed');
})().catch(err=>{console.error(err);process.exitCode=1});
