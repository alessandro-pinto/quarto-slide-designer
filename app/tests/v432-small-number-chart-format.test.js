'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const c=require('../chartSupport'),core=require('../mcp/authoring'),mcp=require('../mcp/chartAuthoring');
const data=[
 {metric:'Intel Movidius Myriad 2 VPU',value:0.000044},
 {metric:'Intel Movidius Myriad X VPU',value:0.000444},
 {metric:'NVIDIA Jetson TX2',value:0.000591},
 {metric:'NVIDIA Jetson AGX Orin (64GB)',value:0.018933},
 {metric:'NVIDIA T4 GPU',value:0.028889}
];
const spec={type:'bar',title:'Hardware energy comparison',xKey:'metric',valueKey:'value',series:[{key:'value',name:'Energy'}],data};
const textBodies=svg=>[...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map(m=>m[1]);
const axisTicks=(svg,y)=>[...svg.matchAll(/<text\s+x="[\d.]+"\s+y="([\d.]+)"[^>]+>([^<]*)<\/text>/g)].filter(m=>+m[1]===y).map(m=>m[2]);
async function test(){
 const normalized=c.validate(spec);
 assert.equal(normalized.rendererVersion,4);
 const svg=c.svgFor(spec),texts=textBodies(svg);
 for(const row of data) assert(texts.includes(String(row.value)),`Value label ${row.value} must not be rounded to 0`);
 assert.deepEqual(axisTicks(svg,566),['0','0.01','0.02','0.03'],'Small bar values require a compact auto numeric scale and useful ticks');
 assert(!svg.includes('NaN'));
 // Explicit bounds remain respected and still display distinct fractional ticks.
 assert.deepEqual(axisTicks(c.svgFor({...spec,xMin:0,xMax:0.05}),566),['0','0.01','0.02','0.03','0.04','0.05']);
 // Submicro-unit values must not disappear, even if scientific notation is shorter.
 const micro=c.svgFor({...spec,data:[{metric:'Small',value:0.0000000003},{metric:'Larger',value:0.0000000008}]});
 assert(textBodies(micro).includes('3e-10') && textBodies(micro).includes('8e-10'));
 const microTicks=axisTicks(micro,566);assert(new Set(microTicks).size===microTicks.length,'Tiny axis tick labels must not all round to zero');
 // Existing ordinary scales and percent behavior remain unchanged.
 const ordinary=c.svgFor({...spec,data:[{metric:'A',value:3},{metric:'B',value:4.5}]});
 assert(textBodies(ordinary).includes('3')&&textBodies(ordinary).includes('4.5'));
 assert.deepEqual(axisTicks(ordinary,566),['0','1','2','3','4','5']);
 const percent=c.svgFor({...spec,yLabel:'Accuracy (%)',data:[{metric:'A',value:0.05}]});
 assert(axisTicks(percent,566).includes('100'),'Percent chart should keep its 100% reference maximum');
 // The adaptive formatter also applies to numeric line/scatter/histogram ticks,
 // stacked-bar segment annotations, and heatmap cell values.
 for(const type of ['line','scatter']){
   const plot=c.svgFor({type,xKey:'x',series:[{key:'y',name:'Value'}],xMin:0,xMax:0.03,yMin:0,yMax:0.03,data:[{x:0,y:0},{x:.015,y:.015},{x:.03,y:.028889}]});
   assert(textBodies(plot).includes('0.03'),`${type} axis must display .03`);
   assert(textBodies(plot).includes('0.006'),`${type} ticks must preserve fractions`);
 }
 const stack=c.svgFor({type:'stacked_bar',xKey:'metric',series:[{key:'a',name:'A'}],data:[{metric:'One',a:0.028889}],xMax:0.03});
 assert(textBodies(stack).includes('0.028889'),'Stacked bar labels must preserve measured values');
 const heat=c.svgFor({type:'heatmap',xKey:'x',groupKey:'y',valueKey:'value',data:[{x:'A',y:'B',value:0.000044}]});
 assert(textBodies(heat).includes('0.000044'),'Heatmap cells must preserve measured values');
 const hist=c.svgFor({type:'histogram',valueKey:'value',xMin:0,xMax:.03,bins:5,data:data.map(r=>({value:r.value}))});
 assert(textBodies(hist).includes('0.03'),'Histogram fractional X bounds must be readable');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qsd-small-num-'));
 process.env.QSD_PROJECT_ROOT=tmp;
 try{
  let created=await core.createTalk({file:'talk.qmd',title:'Hardware benchmark'});
  created=await mcp.addChart({file:'talk.qmd',expectedSha256:created.sha256,slideIndex:1,spec});
  const before=fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8');
  const figure=fs.readFileSync(path.join(tmp,created.figure),'utf8');
  assert(textBodies(figure).includes('0.000044'));
  const info=await mcp.chartInfo({file:'talk.qmd',expectedSha256:created.sha256,specPath:created.chartSpec});
  const updated=await mcp.updateChart({file:'talk.qmd',expectedSha256:created.sha256,specPath:created.chartSpec,expectedChartSha256:info.chartSha256,spec:{...info.spec,xMax:0.05}});
  assert.equal(fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8'),before,'Re-rendering must not rewrite the source slide');
  assert(textBodies(fs.readFileSync(path.join(tmp,updated.figure),'utf8')).includes('0.000044'));
  assert(!core.validate({file:'talk.qmd'}).issues.some(i=>i.message.includes('out of date')));
  // v3 files were rendered with different formatting and must remain readable,
  // not be incorrectly declared stale before their user-triggered re-export.
  const legacy={...spec,rendererVersion:3};
  fs.writeFileSync(path.join(tmp,updated.specPath),JSON.stringify(legacy));
  fs.writeFileSync(path.join(tmp,updated.figure),'a legacy chart SVG');
  assert(!core.validate({file:'talk.qmd'}).issues.some(i=>i.message.includes('out of date')));
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
 console.log('V4.3.2 adaptive decimal/exponential numbers, automatic bar scaling, MCP updates and legacy chart compatibility passed');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
