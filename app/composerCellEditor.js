'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {parseCsv,csvFromSpec,linkedChart,safeLocalPath}=require('./composerCsv');
const {parseCells,replaceCellContent,updateCellProperties}=require('./composerCells');
const {scanSlides,insertSlide}=require('./composerSupport');
const chartSupport=require('./chartSupport');
const {starterDrawioSvg}=require('./drawioSupport');
const {attachOverviewSession}=require('./composerOverview');
const {pendingWrites,queueWrite,saveDocument,openRecovery}=require('./documentSync');

// Resolve a local asset without allowing the webview to read outside its talk.
function inTalk(root,relative){
  const name=String(relative||'').replace(/\\/g,'/');
  if(!name || name.startsWith('/') || !/^[a-zA-Z0-9_.\-/]+$/.test(name) || name.split('/').some(p=>!p||p==='.'||p==='..'))
    throw new Error('Invalid linked asset path.');
  const abs=path.resolve(root,name);
  if(!abs.startsWith(path.resolve(root)+path.sep))throw new Error('File is outside presentation folder.');
  return abs;
}
function freeName(root,folder,stem,ext){
  const safe=String(stem).replace(/[^a-zA-Z0-9_-]/g,'-').replace(/^-+|-+$/g,'')||'asset';
  for(let i=0;i<10000;i++){
    const rel=`${folder}/${safe}${i?'-'+i:''}.${ext}`;
    if(!fs.existsSync(path.join(root,rel)))return rel;
  }
  throw new Error('No available asset filename.');
}
function isInFolder(root,abs){return path.resolve(abs).startsWith(path.resolve(root)+path.sep);}
function html(vscode,context,webview){
  const root=vscode.Uri.joinPath(context.extensionUri,'media');
  const overviewCss=webview.asWebviewUri(vscode.Uri.joinPath(root,'overview.css'));
  const cellsCss=webview.asWebviewUri(vscode.Uri.joinPath(root,'cells.css'));
  const overviewJs=webview.asWebviewUri(vscode.Uri.joinPath(root,'overview.js'));
  const cellsJs=webview.asWebviewUri(vscode.Uri.joinPath(root,'cells.js'));
  const richJs=webview.asWebviewUri(vscode.Uri.joinPath(root,'cellsRich.js'));
  const tablesJs=webview.asWebviewUri(vscode.Uri.joinPath(root,'cellsTables.js'));
  const cellMathJs=webview.asWebviewUri(vscode.Uri.joinPath(root,'cellsMath.js'));
  const mathjaxJs=webview.asWebviewUri(vscode.Uri.joinPath(root,'mathjax','tex-svg-full.js'));
  const nonce=Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
<title>Quarto Slide Designer — Cells</title>
<link rel="stylesheet" href="${overviewCss}"><link rel="stylesheet" href="${cellsCss}"></head><body>
<div class="cell-shell">
  <header class="cell-topbar"><div class="brand"><span class="brand-icon">▤</span><div><strong>Slide Cells</strong><small>Content first · Quarto source preserved</small></div></div>
    <nav aria-label="Editor actions"><button id="overviewButton" class="primary">▦ Overview</button><button id="sourceButton">Open Markdown</button><button id="designerButton">Designer</button></nav></header>
  <div class="cell-info"><span id="fileLabel"></span><span id="cellStatus" aria-live="polite">Ready</span><span class="keyboardHint">⌘/Ctrl + Alt + O: overview · ⌘/Ctrl + Alt + P: properties</span></div>
  <main id="cells" class="cells" aria-label="Presentation cells"></main>
</div>
<div id="overviewLayer" class="overview-layer hidden" role="dialog" aria-modal="true" aria-label="Slide Overview"><main class="overview">
  <header class="topbar"><div class="title-line"><span class="qsd-mark">▦</span><div><h1>Slide Overview</h1><div id="subtitle">Navigate and organize slides</div></div></div>
    <div class="top-actions"><button id="newSlide" class="primary">＋ New slide</button><button id="importSlide">↧ Import</button><button id="openDesigner">Open Designer</button><button id="closeOverview" aria-label="Close overview">✕ Close</button></div></header>
  <div class="searchbar"><label for="slideSearch">Search slides</label><input id="slideSearch" autocomplete="off" placeholder="Search title or content…"><span id="counter"></span><span class="hint">Drag to reorder · Click to jump</span></div>
  <div id="status" role="status" aria-live="polite"></div><section id="slideGrid" class="slide-grid" aria-label="Slide thumbnails"></section>
  <footer><span>Source-preserving edits — undo with VS Code</span><span id="fileName"></span></footer>
</main></div>
<div id="importOverlay" class="modal hidden" role="dialog" aria-modal="true" aria-label="Select slides to import"><div class="dialog"><header><h2>Import slides</h2><button id="closeImport" aria-label="Cancel import">✕</button></header><p>Select slides to import with their linked assets.</p><div id="importGrid" class="slide-grid compact"></div><div class="modal-buttons"><button id="cancelImport">Cancel</button><button id="confirmImport" class="primary">Import selected</button></div></div></div>
<div id="propertiesLayer" class="properties-layer hidden" role="dialog" aria-modal="true" aria-label="Cell properties">
  <div class="properties-dialog"><header><div><h2 id="propertiesTitle">Cell properties</h2><p>Quarto attributes are preserved. Blank numeric fields leave automatic/default values.</p></div><button id="closeProperties" title="Cancel">✕</button></header>
    <div id="propertiesFields" class="property-grid"></div>
    <details><summary>Advanced · raw opening line</summary><p>Modify only when necessary. Original class names, IDs and custom properties can be edited here.</p><textarea id="rawHeader" spellcheck="false" rows="3"></textarea></details>
    <div class="modal-buttons"><button id="cancelProperties">Cancel</button><button id="applyProperties" class="primary">Apply properties</button></div>
  </div></div>
<script nonce="${nonce}">window.MathJax={tex:{inlineMath:[['$','$'],['\\\\(','\\\\)']],displayMath:[['$$','$$'],['\\\\[','\\\\]']],processEscapes:true},svg:{fontCache:'local'},startup:{typeset:false}};</script>
<script nonce="${nonce}" src="${mathjaxJs}"></script>
<script nonce="${nonce}" src="${overviewJs}"></script><script nonce="${nonce}" src="${tablesJs}"></script><script nonce="${nonce}" src="${richJs}"></script><script nonce="${nonce}" src="${cellMathJs}"></script><script nonce="${nonce}" src="${cellsJs}"></script></body></html>`;
}
class CellEditorProvider {
  static viewType='quartoSlideDesigner.v3.cells';
  constructor(vscode,context){this.vscode=vscode;this.context=context;this.panels=new Map();this.pendingOverview=new Set();}
  async open(uri,{overview=false,column}={}){
    const vscode=this.vscode;
    if(!uri||uri.scheme!=='file'||!uri.fsPath.toLowerCase().endsWith('.qmd'))throw new Error('Open a local .qmd presentation.');
    const key=uri.toString();
    if(overview)this.pendingOverview.add(key);
    await vscode.commands.executeCommand('vscode.openWith',uri,CellEditorProvider.viewType,column??vscode.ViewColumn.Active);
    if(overview&&this.panels.has(key)){
      this.panels.get(key).webview.postMessage({type:'openOverview'});
      this.pendingOverview.delete(key);
    }
  }
  async resolveCustomTextEditor(document,panel){
    const vscode=this.vscode,key=document.uri.toString();
    panel.webview.options={enableScripts:true,localResourceRoots:[vscode.Uri.joinPath(this.context.extensionUri,'media'),vscode.Uri.joinPath(document.uri,'..')]};
    panel.webview.html=html(vscode,this.context,panel.webview);
    this.panels.set(key,panel);
    let disposed=false,timer=null,applying=0;
    const root=path.dirname(document.uri.fsPath);
    const chartSpecFor=(cell)=>{
      if(!cell?.chartSpec)throw new Error('This chart has no editable JSON specification.');
      const p=safeLocalPath(root,cell.chartSpec,'json');
      if(!/\.chart\.json$/i.test(p))throw new Error('Expected an editable .chart.json file.');
      return {absolute:p,spec:JSON.parse(fs.readFileSync(p,'utf8'))};
    };
    const send=()=>{
      if(disposed)return;
      const parsed=parseCells(document.getText());
      for(const c of parsed.cells){
        try{
          if(c.kind==='chart'){
            const {spec}=chartSpecFor(c);
            c.csvFile=spec.dataFile||'';
            c.csvColumns=[...new Set((spec.data||[]).flatMap(r=>Object.keys(r)))].slice(0,12);
          }
          const asset=c.kind==='chart'?c.image:c.image;
          if((c.kind==='chart'||c.kind==='drawio'||c.kind==='image')&&asset){
            const abs=inTalk(root,asset);
            if(fs.existsSync(abs)&&/\.(?:svg|png|jpe?g|webp|gif)$/i.test(abs))
              c.previewUri=panel.webview.asWebviewUri(vscode.Uri.file(abs)).toString();
          }
        }catch(err){if(c.kind==='chart')c.csvError=String(err.message||err);}
      }
      panel.webview.postMessage({type:'cells',version:document.version,filename:path.basename(document.uri.fsPath),cells:parsed.cells,slides:parsed.slides,dirty:document.isDirty});
    };
    // A native CSV editor is the input; chart.json and SVG are cached outputs.
    // Rebuild on save, including when the CSV was opened in an adjacent tab.
    const refreshCsv=async(relative)=>{
      const source=document.getText(),parsed=parseCells(source);
      let done=0;
      for(const c of parsed.cells.filter(c=>c.kind==='chart')){
        const {absolute,spec}=chartSpecFor(c);
        if(spec.dataFile!==relative)continue;
        const csv=fs.readFileSync(inTalk(root,relative),'utf8');
        const updated=chartSupport.validate(linkedChart(spec,relative,csv));
        const svg=chartSupport.svgFor(updated);
        const img=inTalk(root,c.image);
        // Prepare validated output first; never overwrite a healthy chart on CSV errors.
        await vscode.workspace.fs.writeFile(vscode.Uri.file(absolute),Buffer.from(JSON.stringify(updated,null,2)+'\n','utf8'));
        await vscode.workspace.fs.writeFile(vscode.Uri.file(img),Buffer.from(svg,'utf8'));
        done++;
      }
      if(done){reply('assetUpdated',{message:`Updated ${done} chart${done===1?'':'s'} from ${relative}`});send();}
    };
    const onCsvSave=vscode.workspace.onDidSaveTextDocument?.(async d=>{
      try{
        if(!isInFolder(root,d.uri.fsPath)||!d.uri.fsPath.toLowerCase().endsWith('.csv'))return;
        const relative=path.relative(root,d.uri.fsPath).split(path.sep).join('/');
        await refreshCsv(relative);
      }catch(e){reply('assetError',{message:`CSV saved, but chart regeneration failed: ${e.message}`});}
    });
    const change=vscode.workspace.onDidChangeTextDocument(e=>{
      if(e.document.uri.toString()!==key)return;
      clearTimeout(timer);timer=setTimeout(send,100);
    });
    const overview=attachOverviewSession(vscode,this.context,document,panel,panel.viewColumn,{
      onNavigate:async index=>panel.webview.postMessage({type:'navigateCellSlide',index})
    });
    const reply=(type,params={})=>{if(!disposed)panel.webview.postMessage({type,...params});};
    const drafts=new Map();
    const applyRange=async(doc,start,end,replacement)=>{
      if(start<0||end<start||end>doc.getText().length)throw new Error('Invalid source range.');
      const edit=new vscode.WorkspaceEdit();
      edit.replace(doc.uri,new vscode.Range(doc.positionAt(start),doc.positionAt(end)),replacement);
      if(!await vscode.workspace.applyEdit(edit))throw new Error('Could not update the Quarto document.');
      // Once applied, a save error must not roll back linked assets or cause
      // the edit to be applied a second time.
      try{
        if((await saveDocument(vscode,doc)).diskSaved)return true;
      }catch(error){
        vscode.window.showErrorMessage('Slide Cells could not confirm the disk save. '+String(error.message||error));
      }
      reply('assetError',{message:'Cell updated in VS Code. Use File > Save to save the latest changes.'});
      return false;
    };
    const apply=(start,end,replacement,version)=>queueWrite(document,()=>{
      if(version!==document.version)throw new Error('The .qmd changed since this cell was opened. Refresh the cell before editing to avoid overwriting changes.');
      return applyRange(document,start,end,replacement);
    });
    const commitCell=async msg=>{
      const doc=document.isClosed?await vscode.workspace.openTextDocument(document.uri):document;
      const source=doc.getText(),cell=parseCells(source).cells.find(c=>c.key===msg.key);
      if(!cell)throw new Error('Cell not found. The source structure changed.');
      const title=msg.type==='cellTitle';
      const current=title?cell.title:cell.content;
      if(doc.version!==msg.version||doc!==document){
        if(msg.type==='cellProperties'||msg.kind!==cell.kind||typeof msg.original!=='string'||current!==msg.original)
          throw new Error('The document changed while editing. Your cell text has been kept for review.');
      }
      let edit;
      if(msg.type==='cellContent')edit=replaceCellContent(source,cell,msg.content);
      else if(title){
        if(cell.kind!=='card'||cell.titleStart==null)throw new Error('This card has no editable title. Use the Properties panel.');
        if(typeof msg.content!=='string'||/[\r\n\]]/.test(msg.content)||msg.content.length>300)throw new Error('Card title must be one line without closing brackets.');
        edit={start:cell.titleStart,end:cell.titleEnd,replacement:msg.content};
      }else edit=updateCellProperties(source,cell,msg.properties);
      const diskSaved=await applyRange(doc,edit.start,edit.end,edit.replacement);
      const id=msg.type+':'+msg.key;
      const draft=drafts.get(id);
      if(draft?.content===msg.content)drafts.delete(id);
      else if(draft)draft.original=msg.content;
      reply('cellSaved',{key:msg.key,field:msg.type,diskSaved});
      send();
    };
    const onMessage=panel.webview.onDidReceiveMessage(async msg=>{
      if(!msg||typeof msg!=='object')return;
      try{
        if(msg.type==='stageCell'&&['cellContent','cellTitle'].includes(msg.field)){
          drafts.set(msg.field+':'+msg.key,{...msg,type:msg.field});
          return;
        }
        if(msg.type==='discardCell'){
          drafts.delete('cellContent:'+msg.key);
          drafts.delete('cellTitle:'+msg.key);
          return;
        }
        if(msg.type==='cellReady'){
          await pendingWrites(document);
          if(disposed)return;
          send();
          if(this.pendingOverview.has(key)){
            this.pendingOverview.delete(key);
            reply('openOverview');
          }
          return;
        }
        if(msg.type==='openSource'){
          const editor=await vscode.window.showTextDocument(document,{viewColumn:vscode.ViewColumn.Beside,preview:false});
          if(Number.isInteger(msg.start)){
            const pos=document.positionAt(msg.start);
            editor.selection=new vscode.Selection(pos,pos);
            editor.revealRange(new vscode.Range(pos,pos),vscode.TextEditorRevealType.InCenterIfOutsideViewport);
          }
          return;
        }
        if(msg.type==='openDesigner'){
          await vscode.commands.executeCommand('vscode.openWith',document.uri,'quartoSlideDesigner.v3.editor',vscode.ViewColumn.Beside);return;
        }
        if(msg.type==='chartCsv'){
          if(document.version!==msg.version)throw new Error('Presentation changed. Please retry your CSV action.');
          const cell=parseCells(document.getText()).cells.find(c=>c.key===msg.key);
          if(!cell||cell.kind!=='chart')throw new Error('Chart cell was not found.');
          const {absolute,spec}=chartSpecFor(cell);
          let relative=spec.dataFile||'';
          if(msg.action==='browse'){
            const picked=await vscode.window.showOpenDialog({canSelectMany:false,openLabel:'Use this CSV for the chart',filters:{'CSV data':['csv']},defaultUri:vscode.Uri.file(root)});
            if(!picked?.length)return;
            const pickedPath=picked[0].fsPath;
            if(!fs.existsSync(pickedPath))throw new Error('CSV file does not exist.');
            await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'data')));
            // External CSVs are copied into the talk, so the deck stays portable.
            const inside=isInFolder(root,pickedPath);
            const current=inside?path.relative(root,pickedPath).split(path.sep).join('/'):'';
            relative=current.startsWith('data/')&&/^[a-zA-Z0-9_.\-/]+$/.test(current)?current:freeName(root,'data',path.parse(pickedPath).name,'csv');
            if(relative!==current)await vscode.workspace.fs.writeFile(vscode.Uri.file(inTalk(root,relative)),await vscode.workspace.fs.readFile(picked[0]));
          }else if(msg.action==='edit'){
            if(!relative){
              await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'data')));
              relative=freeName(root,'data',path.parse(absolute).name.replace(/\.chart$/,''),'csv');
              await vscode.workspace.fs.writeFile(vscode.Uri.file(inTalk(root,relative)),Buffer.from(csvFromSpec(spec),'utf8'));
            }
          }else throw new Error('Unknown chart CSV action.');
          const csv=fs.readFileSync(inTalk(root,relative),'utf8');
          const next=chartSupport.validate(linkedChart(spec,relative,csv));
          const svg=chartSupport.svgFor(next);
          await vscode.workspace.fs.writeFile(vscode.Uri.file(absolute),Buffer.from(JSON.stringify(next,null,2)+'\n','utf8'));
          await vscode.workspace.fs.writeFile(vscode.Uri.file(inTalk(root,cell.image)),Buffer.from(svg,'utf8'));
          send();
          reply('assetUpdated',{message:`Chart linked to ${relative}`});
          if(msg.action==='edit')await vscode.window.showTextDocument(vscode.Uri.file(inTalk(root,relative)),{viewColumn:vscode.ViewColumn.Beside,preview:false});
          return;
        }
        if(msg.type==='pickAsset'){
          if(document.version!==msg.version)throw new Error('Presentation changed; please retry file selection.');
          const cell=parseCells(document.getText()).cells.find(c=>c.key===msg.key);
          if(!cell||!['image','drawio'].includes(cell.kind))throw new Error('Select an image or Draw.io cell.');
          const filters=cell.kind==='drawio'?{'Editable Draw.io SVG':['svg']}:{'Images':['svg','png','jpg','jpeg','webp','gif']};
          const picked=await vscode.window.showOpenDialog({canSelectMany:false,openLabel:cell.kind==='drawio'?'Select a .drawio.svg diagram':'Select image',filters,defaultUri:vscode.Uri.file(root)});
          if(!picked?.length)return;
          const chosen=picked[0];
          if(cell.kind==='drawio'&&!/\.drawio\.svg$/i.test(chosen.fsPath))throw new Error('Choose an editable .drawio.svg file.');
          await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'figures')));
          const inside=isInFolder(root,chosen.fsPath);
          const oldRelative=inside?path.relative(root,chosen.fsPath).split(path.sep).join('/'):'';
          const extension=path.extname(chosen.fsPath).slice(1).toLowerCase();
          const relative=oldRelative&&/^[a-zA-Z0-9_.\-/]+$/.test(oldRelative)?oldRelative:freeName(root,'figures',path.parse(chosen.fsPath).name,extension);
          if(relative!==oldRelative)await vscode.workspace.fs.writeFile(vscode.Uri.file(inTalk(root,relative)),await vscode.workspace.fs.readFile(chosen));
          if(document.version!==msg.version)throw new Error('Presentation changed while selecting the file.');
          const link=/(!\[[^\]]*\]\()([^)]+)(\))/;
          const old=document.getText().slice(cell.contentStart,cell.contentEnd);
          const updated=link.test(old)?old.replace(link,(_m,a,_b,z)=>a+relative+z):`![${cell.kind==='image'?'Image':''}](${relative})`;
          await apply(cell.contentStart,cell.contentEnd,updated,msg.version);
          send();reply('assetUpdated',{message:`Linked ${relative}`});return;
        }
        if(msg.type==='openAsset'){
          const relative=String(msg.path||'').replace(/\\/g,'/');
          if(!/^[a-zA-Z0-9_.\-/]+$/.test(relative)||relative.split('/').some(t=>t==='..'||t==='.'||!t))throw new Error('Invalid local asset path.');
          const root=path.resolve(path.dirname(document.uri.fsPath));
          const target=path.resolve(root,relative);
          if(!target.startsWith(root+path.sep))throw new Error('Asset is outside talk folder.');
          const u=vscode.Uri.file(target);
          if((relative.endsWith('.drawio.svg')||relative.endsWith('.drawio'))&&vscode.extensions.getExtension('hediet.vscode-drawio'))
            await vscode.commands.executeCommand('vscode.openWith',u,'hediet.vscode-drawio-text',vscode.ViewColumn.Beside);
          else if(/\.(?:png|jpe?g|gif|webp|svg)$/i.test(relative))
            await vscode.commands.executeCommand('vscode.open',u,vscode.ViewColumn.Beside);
          else await vscode.window.showTextDocument(u,{viewColumn:vscode.ViewColumn.Beside,preview:false});
          return;
        }
        if(msg.type==='insertCell'){
          if(applying)throw new Error('Another edit is being applied.');
          if(document.version!==msg.version)throw new Error('The document changed; retry the insertion.');
          const source=document.getText();const slides=scanSlides(source).slides;
          const slide=slides[msg.slideIndex];if(!slide)throw new Error('Invalid insertion slide.');
          let snippet='',assets=[],createdCsv='',documentApplied=false;
          const e=source.includes('\r\n')?'\r\n':'\n';
          const wrappers={
            textbox:'::: {.qsd-textbox style="position: absolute; left: 90px; top: 170px; width: 560px; height: 180px; font-size: 25px;"}\n\nNew text\n\n:::',
            markdown:'Add your Markdown text here.',
            card:'::: {.card style="position: absolute; left: 100px; top: 160px; width: 500px; height: 230px; font-size: 24px;"}\n\n[Card title]{.card-heading}\n\nCard body\n\n:::',
            notes:'::: {.notes}\n\nSpeaker notes\n\n:::',
            todo:'<!-- QSD-COMMENT\nNew TODO\n-->',
            equation:'$$\nE = mc^2\n$$',
            table:'| Measure | Result |\n|:---|---:|\n| Baseline | Value |'
          };
          try{
            if(msg.kind==='newslide'||msg.kind==='section'){
              const outcome=insertSlide(source,msg.slideIndex,msg.kind==='section'?'section':'blank');
              await apply(0,source.length,outcome.source,msg.version);documentApplied=true;
            }else{
              if(Object.hasOwn(wrappers,msg.kind))snippet=wrappers[msg.kind];
              else if(msg.kind==='image'){
                // A real fenced image object prevents adjacent images from
                // collapsing into one generic Markdown cell. Each placeholder
                // is unique, so adding image #2 can never modify image #1.
                const root=path.dirname(document.uri.fsPath);
                await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'figures')));
                const name=freeName(root,'figures','image-cell','svg');
                const uri=vscode.Uri.file(inTalk(root,name));
                const placeholder=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" rx="12" fill="#f2f5f8"/><rect x="12" y="12" width="616" height="336" rx="8" fill="none" stroke="#bdc9d5" stroke-dasharray="9 7" stroke-width="3"/><text x="320" y="182" font-family="sans-serif" font-size="27" text-anchor="middle" fill="#718096">Select an image in this cell</text></svg>`;
                await vscode.workspace.fs.writeFile(uri,Buffer.from(placeholder,'utf8'));
                assets.push(uri);
                const ids=[...source.matchAll(/data-qsd-id=["']obj-(\d+)["']/g)].map(m=>Number(m[1]));
                const id='obj-'+(Math.max(0,...ids)+1);
                snippet=`::: {.qsd-image style="position: absolute; left: 100px; top: 160px; width: 760px; height: 430px;" data-qsd-id="${id}"}\n\n![Image](${name})\n\n:::`;
              }
              else if(msg.kind==='chart'){
                const pick=await vscode.window.showQuickPick(chartSupport.TYPES.map(t=>({label:t,description:t})),{title:'Choose chart type'});
                if(!pick)return;
                if(document.version!==msg.version)throw new Error('Document changed while selecting chart type.');
                const root=path.dirname(document.uri.fsPath);
                await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'charts')));
                await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'figures')));
                await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'data')));
                let stem='';for(let n=1;n<10000;n++){
                  const candidate=`chart-cell-${n}`;
                  try{await vscode.workspace.fs.stat(vscode.Uri.file(path.join(root,'charts',`${candidate}.chart.json`)));}
                  catch{stem=candidate;break;}
                }
                if(!stem)throw new Error('Cannot allocate chart filename.');
                const csvRel=`data/${stem}.csv`;createdCsv=csvRel;
                const csvUri=vscode.Uri.file(inTalk(root,csvRel));
                const spec={...chartSupport.makeExample(pick.description),dataFile:csvRel};
                await vscode.workspace.fs.writeFile(csvUri,Buffer.from(csvFromSpec(spec),'utf8'));
                assets.push(csvUri);
                const j=vscode.Uri.file(path.join(root,'charts',`${stem}.chart.json`));
                const v=vscode.Uri.file(path.join(root,'figures',`${stem}.svg`));
                await vscode.workspace.fs.writeFile(j,Buffer.from(JSON.stringify(spec,null,2)+'\n'));
                assets.push(j);
                await vscode.workspace.fs.writeFile(v,Buffer.from(chartSupport.svgFor(spec)));
                assets.push(v);
                snippet=`::: {.qsd-chart .qsd-image style="position: absolute; left: 100px; top: 160px; width: 950px; height: 430px;" data-qsd-chart-spec="charts/${stem}.chart.json"}\n\n![](figures/${stem}.svg)\n\n:::`;
              }else if(msg.kind==='drawio'){
                const root=path.dirname(document.uri.fsPath);
                await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'figures')));
                let name='';for(let n=1;n<10000;n++){
                  const stem=n===1?'diagram-cell':`diagram-cell-${n}`;
                  const candidate=vscode.Uri.file(path.join(root,'figures',`${stem}.drawio.svg`));
                  try{await vscode.workspace.fs.stat(candidate);}catch{name=`figures/${stem}.drawio.svg`;break;}
                }
                if(!name)throw new Error('Cannot allocate Draw.io filename.');
                const svg=vscode.Uri.file(path.join(root,name));
                await vscode.workspace.fs.writeFile(svg,Buffer.from(starterDrawioSvg(),'utf8'));
                assets.push(svg);
                snippet=`::: {.qsd-drawio .qsd-image style="position: absolute; left: 100px; top: 175px; width: 940px; height: 430px;"}\n\n![](${name})\n\n:::`;
              }else throw new Error('Unknown cell type.');
              const insert=(`${e}${e}${snippet.replace(/\n/g,e)}${e}${e}`);
              await apply(slide.end,slide.end,insert,msg.version);documentApplied=true;
              if(msg.kind==='chart'){
                try{await vscode.window.showTextDocument(vscode.Uri.file(inTalk(root,createdCsv)),{viewColumn:vscode.ViewColumn.Beside,preview:false});}
                catch(err){reply('assetError',{message:`Chart inserted, but CSV could not open automatically: ${err.message}`});}
              }
            }
            reply('cellInserted',{slideIndex:msg.slideIndex});send();
          }catch(error){
            if(!documentApplied)await Promise.all(assets.map(a=>vscode.workspace.fs.delete(a,{useTrash:false}).catch(()=>{})));
            throw error;
          }
          return;
        }
        if(!['cellContent','cellTitle','cellProperties'].includes(msg.type))return;
        applying++;
        try{await queueWrite(document,()=>commitCell(msg));}finally{applying--;}
      }catch(error){
        reply('cellError',{key:msg.key||'',message:String(error.message||error)});
      }
    });
    const viewChange=panel.onDidChangeViewState?.(()=>{
      if(panel.active)void pendingWrites(document).then(send);
    });
    panel.onDidDispose(()=>{
      viewChange?.dispose();
      disposed=true;clearTimeout(timer);onMessage.dispose();change.dispose();onCsvSave?.dispose();
      // A blur commit may already be running. Wait for its acknowledgement
      // before deciding which staged fields still need to be written.
      if(drafts.size)void queueWrite(document,async()=>{
        for(const draft of drafts.values()){
          try{await commitCell(draft);}
          catch(error){
            vscode.window.showErrorMessage('Slide Cells: '+error.message);
            void openRecovery(vscode,draft.content);
          }
        }
      });
      if(this.panels.get(key)===panel)this.panels.delete(key);
      this.pendingOverview.delete(key);
    });
  }
}
module.exports={CellEditorProvider,html};
