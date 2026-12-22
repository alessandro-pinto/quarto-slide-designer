'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {openSlideOverview,safeLocalResource}=require('../composerOverview');
assert.equal(safeLocalResource('../secret.svg'),null);
assert.equal(safeLocalResource('https://example.com/img.png'),null);
assert.equal(safeLocalResource('figures/plot.drawio.svg'),'figures/plot.drawio.svg');
let text='---\ntitle: Test\n---\n\n## First\n\n::: {.notes}\nSpeak\n:::\n\n## Second\n\n<!-- QSD-COMMENT\nTask\n-->\n';
let version=1;
const uri={scheme:'file',fsPath:'/talk/presentation.qmd',toString(){return 'file:///talk/presentation.qmd';}};
let handler,onChanged,disposed=false,shownColumn;
const outputs=[];
class Range{constructor(start,end){this.start=start;this.end=end;}}
class Selection{constructor(a,b){this.start=a;this.end=b;}}
const doc={uri,get version(){return version;},getText(){return text;},positionAt(offset){return {line: text.slice(0,offset).split('\n').length-1,character:0,offset};}};
const panel={webview:{html:'',options:{},asWebviewUri:u=>({toString:()=>`vscode-file:${u.fsPath}`}),postMessage(msg){outputs.push(msg);},onDidReceiveMessage(cb){handler=cb;}},onDidDispose(cb){this.cleanup=cb;},dispose(){disposed=true;this.cleanup();}};
const vscode={
 Uri:{joinPath:(a,...parts)=>({fsPath:path.posix.resolve(a.fsPath,...parts)})},
 ViewColumn:{One:1,Two:2,Beside:-2},TextEditorRevealType:{InCenterIfOutsideViewport:2},Range,Selection,WorkspaceEdit:class{replace(u,r,source){this.source=source;}},
 workspace:{openTextDocument:async()=>doc,onDidChangeTextDocument:cb=>{onChanged=cb;return{dispose(){}};},
  applyEdit:async edit=>{text=edit.source;version++;onChanged?.({document:doc});return true;},fs:{readFile:async()=>Buffer.from('')}} ,
 window:{createWebviewPanel:()=>panel,showWarningMessage:async()=> 'Delete',showQuickPick:async()=>({id:'blank'}),
  showTextDocument:async (_doc,options)=>{shownColumn=options.viewColumn;return {selection:null,revealRange(){}};},
  showErrorMessage(msg){throw new Error(msg);},showOpenDialog:async()=>undefined},
 commands:{executeCommand:async()=>{}}
};
async function run(){
 await openSlideOverview(vscode,{extensionUri:{fsPath:'/extension'}},uri,1);
 assert.match(panel.webview.html,/Slide Overview/);
 assert(outputs.at(-1).items.length===2);
 await handler({type:'move',version,from:1,before:0});
 assert(text.indexOf('## Second')<text.indexOf('## First'));
 assert(text.includes('Task')&&text.includes('Speak'));
 await handler({type:'new',version,index:0});
 assert(text.includes('## New slide'));
 assert.equal(outputs.at(-1).type,'select');
 const snapshot=text;
 // Stale version never overwrites a newer Markdown buffer.
 await assert.rejects(handler({type:'delete',version:version-1,index:0}),/Slide Overview:/);
 assert.equal(text,snapshot);
 await handler({type:'navigate',index:1});
 assert.equal(shownColumn,1,'jump returns to the originating Markdown editor column');
 assert.equal(disposed,true,'jump closes Overview');
 console.log('V4.3.0 Overview live document edit, notes/TODO preservation, stale-version guard and Markdown navigation passed');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
