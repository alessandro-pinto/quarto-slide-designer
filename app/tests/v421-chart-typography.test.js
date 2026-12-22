'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qsd-chart-fonts-'));
process.env.QSD_PROJECT_ROOT=tmp;
const c=require('../chartSupport');
const a=require('../mcp/authoring');
const m=require('../mcp/chartAuthoring');
const size={title:38,subtitle:24,axis:29,tick:23,legend:28,value:32};
const textByKey={title:'Result title',subtitle:'Experiment subtitle',axis:'Collision rate (%)',tick:'10',legend:'Persistent omissions',value:'59.5'};
async function test(){
 try{
  assert.deepEqual(c.DEFAULT_TYPOGRAPHY,{title:30,subtitle:19,axis:22,tick:19,legend:20,value:20});
  for(const type of c.TYPES){
    const ex={...c.makeExample(type),subtitle:'Experiment subtitle',xLabel:'Measurement',typography:size};
    const valid=c.validate(ex);
    assert.deepEqual(valid.typography,size);
    const svg=c.svgFor(ex);
    assert(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert(svg.includes('font-size="38"'),`${type}: custom title font missing`);
    assert(svg.includes('font-size="24"'),`${type}: custom subtitle font missing`);
    assert(svg.includes('font-size="23"'),`${type}: custom tick font missing`);
    if(type!=='heatmap')assert(svg.includes('font-size="29"'),`${type}: custom axis font missing`);
    if(['line','scatter','grouped_bar','stacked_bar'].includes(type))assert(svg.includes('font-size="28"'),`${type}: custom legend font missing`);
    if(['bar','stacked_bar','heatmap'].includes(type))assert(svg.includes('font-size="32"'),`${type}: custom value labels missing`);
    const defaults=c.validate(c.makeExample(type));
    assert.deepEqual(defaults.typography,c.DEFAULT_TYPOGRAPHY,`${type}: legacy charts get defaults`);
  }
  const legacy={...c.makeExample('line')};
  assert.deepEqual(c.validate({...legacy,typography:{axis:32}}).typography,{...c.DEFAULT_TYPOGRAPHY,axis:32});
  for(const bad of [null,[],"large",{title:'36'},{axis:9},{axis:65},{axis:22.5},{something:21}])
    assert.throws(()=>c.validate({...legacy,typography:bad}),/typography/i);
  let result=await a.createTalk({file:'talk.qmd',title:'Typography test'});
  const chartSpec={...c.makeExample('line'),subtitle:'Experiment subtitle',typography:size};
  result=await m.addChart({file:'talk.qmd',slideIndex:1,expectedSha256:result.sha256,spec:chartSpec});
  const qmdBefore=fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8');
  const info=await m.chartInfo({file:'talk.qmd',expectedSha256:result.sha256,specPath:result.chartSpec});
  assert.deepEqual(info.spec.typography,size);
  const next={...info.spec,typography:{...info.spec.typography,tick:35,value:39}};
  const up=await m.updateChart({file:'talk.qmd',expectedSha256:result.sha256,specPath:result.chartSpec,expectedChartSha256:info.chartSha256,spec:next});
  assert.equal(fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8'),qmdBefore);
  assert.match(fs.readFileSync(path.join(tmp,up.figure),'utf8'),/font-size="35"/);
  assert.deepEqual(c.safeParse(fs.readFileSync(path.join(tmp,up.specPath),'utf8')).typography,next.typography);
  assert(a.validate({file:'talk.qmd'}).valid);
  const html=fs.readFileSync(path.join(root,'extension.js'),'utf8');
  const js=fs.readFileSync(path.join(root,'media','designer.js'),'utf8');
  const css=fs.readFileSync(path.join(root,'media','designer.css'),'utf8');
  for(const field of ['Title','Subtitle','Axis','Tick','Legend','Value']){
    assert(html.includes(`id="chartFont${field}"`),`chart form ${field}`);
    assert(js.includes(`els.chartFont${field}`),`chart controller ${field}`);
  }
  assert(html.includes('qsd-chart-editor-body'));
  assert(css.includes('padding:18px 30px 26px'));
  const guide=fs.readFileSync(path.join(root,'mcp','AUTHORING-GUIDE.md'),'utf8');
  for(const key of Object.keys(size))assert(guide.includes(key));
  console.log('V4.2.1: all 8 renderer types, editable font sizes, strict validation, MCP persistence, UI fields and padded form passed');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
test().catch(e=>{console.error(e);process.exitCode=1});
