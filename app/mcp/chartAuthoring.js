'use strict';
const fs=require('node:fs');
const fsp=fs.promises;
const path=require('node:path');
const crypto=require('node:crypto');
const core=require('./authoring');
const charts=require('../chartSupport');
const sha=core.sha256;
function paths(relative){
  const spec=charts.safeChartPath(relative);
  if(!spec)throw new Error('Expected charts/name.chart.json.');
  return {spec,source:path.join(core.projectRoot(),spec),svgRel:charts.svgPathFor(spec),svg:path.join(core.projectRoot(),charts.svgPathFor(spec))};
}
function assertFresh(file,expected){
  core.assert(/^[a-f0-9]{64}$/i.test(expected||''),'expectedSha256 required from qsd_project_info.');
  core.assert(sha(fs.readFileSync(core.nameToFile(file),'utf8'))===expected,'The .qmd changed; stop and inspect the latest state.');
}
async function chartFiles(spec){
  const data=charts.validate(spec),root=core.projectRoot();
  for(const name of ['charts','figures']){
    const dir=path.join(root,name); await fsp.mkdir(dir,{recursive:true});
    core.assert(fs.realpathSync(dir)===dir,'Chart directories must not be symlinks.');
  }
  let p;
  for(let i=1;i<20000;i++){
    const stem=`chart-${i}`;
    const candidate=paths(`charts/${stem}.chart.json`);
    if(!fs.existsSync(candidate.source)&&!fs.existsSync(candidate.svg)){p=candidate;break;}
  }
  core.assert(p,'Could not find a free chart filename.');
  const json=JSON.stringify(data,null,2)+'\n';
  await fsp.writeFile(p.source,json,{flag:'wx'});
  try{await fsp.writeFile(p.svg,charts.svgFor(data),{flag:'wx'});}
  catch(e){await fsp.rm(p.source,{force:true});throw e;}
  return {...p,json,sha256:sha(json)};
}
async function chartInfo(a){
  const file=a.file||'talk.qmd';assertFresh(file,a.expectedSha256);
  const p=paths(a.specPath);
  const raw=await fsp.readFile(p.source,'utf8');
  return {specPath:p.spec,figure:p.svgRel,spec:charts.safeParse(raw),chartSha256:sha(raw),file,sha256:a.expectedSha256};
}
async function addChart(a){
  const file=a.file||'talk.qmd';assertFresh(file,a.expectedSha256);
  const asset=await chartFiles(a.spec||charts.makeExample(a.type||'line'));
  try{
    let id;
    const result=await core.modify(file,a.expectedSha256,before=>{
      id=core.nextObjectId(before);
      const object=core.makeVisual({kind:'chart',content:asset.svgRel,specPath:asset.spec,geometry:a.geometry},id);
      return core.applyInsertion(before,a.slideIndex,object);
    });
    return {...result,objectId:id,chartSpec:asset.spec,figure:asset.svgRel,chartSha256:asset.sha256};
  }catch(e){await fsp.rm(asset.source,{force:true});await fsp.rm(asset.svg,{force:true});throw e;}
}
async function updateChart(a){
  const file=a.file||'talk.qmd';assertFresh(file,a.expectedSha256);
  const p=paths(a.specPath);
  const existing=await fsp.readFile(p.source,'utf8');
  core.assert(/^[a-f0-9]{64}$/i.test(a.expectedChartSha256||'')&&sha(existing)===a.expectedChartSha256,'Chart source changed; reopen the chart before editing.');
  const data=charts.validate(a.spec),svg=charts.svgFor(data),raw=JSON.stringify(data,null,2)+'\n';
  const backupDir=path.join(core.projectRoot(),'.qsd','mcp-backups');
  await fsp.mkdir(backupDir,{recursive:true});
  const backup=path.join(backupDir,path.basename(p.source)+'.'+Date.now()+'.'+sha(existing).slice(0,12)+'.bak');
  await fsp.writeFile(backup,existing,{flag:'wx'});
  const after=await fsp.readFile(p.source,'utf8');
  core.assert(sha(after)===a.expectedChartSha256,'Chart source changed while saving. Nothing modified.');
  await fsp.writeFile(p.source,raw);
  await fsp.writeFile(p.svg,svg);
  return {file,sha256:a.expectedSha256,specPath:p.spec,figure:p.svgRel,chartSha256:sha(raw),backup:path.relative(core.projectRoot(),backup)};
}
function textbox(id,x,y,w,h,body,fontSize=23){return core.makeVisual({kind:'textbox',content:body,geometry:{x,y,width:w,height:h,fontSize}},id);}
async function addScientificSlide(a){
  const file=a.file||'talk.qmd';assertFresh(file,a.expectedSha256);
  const names={chart_metrics:['line'],metric_columns:['bar','bar'],outcomes_evidence:['stacked_bar']};
  core.assert(names[a.layout],'Layout must be chart_metrics, metric_columns, or outcomes_evidence.');
  const chartSpecs=Array.isArray(a.chartSpecs)?a.chartSpecs:[];
  const created=[];
  try{
    for(let i=0;i<names[a.layout].length;i++)created.push(await chartFiles(chartSpecs[i]||charts.makeExample(names[a.layout][i])));
    const result=await core.modify(file,a.expectedSha256,before=>{
      const scan=core.scan(before),after=a.afterSlide===undefined?scan.slides.length:Number(a.afterSlide);
      core.assert(Number.isInteger(after)&&after>=0&&after<=scan.slides.length,'Invalid afterSlide position.');
      const title=String(a.title||'Scientific results').trim(),subtitle=String(a.subtitle||'Experiments and diagnostic observables');
      const takeaway=String(a.takeaway||'Replace example numbers and verify this conclusion.');
      core.assert(title.length>0&&title.length<180&&!/[\n{}]/.test(title),'Invalid slide title.');
      let seq=Number((core.nextObjectId(before).match(/\d+/)||[])[0]||1);
      const id=()=>`obj-${seq++}`;
      const out=[`## ${title}`,'',textbox(id(),48,85,1150,34,subtitle,20),''];
      const t=(x,y,w,h,text,font=22)=>out.push(textbox(id(),x,y,w,h,text,font),'');
      const ch=(index,x,y,w,h)=>out.push(core.makeVisual({kind:'chart',content:created[index].svgRel,specPath:created[index].spec,geometry:{x,y,width:w,height:h}},id()),'');
      if(a.layout==='chart_metrics'){
        ch(0,48,170,635,396);t(721,175,485,43,'**Key metrics**',27);
        const metrics=Array.isArray(a.metrics)?a.metrics:[];
        t(721,252,475,95,metrics[0]?`**${metrics[0].value||''}**\n\n${metrics[0].label||''}`:'**XX%**\n\nReplace with measured metric 1',28);
        t(721,375,475,95,metrics[1]?`**${metrics[1].value||''}**\n\n${metrics[1].label||''}`:'**YY%**\n\nReplace with measured metric 2',28);
      }else if(a.layout==='metric_columns'){
        t(48,126,552,48,'**Interface A**',25);t(650,126,552,48,'**Interface B**',25);
        ch(0,48,187,545,378);ch(1,650,187,545,378);
      }else{
        t(48,129,570,44,'**Closed-loop outcomes**',25);t(650,129,550,44,'**Failure evidence**',25);
        ch(0,48,188,570,370);
        t(655,201,542,150,'**Collision: inaccurate geometry**\n\nReplace with a linked screenshot.',22);
        t(655,391,542,148,'**Timeout: false map entries**\n\nReplace with a linked screenshot.',22);
      }
      out.push(`::: {.qsd-shape style="position: absolute; left: 48px; top: 597px; width: 1152px; height: 2px;" data-qsd-id="${id()}" data-shape="rectangle" data-fill="#9caeb9" data-stroke="none" data-stroke-width="0"}\n\n:::`, '');
      t(48,613,1150,50,`**Takeaway:** ${takeaway}`,22);
      out.push('<!-- QSD-COMMENT','Replace example chart data and validate all claims.','-->','',
        '::: {.notes}',String(a.notes||'Explain the experimental setup and emphasize the failure mechanism.'),':::','');
      const pos=after===0?scan.slides[0]?.start??scan.lines.length:scan.slides[after-1]?.end??scan.lines.length;
      scan.lines.splice(pos,0,'',...out,'');return scan.lines.join(scan.eol);
    });
    return {...result,layout:a.layout,charts:created.map(p=>({specPath:p.spec,figure:p.svgRel,chartSha256:p.sha256}))};
  }catch(e){for(const p of created){await fsp.rm(p.source,{force:true}).catch(()=>{});await fsp.rm(p.svg,{force:true}).catch(()=>{});}throw e;}
}
module.exports={chartInfo,addChart,updateChart,addScientificSlide};
