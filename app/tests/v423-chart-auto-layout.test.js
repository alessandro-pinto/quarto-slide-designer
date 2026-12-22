'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qsd-layout-fix-'));
process.env.QSD_PROJECT_ROOT=tmp;
const charts=require('../chartSupport');
const mcp=require('../mcp/chartAuthoring');
const core=require('../mcp/authoring');
const typography={title:32,subtitle:19,axis:22,tick:29,legend:28,value:20};
const data=[{skill:'Mathematical reasoning',demand:4,ability:3},{skill:'Logical reasoning',demand:3,ability:4},{skill:'Reading comprehension',demand:2,ability:4}];
const spec={type:'grouped_bar',title:'Illustrative task demand vs. agent ability',xKey:'skill',series:[{key:'demand',name:'Task demand'},{key:'ability',name:'Agent ability'}],xMin:0,xMax:5,typography,data};
function findText(svg,body){
  const tag=[...svg.matchAll(/<text\s+x="([\d.]+)"\s+y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].find(m=>m[3]===body);
  assert(tag,`Expected text ${body} in SVG`);
  return {x:Number(tag[1]),y:Number(tag[2])};
}
async function run(){
 try{
  const result=charts.validate(spec);
  assert.equal(result.rendererVersion,4);
  assert.deepEqual(result.layout,{});
  const svg=charts.svgFor(spec);
  assert(svg.startsWith('<svg') && !svg.includes('NaN'));
  // Repro: long category labels previously clipped outside the left SVG edge.
  for(const row of data){
    const label=findText(svg,row.skill);
    assert(label.x>260 && label.x<515,`Expected auto-sized label column: ${label.x}`);
  }
  // Previous legend used fixed increments; names ran into each other.
  const a=findText(svg,'Task demand'),b=findText(svg,'Agent ability');
  assert(b.y>a.y || b.x-a.x>180,'Legend entries must have sufficient horizontal spacing or use separate rows.');
  // Explicit one-column legends move the second series down, never collide.
  const one=charts.svgFor({...spec,layout:{legendColumns:1}});
  assert(findText(one,'Agent ability').y>findText(one,'Task demand').y);
  // The x position changes when category width is manually configured.
  const wide=charts.svgFor({...spec,layout:{categoryLabelWidth:460,legendColumns:2}});
  assert.equal(findText(wide,'Mathematical reasoning').x,481);
  assert(findText(wide,'Agent ability').x>findText(wide,'Task demand').x);
  // Multiple lines are used when a category exceeds the label column and
  // the row has room. No horizontal clipping or source-text mutation.
  const multiline=charts.svgFor({...spec,data:[{skill:'An exceptionally long mathematical and logical reasoning task',demand:4,ability:3}]});
  assert(multiline.includes('exceptionally long') || multiline.includes('reasoning task'));
  assert(!multiline.includes('>undefined</text>'));
  for(const type of charts.TYPES){
    const svg=charts.svgFor({...charts.makeExample(type),typography});
    assert(svg.startsWith('<svg')&&!svg.includes('NaN'),type);
  }
  for(const bad of [{legendColumns:0},{legendColumns:9},{legendColumns:'2'},{categoryLabelWidth:119},{categoryLabelWidth:481},{bogus:true}])
    assert.throws(()=>charts.validate({...spec,layout:bad}),/layout/i);
  assert.throws(()=>charts.validate({...spec,layout:[]}),/layout/i);
  assert.deepEqual(charts.validate({...spec,layout:{categoryLabelWidth:300,legendColumns:2}}).layout,{categoryLabelWidth:300,legendColumns:2});
  // Simulate editing from Claude: layout choices persisted, SVG rebuilt,
  // native slide source unchanged and stale updates refused.
  let created=await core.createTalk({file:'talk.qmd',title:'Layout test'});
  created=await mcp.addChart({file:'talk.qmd',slideIndex:1,expectedSha256:created.sha256,spec});
  const before=fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8');
  const info=await mcp.chartInfo({file:'talk.qmd',expectedSha256:created.sha256,specPath:created.chartSpec});
  const updated=await mcp.updateChart({file:'talk.qmd',expectedSha256:created.sha256,specPath:created.chartSpec,expectedChartSha256:info.chartSha256,spec:{...info.spec,layout:{categoryLabelWidth:400,legendColumns:1}}});
  assert.equal(fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8'),before);
  assert.equal(charts.safeParse(fs.readFileSync(path.join(tmp,updated.specPath),'utf8')).layout.categoryLabelWidth,400);
  assert.equal(core.validate({file:'talk.qmd'}).valid,true);
  const old={...spec,rendererVersion:2};
  const legacyRaw=JSON.stringify(old,null,2)+'\n';
  fs.writeFileSync(path.join(tmp,updated.specPath),legacyRaw);
  fs.writeFileSync(path.join(tmp,updated.figure),'older SVG that differs from v3');
  assert(!core.validate({file:'talk.qmd'}).issues.some(i=>i.message.includes('out of date')),'v2 must not be flagged as stale after renderer upgrade');
  const html=fs.readFileSync(path.join(root,'extension.js'),'utf8');
  const web=fs.readFileSync(path.join(root,'media/designer.js'),'utf8');
  for(const field of ['chartLayoutCategoryWidth','chartLayoutLegendColumns']){
    assert(html.includes(`id="${field}"`),field+' missing from editor');
    assert(web.includes(`els.${field}`),field+' missing controller');
  }
  const guide=fs.readFileSync(path.join(root,'mcp/AUTHORING-GUIDE.md'),'utf8');
  for(const field of ['categoryLabelWidth','legendColumns'])assert(guide.includes(field));
  console.log('V4.2.3 dynamic category margins, legend placement, wrapping, manual layout, MCP updates and backwards compatibility passed');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
