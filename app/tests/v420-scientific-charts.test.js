'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qsd-chart-test-'));
process.env.QSD_PROJECT_ROOT=tmp;
const c=require('../chartSupport'),a=require('../mcp/authoring'),m=require('../mcp/chartAuthoring');
function editorParse(src){
  const js=fs.readFileSync(path.join(root,'media','designer.js'),'utf8');
  const start=js.indexOf('  function emptyModel()'),end=js.indexOf('  function applyPresentationCss()',start),registryStart=js.indexOf('  const CARD_TEMPLATES'),registryEnd=js.indexOf('  const FRAGMENT_EFFECTS',registryStart);
  assert(start>0 && end>start);
  return new Function(`const FRAGMENT_EFFECTS=['fade-up','fade-down','fade-left','fade-right','grow'];let nextId=1;const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));const numberOr=(x,d)=>x==null||x===''?d:Number(x);const normalizeHexColor=x=>x;${js.slice(registryStart,registryEnd)}${js.slice(start,end)}return parseDocument;`)()(src);
}
async function run(){
 try{
  for(const type of c.TYPES){const svg=c.svgFor(c.makeExample(type));assert.match(svg,/^<svg/);assert.match(svg,/<\/svg>$/);assert(!svg.includes('NaN'));}
  assert.throws(()=>c.svgFor({type:'pie',data:[{x:1}]}),/Unsupported/);
  assert.throws(()=>c.safeParse('not JSON'));
  assert.equal(c.svgPathFor('charts/benchmark.chart.json'),'figures/benchmark.svg');
  assert.equal(c.safeChartPath('../escape.chart.json'),null);
  let cr=await a.createTalk({file:'talk.qmd',title:'Scientific results'});let hash=cr.sha256;
  cr=await m.addChart({file:'talk.qmd',expectedSha256:hash,slideIndex:1,spec:c.makeExample('stacked_bar'),geometry:{x:80,y:155,width:780,height:380}});hash=cr.sha256;
  assert(fs.existsSync(path.join(tmp,cr.chartSpec)));
  const chartId=cr.objectId;const first=fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8');
  assert(first.includes(`data-qsd-chart-spec="${cr.chartSpec}"`));
  const parsed=editorParse(first);assert.equal(parsed.slides[0].objects[0].type,'chart');
  assert.equal(parsed.slides[0].objects[0].chartSpec,cr.chartSpec);
  assert.equal(parsed.slides[0].objects[0].id,chartId);
  const info=await m.chartInfo({file:'talk.qmd',expectedSha256:hash,specPath:cr.chartSpec});
  const nextSpec={...info.spec,title:'Changed chart',data:info.spec.data.map(r=>({...r,collision:(r.collision||0)+1}))};
  let up=await m.updateChart({file:'talk.qmd',expectedSha256:hash,specPath:cr.chartSpec,expectedChartSha256:info.chartSha256,spec:nextSpec});
  assert.equal(fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8'),first,'Changing chart data must not rewrite .qmd');
  assert.match(fs.readFileSync(path.join(tmp,up.figure),'utf8'),/Changed chart/);
  await assert.rejects(m.updateChart({file:'talk.qmd',expectedSha256:hash,specPath:cr.chartSpec,expectedChartSha256:info.chartSha256,spec:nextSpec}),/Chart source changed/);
  const valid=a.validate({file:'talk.qmd'});assert.equal(valid.valid,true,JSON.stringify(valid.issues));
  assert(!valid.issues.some(i=>i.message.includes('out of date')));
  const layouts=['chart_metrics','metric_columns','outcomes_evidence'];
  for(const layout of layouts){cr=await m.addScientificSlide({file:'talk.qmd',expectedSha256:hash,layout,title:`Layout ${layout}`,subtitle:'Diagnostic observables',takeaway:'Testable conclusion.',notes:'Explain the evidence.'});hash=cr.sha256;}
  const doc=fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8');
  const slides=editorParse(doc).slides;
  assert.equal(slides.length,4,JSON.stringify(slides.map(s=>s.title)));
  for(const slide of slides.slice(1)){
    assert.equal(slide.notes,'Explain the evidence.');
    assert.match(slide.comment,/Replace example chart data/);
    assert(slide.objects.some(o=>o.type==='chart'));
    assert(slide.objects.some(o=>o.type==='textbox'));
  }
  const verify=a.validate({file:'talk.qmd'});assert(verify.valid,JSON.stringify(verify.issues));
  assert.equal(verify.slides,4);
  // Confirm old card, math, notes, and copy APIs remain present in the same parser.
  assert.equal(typeof a.makeMath,'function');assert.equal(typeof a.setNotes,'function');
  const server=fs.readFileSync(path.join(root,'mcp','server.js'),'utf8');
  for(const name of ['qsd_add_chart','qsd_get_chart','qsd_update_chart','qsd_add_scientific_slide'])assert(server.includes(name));
  const web=fs.readFileSync(path.join(root,'media','designer.js'),'utf8');
  for(const name of ['showChartGallery','showScientificLayoutGallery','saveChartEditor','insertScientificLayout'])assert(web.includes(name));
  console.log('V4.2 chart renderer + MCP + visual parser round-trip + all three scientific layouts passed');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
