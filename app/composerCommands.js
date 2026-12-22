'use strict';
const {queueWrite}=require('./documentSync');
const path=require('node:path');
const chartSupport=require('./chartSupport');
const {csvFromSpec}=require('./composerCsv');
const {starterDrawioSvg}=require('./drawioSupport');

const SLASH_ITEMS=[
  {label:'Overview',detail:'Navigate, reorder, import and manage slides',kind:'command'},
  {label:'New slide',detail:'Insert a new slide heading',snippet:'\n\n## ${1:Slide title}\n\n$0'},
  {label:'Text box',detail:'Native editable text object',snippet:'\n\n::: {.qsd-textbox style="position: absolute; left: 100px; top: 170px; width: 540px; height: 190px; font-size: 26px;"}\n\n${1:Start typing here.}\n\n:::\n\n$0'},
  {label:'Chart',detail:'Create an editable scientific chart and its assets',kind:'chart'},
  {label:'Draw.io diagram',detail:'Create an editable native Draw.io SVG',kind:'drawio'},
  {label:'Two columns',detail:'Insert a native Quarto columns layout',snippet:'\n\n:::: {.columns}\n::: {.column width="50%"}\n${1:Left content}\n:::\n::: {.column width="50%"}\n${2:Right content}\n:::\n::::\n\n$0'},
  {label:'Card',detail:'Insert a formatted card',snippet:'\n\n::: {.card style="position: absolute; left: 95px; top: 170px; width: 500px; height: 220px; font-size: 24px;"}\n\n[${1:Card title}]{.card-heading}\n\n${2:Card content}\n\n:::\n\n$0'},
  {label:'Equation',detail:'Insert editable LaTeX equation',snippet:'\n\n$$\n${1:E = mc^2}\n$$\n\n$0'},
  {label:'Definition',detail:'Native Quarto definition with reference',snippet:'\n\n::: {#def-${1:term}}\n## ${2:Term}\n\n${3:Definition text}\n:::\n\n$0'},
  {label:'Image',detail:'Insert a Markdown image',snippet:'\n\n![${1:Caption}](${2:figures/image.svg})\n\n$0'},
  {label:'Table',detail:'Insert a Markdown table',snippet:'\n\n| ${1:Measure} | ${2:Result} |\n|:---|---:|\n| ${3:Baseline} | ${4:Value} |\n\n$0'},
  {label:'Speaker notes',detail:'Insert a Quarto speaker-notes block',snippet:'\n\n::: {.notes}\n${1:Speaker notes}\n:::\n\n$0'},
  {label:'TODO',detail:'Add a slide TODO comment',snippet:'\n\n<!-- QSD-COMMENT\n${1:What needs to be done?}\n-->\n\n$0'},
  {label:'Citation',detail:'Insert a Quarto citation',snippet:'[@${1:citation-key}]$0'},
  {label:'Section',detail:'Insert a section heading',snippet:'\n\n# ${1:Section title}\n\n$0'}
];
function completionPrefix(vscode,document,position) {
  if(!document.fileName.toLowerCase().endsWith('.qmd'))return null;
  const line=document.lineAt(position.line).text.slice(0,position.character);
  const m=line.match(/(^|\s)(\/{1,2}[a-zA-Z -]*)$/);
  if(!m)return null;
  // Don't offer slash commands within ordinary fenced code. The Markdown
  // document remains authoritative; no source is changed until selection.
  const preceding=document.getText(new vscode.Range(0,0,position.line,0));
  if((preceding.match(/^\s*(`{3,}|~{3,})/gm)||[]).length%2)return null;
  return {start:position.character-m[2].length, text:m[2]};
}
function registerSlashCommands(vscode,context,openOverview) {
  const insertAtCursor=(editor,source,expectedVersion)=>queueWrite(editor.document,async()=>{
    if(editor.document.version!==expectedVersion)throw new Error('The slide changed while selecting a command. Please try again.');
    const edit=new vscode.WorkspaceEdit();
    edit.insert(editor.document.uri,editor.selection.active,source);
    if(!await vscode.workspace.applyEdit(edit))throw new Error('Could not insert the source block.');
  });
  const newAssetName=async(doc,dir,base)=>{
    const root=path.dirname(doc.uri.fsPath);
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,dir)));
    for(let n=1;n<10000;n++){
      const name=`${base}-${n}`;
      const uri=vscode.Uri.file(path.join(root,dir,name));
      try{await vscode.workspace.fs.stat(uri);}catch{return name;}
    }
    throw new Error('No available asset filename.');
  };
  context.subscriptions.push(vscode.languages.registerCompletionItemProvider(
    [{pattern:'**/*.qmd',scheme:'file'},{pattern:'**/*.qmd',scheme:'untitled'}],
    {provideCompletionItems(document,position){
      const pre=completionPrefix(vscode,document,position);
      if(!pre)return undefined;
      const range=new vscode.Range(position.line,pre.start,position.line,position.character);
      return SLASH_ITEMS.map((entry,index)=>{
        const item=new vscode.CompletionItem(entry.label,
          entry.kind==='command'?vscode.CompletionItemKind.Module:vscode.CompletionItemKind.Snippet);
        item.detail=entry.detail;
        item.sortText=String(index).padStart(3,'0');
        item.filterText=(pre.text.startsWith('//') ? '//' : '/')+entry.label;
        item.range=range;
        item.insertText=entry.snippet?new vscode.SnippetString(entry.snippet):'';
        if(entry.kind==='command')item.command={command:'quartoSlideDesigner.v3.overview',title:'Open Slide Overview',arguments:[document.uri]};
        if(entry.kind==='chart')item.command={command:'quartoSlideDesigner.v3.insertChart',title:'Create chart',arguments:[document.uri]};
        if(entry.kind==='drawio')item.command={command:'quartoSlideDesigner.v3.insertDrawio',title:'Create Draw.io diagram',arguments:[document.uri]};
        return item;
      });
    }},'/'));

  context.subscriptions.push(vscode.commands.registerCommand('quartoSlideDesigner.v3.overview',async uri=>{
    const editor=vscode.window.activeTextEditor;
    const target=uri || (editor?.document.fileName.endsWith('.qmd')?editor.document.uri:null);
    if(!target){vscode.window.showInformationMessage('Open a .qmd file in the text editor to use Slide Overview.');return;}
    await openOverview(target,editor?.viewColumn ?? vscode.ViewColumn.One);
  }));
  context.subscriptions.push(vscode.commands.registerCommand('quartoSlideDesigner.v3.insertChart',async uri=>{
    const editor=vscode.window.activeTextEditor;
    if(!editor || editor.document.uri.toString()!==uri.toString()){
      vscode.window.showWarningMessage('Focus the .qmd Markdown editor, then try /chart again.');return;
    }
    const version=editor.document.version;
    const choices=chartSupport.TYPES.map(type=>({label:type.replace(/_/g,' '),description:type}));
    const selected=await vscode.window.showQuickPick(choices,{title:'Insert an editable chart',placeHolder:'Choose a chart type'});
    if(!selected)return;
    try{
      const type=selected.description;
      const root=path.dirname(editor.document.uri.fsPath);
      const stem=await (async()=>{for(let n=1;n<10000;n++){
        const name=`chart-${n}`;
        try{await vscode.workspace.fs.stat(vscode.Uri.file(path.join(root,'charts',`${name}.chart.json`)));}
        catch{return name;}
      }throw new Error('No chart filename available');})();
      const spec={...chartSupport.makeExample(type),dataFile:`data/${stem}.csv`};
      const raw=JSON.stringify(spec,null,2)+'\n';
      const svg=chartSupport.svgFor(spec);
      if(editor.document.version!==version)throw new Error('Source changed; no chart inserted.');
      await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'charts')));
      await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'figures')));
      await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'data')));
      const csvUri=vscode.Uri.file(path.join(root,'data',`${stem}.csv`));
      const jsonUri=vscode.Uri.file(path.join(root,'charts',`${stem}.chart.json`));
      const svgUri=vscode.Uri.file(path.join(root,'figures',`${stem}.svg`));
      await vscode.workspace.fs.writeFile(csvUri,Buffer.from(csvFromSpec(spec)));
      await vscode.workspace.fs.writeFile(jsonUri,Buffer.from(raw));
      await vscode.workspace.fs.writeFile(svgUri,Buffer.from(svg));
      try{
        await insertAtCursor(editor,`\n\n::: {.qsd-chart .qsd-image style="position: absolute; left: 100px; top: 180px; width: 1000px; height: 440px; font-size: 20px;" data-qsd-chart-spec="charts/${stem}.chart.json"}\n\n![](figures/${stem}.svg)\n\n:::\n\n`,version);
        await vscode.window.showTextDocument(csvUri,{viewColumn:vscode.ViewColumn.Beside,preview:false});
        vscode.window.showInformationMessage(`Chart inserted. Edit data/${stem}.csv and save to refresh the chart.`);
      }catch(error){await vscode.workspace.fs.delete(jsonUri,{useTrash:false}).catch(()=>{});await vscode.workspace.fs.delete(svgUri,{useTrash:false}).catch(()=>{});await vscode.workspace.fs.delete(csvUri,{useTrash:false}).catch(()=>{});throw error;}
    }catch(error){vscode.window.showErrorMessage(`Insert chart: ${error.message||error}`);}
  }));
  context.subscriptions.push(vscode.commands.registerCommand('quartoSlideDesigner.v3.insertDrawio',async uri=>{
    const editor=vscode.window.activeTextEditor;
    if(!editor || editor.document.uri.toString()!==uri.toString()){
      vscode.window.showWarningMessage('Focus the .qmd Markdown editor, then try /drawio again.');return;
    }
    const version=editor.document.version;
    try{
      const root=path.dirname(editor.document.uri.fsPath);
      await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root,'figures')));
      let stem='diagram';
      for(let n=1;n<10000;n++){
        const name=n===1?'diagram':`diagram-${n}`;
        try{await vscode.workspace.fs.stat(vscode.Uri.file(path.join(root,'figures',`${name}.drawio.svg`)));}
        catch{stem=name;break;}
      }
      if(editor.document.version!==version)throw new Error('Source changed; diagram not inserted.');
      const relative=`figures/${stem}.drawio.svg`,target=vscode.Uri.file(path.join(root,relative));
      await vscode.workspace.fs.writeFile(target,Buffer.from(starterDrawioSvg(),'utf8'));
      try{
        await insertAtCursor(editor,`\n\n::: {.qsd-drawio .qsd-image style="position: absolute; left: 100px; top: 170px; width: 930px; height: 430px; font-size: 20px;"}\n\n![](${relative})\n\n:::\n\n`,version);
      }catch(error){await vscode.workspace.fs.delete(target,{useTrash:false}).catch(()=>{});throw error;}
      if(vscode.extensions.getExtension('hediet.vscode-drawio'))
        await vscode.commands.executeCommand('vscode.openWith',target,'hediet.vscode-drawio-text',vscode.ViewColumn.Beside);
      else vscode.window.showInformationMessage(`Inserted editable ${relative}. Install Draw.io Integration to edit visually.`);
    }catch(error){vscode.window.showErrorMessage(`Insert Draw.io: ${error.message||error}`);}
  }));
}
module.exports={registerSlashCommands,SLASH_ITEMS,completionPrefix};
