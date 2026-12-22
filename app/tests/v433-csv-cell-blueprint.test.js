'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const chart=require('../chartSupport');
const {parseCsv,csvFromSpec,linkedChart,safeLocalPath}=require('../composerCsv');
const {parseCells}=require('../composerCells');
const {insertSlide}=require('../composerSupport');
const {copySlideAssets}=require('../composerAssets');
const {CellEditorProvider}=require('../composerCellEditor');
(async()=>{
  const example=chart.makeExample('bar');
  const original='metric,value\n"Agent, A",0.000044\nAgent B,0.028889\n';
  assert.deepEqual(parseCsv(original).rows,[{metric:'Agent, A',value:0.000044},{metric:'Agent B',value:0.028889}]);
  const imported=linkedChart(example,'data/hardware.csv',original);
  assert.equal(imported.dataFile,'data/hardware.csv');
  assert.equal(chart.validate(imported).dataFile,'data/hardware.csv');
  assert(chart.svgFor(imported).includes('0.028889'));
  assert.deepEqual(parseCsv(csvFromSpec(imported)).rows,imported.data);
  assert.throws(()=>parseCsv('metric,value\n"unterminated,2'),/Unclosed/);
  assert.throws(()=>parseCsv('metric,metric\na,4'),/Duplicate/);
  assert.throws(()=>safeLocalPath('/tmp/talk','../secrets.csv','csv'),/Invalid/);
  assert.throws(()=>safeLocalPath('/tmp/talk','/etc/passwd.csv','csv'),/Invalid/);
  const imageCells=parseCells('## A\n\n::: {.qsd-image style="left: 20px;"}\n\n![](figures/a.png)\n\n:::\n');
  assert.equal(imageCells.cells.find(c=>c.image==='figures/a.png').kind,'image');
  const src='# Background\n\nOverview\n\n## Results\n\nSome text\n';
  const sections=parseCells(src);assert.equal(sections.cells.find(c=>c.key==='0:heading').kind,'section');
  const newSection=insertSlide(src,1,'section').source;
  assert.deepEqual(parseCells(newSection).slides.map(s=>s.level),[1,2,1]);
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'qsd-v433-'));
  try{
    const root=path.join(tmp,'talk');await fs.mkdir(path.join(root,'charts'),{recursive:true});await fs.mkdir(path.join(root,'figures'));
    const talk=path.join(root,'talk.qmd');
    const specPath=path.join(root,'charts','example.chart.json');const svgPath=path.join(root,'figures','example.svg');
    await fs.writeFile(specPath,JSON.stringify(example));await fs.writeFile(svgPath,chart.svgFor(example));
    let text='## Results\n\n::: {.qsd-chart .qsd-image data-qsd-chart-spec="charts/example.chart.json"}\n\n![](figures/example.svg)\n\n:::\n';
    await fs.writeFile(talk,text);
    const doc={uri:{scheme:'file',fsPath:talk,toString(){return talk}},version:1,isDirty:false,getText(){return text},
      async save(){await fs.writeFile(talk,text);this.isDirty=false;return true;},
      positionAt(o){const t=text.slice(0,o).split('\n');return {line:t.length-1,character:t.at(-1).length}},
      offsetAt(pos){return text.split('\n').slice(0,pos.line).reduce((sum,line)=>sum+line.length+1,0)+pos.character}};
    const recv=[],posted=[],saves=[],changes=[];let opened='',picked;
    const panel={viewColumn:1,webview:{cspSource:'qsd-local',asWebviewUri(u){return {toString:()=>`qsd://${u.fsPath}`}},postMessage(m){posted.push(m);return Promise.resolve()},onDidReceiveMessage(fn){recv.push(fn);return {dispose(){}}}},onDidDispose(){}};
    class WorkspaceEdit{replace(u,r,v){this.range=r;this.replacement=v;}}
    const u=p=>({scheme:'file',fsPath:p,toString(){return p}});
    const vscode={ViewColumn:{Active:1,One:1,Beside:2},Uri:{file:u,joinPath:(uri,...parts)=>u(path.join(uri.fsPath,...parts))},Range:class{constructor(a,b){this.start=a;this.end=b}},WorkspaceEdit,
      workspace:{onDidChangeTextDocument(fn){changes.push(fn);return {dispose(){}}},onDidSaveTextDocument(fn){saves.push(fn);return {dispose(){}}},
        async applyEdit(e){const a=doc.offsetAt(e.range.start),b=doc.offsetAt(e.range.end);text=text.slice(0,a)+e.replacement+text.slice(b);doc.version++;changes.forEach(fn=>fn({document:doc}));return true},
        fs:{async createDirectory(u){await fs.mkdir(u.fsPath,{recursive:true})},async readFile(u){return fs.readFile(u.fsPath)},async writeFile(u,b){await fs.writeFile(u.fsPath,b)},async stat(u){return fs.stat(u.fsPath)}}},
      window:{showOpenDialog:async()=>picked?[u(picked)]:undefined,showQuickPick:async()=>({description:'bar'}),async showTextDocument(uri){opened=uri.fsPath}},
      commands:{executeCommand:async()=>{}},extensions:{getExtension:()=>null}};
    const provider=new CellEditorProvider(vscode,{extensionUri:u('/tmp/qsd-ext')});
    await provider.resolveCustomTextEditor(doc,panel);
    const dispatch=async msg=>{for(const fn of recv)await fn(msg)};
    await dispatch({type:'cellReady'});
    let c=posted.filter(m=>m.type==='cells').at(-1).cells.find(x=>x.kind==='chart');assert(c);
    assert.equal(c.csvFile,'');
    await dispatch({type:'chartCsv',key:c.key,version:doc.version,action:'edit'});
    assert(opened.endsWith('.csv'));assert.equal(await fs.readFile(opened,'utf8'),csvFromSpec(example));
    const attached=JSON.parse(await fs.readFile(specPath,'utf8'));
    assert(attached.dataFile.startsWith('data/'));
    const csv=path.join(root,attached.dataFile);
    await fs.writeFile(csv,original);
    for(const fn of saves)await fn({uri:u(csv)});
    assert.equal(JSON.parse(await fs.readFile(specPath,'utf8')).data[0].value,0.000044);
    assert((await fs.readFile(svgPath,'utf8')).includes('0.028889'));
    await dispatch({type:'chartCsv',key:c.key,version:doc.version,action:'edit'});
    assert.equal(opened,csv);
    picked=path.join(tmp,'new.csv');await fs.writeFile(picked,'metric,value\nAlpha,4\nBeta,5\n');
    await dispatch({type:'chartCsv',key:c.key,version:doc.version,action:'browse'});
    assert.equal(JSON.parse(await fs.readFile(specPath,'utf8')).data[1].value,5);
    assert(JSON.parse(await fs.readFile(specPath,'utf8')).dataFile.startsWith('data/'));
    await dispatch({type:'insertCell',kind:'section',slideIndex:0,version:doc.version});
    assert(parseCells(text).slides.some(s=>s.level===1));
    await dispatch({type:'insertCell',kind:'chart',slideIndex:0,version:doc.version});
    assert(opened.endsWith('.csv'),'New chart automatically opens its editable CSV');
    assert((await fs.readFile(opened,'utf8')).startsWith('metric,value'));
    assert(text.includes('data-qsd-chart-spec="charts/chart-cell-1.chart.json"'));
    // The import operation carries CSV, JSON, and regenerated SVG together.
    const dst=path.join(tmp,'other');await fs.mkdir(dst);await fs.mkdir(path.join(dst,'figures'));await fs.mkdir(path.join(dst,'charts'));
    const copied=await copySlideAssets({},u(talk),u(path.join(dst,'talk.qmd')),text);
    const importedSpecRel=copied.raw.match(/data-qsd-chart-spec="([^"]+)"/)[1];
    const importedSpec=JSON.parse(await fs.readFile(path.join(dst,importedSpecRel),'utf8'));
    assert(importedSpec.dataFile.startsWith('data/'));
    assert((await fs.readFile(path.join(dst,importedSpec.dataFile),'utf8')).includes('Alpha'));
    console.log('V4.3.3 CSV creation/edit/browse/auto SVG generation, safe import, section insertion and source sync passed');
  }finally{await fs.rm(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
