'use strict';
const {queueWrite}=require('./documentSync');
const path=require('node:path');
const fs=require('node:fs/promises');
const {scanSlides,moveSlide,deleteSlide,insertSlide,duplicateSlide,cycleVisibility,remapImportedObjects}=require('./composerSupport');
const {copySlideAssets}=require('./composerAssets');

const MAX_IMPORT_SLIDES=50;
function escapeHtml(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function safeLocalResource(relative){
  const clean=String(relative||'').trim().replace(/^['"]|['"]$/g,'').split(/[?#]/)[0];
  if(!clean||/^(?:[a-z]+:|\/|\\|#)/i.test(clean))return null;
  let decoded;
  try { decoded=decodeURIComponent(clean).replace(/\\/g,'/'); }
  catch { return null; }
  if(decoded.split('/').some(s=>!s||s==='..'||s==='.')|| !/^[a-zA-Z0-9_.\-/]+$/.test(decoded))return null;
  return decoded;
}
function thumbnailItems(vscode,webview,document){
  const scan=scanSlides(document.getText());
  const folder=vscode.Uri.joinPath(document.uri,'..');
  return scan.slides.map(s=>{
    const image=s.image.map(safeLocalResource).find(Boolean);
    let previewImage=null;
    if(image){
      const full=vscode.Uri.joinPath(folder,...image.split('/'));
      // Image paths are strictly local to the talk folder and the webview has
      // no ability to load files outside its localResourceRoots.
      previewImage=webview.asWebviewUri(full).toString();
    }
    const headingBg=s.attrs.match(/(?:data-)?background-color\s*=\s*["']?(#[a-fA-F0-9]{3,8})/)?.[1]||'';
    return {index:s.index,title:s.title,level:s.level,preview:s.preview,hasNotes:s.hasNotes,hasTodo:s.hasTodo,
      hidden:s.hidden,objectTypes:s.objectType,previewImage,headingBg};
  });
}

async function importedThumbnails(vscode,webview,document){
  const items=thumbnailItems(vscode,webview,document);
  const root=await fs.realpath(path.dirname(document.uri.fsPath));
  for(const slide of items){
    const ref=scanSlides(document.getText()).slides[slide.index]?.image.map(safeLocalResource).find(Boolean);
    if(!ref)continue;
    try{
      const absolute=path.resolve(root,ref);
      if(!absolute.startsWith(root+path.sep))continue;
      const real=await fs.realpath(absolute);
      if(!real.startsWith(root+path.sep))continue;
      const stat=await fs.stat(real);
      if(!stat.isFile()||stat.size>512*1024)continue;
      const ext=path.extname(real).toLowerCase();
      const mime=({'.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp'})[ext];
      if(!mime)continue;
      slide.previewImage=`data:${mime};base64,${(await fs.readFile(real)).toString('base64')}`;
    }catch{/* Missing source image: retain text thumbnail, never alter source. */}
  }
  return items;
}
function html(webview,context,vscode){
  const css=webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri,'media','overview.css'));
  const js=webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri,'media','overview.js'));
  const nonce=Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${css}"><title>Slide Overview</title></head>
<body data-overview-standalone="true"><main class="overview">
  <header class="topbar"><div class="title-line"><span class="qsd-mark">▦</span><div><h1>Slide Overview</h1><div id="subtitle">Manage your Quarto presentation</div></div></div>
    <div class="top-actions"><button id="newSlide" class="primary">＋ New slide</button><button id="importSlide">↧ Import</button><button id="openDesigner">Open Designer</button></div>
  </header>
  <div class="searchbar"><label for="slideSearch">Search slides</label><input id="slideSearch" autocomplete="off" placeholder="Search title or content…"><span id="counter"></span><span class="hint">Drag cards to reorder · click to jump to Markdown</span></div>
  <div id="status" role="status" aria-live="polite"></div>
  <section id="slideGrid" class="slide-grid" aria-label="Slide thumbnail overview"></section>
  <footer><span>Changes use the existing .qmd document and are undoable in VS Code.</span><span id="fileName"></span></footer>
</main>
<div id="importOverlay" class="modal hidden" role="dialog" aria-modal="true" aria-label="Select slides to import">
  <div class="dialog"><header><h2>Import slides</h2><button id="closeImport" aria-label="Cancel import">✕</button></header><p>Select one or more slides. Local linked images and chart assets will be copied into this talk.</p>
    <div id="importGrid" class="slide-grid compact"></div><div class="modal-buttons"><button id="cancelImport">Cancel</button><button id="confirmImport" class="primary">Import selected</button></div></div>
</div>
<script nonce="${nonce}" src="${js}"></script>
</body></html>`;
}

async function openSlideOverview(vscode,context,uri,editorColumn) {
  if(!uri||uri.scheme!=='file'||path.extname(uri.fsPath).toLowerCase()!=='.qmd')
    throw new Error('Slide Overview requires a local .qmd presentation.');
  const document=await vscode.workspace.openTextDocument(uri);
  const panel=vscode.window.createWebviewPanel('quartoSlideDesigner.v3.overview',
    'Slide Overview — '+path.basename(uri.fsPath),
    {viewColumn:editorColumn===vscode.ViewColumn.One?vscode.ViewColumn.Two:vscode.ViewColumn.Beside,preserveFocus:false},
    {enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[vscode.Uri.joinPath(context.extensionUri,'media'),vscode.Uri.joinPath(uri,'..')]});
  panel.webview.html=html(panel.webview,context,vscode);
  attachOverviewSession(vscode,context,document,panel,editorColumn);
}
function attachOverviewSession(vscode,context,document,panel,editorColumn,options={}) {
  let stopped=false,debounce=null,pendingImport=null,busy=false;
  const send=()=>{
    if(stopped)return;
    panel.webview.postMessage({type:'slides',version:document.version,items:thumbnailItems(vscode,panel.webview,document),file:path.basename(document.uri.fsPath)});
  };
  const changed=vscode.workspace.onDidChangeTextDocument(e=>{
    if(e.document.uri.toString()===document.uri.toString()){
      clearTimeout(debounce);debounce=setTimeout(send,160);
    }
  });
  panel.onDidDispose(()=>{stopped=true;clearTimeout(debounce);changed.dispose();});
  const jump=async(index)=>{
    const scan=scanSlides(document.getText());
    const s=scan.slides[index];if(!s)throw new Error('Slide no longer exists.');
    if(typeof options.onNavigate==='function'){
      await options.onNavigate(index);
      return;
    }
    const column=editorColumn || vscode.ViewColumn.One;
    const editor=await vscode.window.showTextDocument(document,{viewColumn:column,preview:false,preserveFocus:false});
    const pos=document.positionAt(s.start);
    editor.selection=new vscode.Selection(pos,pos);
    editor.revealRange(new vscode.Range(pos,pos),vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    panel.dispose();
  };
  const write=(next,expectedVersion)=>queueWrite(document,async()=>{
    if(expectedVersion!==document.version)throw new Error('Slides changed since Overview last refreshed. No modifications were applied.');
    if(next===document.getText())return;
    const edit=new vscode.WorkspaceEdit();
    edit.replace(document.uri,new vscode.Range(document.positionAt(0),document.positionAt(document.getText().length)),next);
    if(!await vscode.workspace.applyEdit(edit))throw new Error('VS Code could not apply this slide edit.');
    // Intentionally leave save/undo to the normal text editor workflow.
    send();
  });
  panel.webview.onDidReceiveMessage(async msg=>{
    if(!msg||typeof msg!=='object'||busy)return;
    try{
      if(msg.type==='ready'){send();return;}
      if(msg.type==='navigate'){await jump(msg.index);return;}
      if(msg.type==='openDesigner'){
        await vscode.commands.executeCommand('vscode.openWith',document.uri,'quartoSlideDesigner.v3.editor',vscode.ViewColumn.Beside);
        return;
      }
      if(msg.type==='import'){
        const picked=await vscode.window.showOpenDialog({canSelectMany:false,openLabel:'Select presentation to import',filters:{'Quarto Markdown':['qmd']}});
        if(!picked?.length)return;
        if(picked[0].toString()===document.uri.toString())throw new Error('Choose a different presentation to import.');
        const incoming=Buffer.from(await vscode.workspace.fs.readFile(picked[0])).toString('utf8');
        const incomingScan=scanSlides(incoming);
        if(!incomingScan.slides.length)throw new Error('Source presentation contains no slides.');
        pendingImport={uri:picked[0],slides:incomingScan.slides};
        const tempDoc={getText:()=>incoming,uri:picked[0]};
        panel.webview.postMessage({type:'importOptions',items:await importedThumbnails(vscode,panel.webview,tempDoc),source:path.basename(picked[0].fsPath)});
        return;
      }
      if(msg.type==='cancelImport'){pendingImport=null;return;}
      // All mutations are serialized against the latest live text version.
      if(!['move','delete','new','duplicate','hide','confirmImport'].includes(msg.type))return;
      busy=true;
      if(msg.version!==document.version)throw new Error('Presentation changed. Overview was refreshed; please retry the operation.');
      const current=document.getText(),slides=scanSlides(current).slides;
      let outcome=null;
      switch(msg.type){
        case 'move':outcome=moveSlide(current,msg.from,msg.before);break;
        case 'delete':{
          if(!slides[msg.index])throw new Error('Invalid slide selection.');
          const count=slides[msg.index].level===1?(() => {let n=msg.index+1;while(n<slides.length&&slides[n].level!==1)n++;return n-msg.index;})():1;
          const button=await vscode.window.showWarningMessage(`Delete ${count} slide${count===1?'':'s'}? This action is undoable in the Markdown editor.`,{modal:true},'Delete');
          if(button!=='Delete')return;
          if(msg.version!==document.version)throw new Error('Presentation changed while confirming.');
          outcome=deleteSlide(current,msg.index);break;
        }
        case 'new':{
          const type=await vscode.window.showQuickPick([
            {label:'Blank slide',id:'blank',description:'A new ## slide heading'},
            {label:'Section',id:'section',description:'A new # section heading'},
            {label:'Two-column comparison',id:'comparison',description:'Native Quarto columns'},
            {label:'Chart + metrics',id:'chart_metrics',description:'Scientific layout with placeholders'},
            {label:'Figure + takeaway',id:'figure_takeaway',description:'Scientific layout with placeholders'}
          ],{title:'New slide — select a layout'});
          if(!type)return;
          if(msg.version!==document.version)throw new Error('Presentation changed while selecting a layout.');
          outcome=insertSlide(current,Number.isInteger(msg.index)?msg.index:slides.length-1,type.id);
          break;
        }
        case 'duplicate':outcome=duplicateSlide(current,msg.index);break;
        case 'hide':outcome=cycleVisibility(current,msg.index);break;
        case 'confirmImport':{
          if(!pendingImport)throw new Error('Choose a source presentation first.');
          const indices=[...new Set(Array.isArray(msg.indices)?msg.indices:[])].sort((a,b)=>a-b);
          if(!indices.length||indices.length>MAX_IMPORT_SLIDES||indices.some(i=>!Number.isInteger(i)||!pendingImport.slides[i]))
            throw new Error('Select between 1 and 50 valid slides.');
          const pasted=[];const created=[];
          try {
            for(const i of indices){
              const copied=await copySlideAssets(vscode,pendingImport.uri,document.uri,pendingImport.slides[i].raw);
              pasted.push(copied.raw);created.push(...copied.created);
            }
            if(msg.version!==document.version)throw new Error('Presentation changed while copying assets; no slides imported.');
            const scan=scanSlides(current),pieces=scan.slides.map(s=>s.raw),at=Number.isInteger(msg.index)&&msg.index>=-1&&msg.index<slides.length?msg.index+1:pieces.length;
            const e=scan.eol;
            const additions=remapImportedObjects(pasted,current).map(raw=>`${e}${raw.replace(/^\s*/,'').replace(/\s*$/,'')}${e}${e}`);
            pieces.splice(at,0,...additions);
            outcome={source:scan.preamble+pieces.join(''),index:at};
            await write(outcome.source,msg.version);
            pendingImport=null;
            panel.webview.postMessage({type:'importComplete'});
            busy=false;return;
          }catch(error){
            const base=path.dirname(document.uri.fsPath);
            await Promise.all(created.map(rel=>fs.rm(path.join(base,rel),{force:true}).catch(()=>{})));
            throw error;
          }
        }
      }
      if(outcome){await write(outcome.source,msg.version);panel.webview.postMessage({type:'select',index:outcome.index});}
    }catch(error){
      vscode.window.showErrorMessage(`Slide Overview: ${error.message||error}`);
      panel.webview.postMessage({type:'error',message:String(error.message||error)});
      send();
    }finally{busy=false;}
  });
  send();
}
module.exports={openSlideOverview,attachOverviewSession,safeLocalResource};
