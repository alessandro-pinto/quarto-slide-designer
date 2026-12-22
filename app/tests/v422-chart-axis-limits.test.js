'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qsd-axis-limits-'));
process.env.QSD_PROJECT_ROOT=tmp;
const c=require('../chartSupport');
const a=require('../mcp/authoring'),m=require('../mcp/chartAuthoring');
async function test(){
 try{
  const line={...c.makeExample('line'),xMin:0,xMax:5,yMin:0,yMax:5};
  line.data=[{miss_share:0,persistent:0,framewise:1},{miss_share:2.5,persistent:2,framewise:3},{miss_share:5,persistent:5,framewise:6}];
  assert.equal(c.validate(line).xMin,0,'Explicit zero must survive spec normalization');
  const svg=c.svgFor(line);
  assert.match(svg, /<text x="1030" y="554"[^>]+>5<\/text>/,'X endpoint must display 5');
  assert.match(svg, /<text x="107" y="[0-9.]+"[^>]+>5<\/text>/,'Y endpoint must display 5');
  assert.match(svg,/clipPath id="qsd-chart-plot-clip"/,'Marks beyond axis bounds must be clipped');
  const half={...line,xMin:undefined,xMax:5,yMin:undefined,yMax:undefined};
  assert(!('xMin' in c.validate(half)),'Automatic bounds must stay optional');
  assert(c.svgFor(half).includes('>5</text>'));
  for(const [key,val] of [['xMin','0'],['xMax',Infinity],['yMin',NaN],['yMax',{}]])
    assert.throws(()=>c.validate({...line,[key]:val}),new RegExp(key));
  assert.throws(()=>c.validate({...line,xMin:5,xMax:5}),/xMin.*xMax/);
  assert.throws(()=>c.validate({...line,yMin:8,yMax:2}),/yMin.*yMax/);
  assert.throws(()=>c.validate({...c.makeExample('heatmap'),xMin:0}),/categorical/);
  assert.throws(()=>c.validate({...c.makeExample('bar'),yMax:5}),/categorical/);
  assert.throws(()=>c.svgFor({...c.makeExample('line'),xKey:'category',xMin:0,xMax:5}),/numeric X/);
  const hist={...c.makeExample('histogram'),data:[{value:-1},{value:0},{value:1},{value:3},{value:5},{value:6}],xMin:0,xMax:5,yMin:0,yMax:3,bins:5};
  const histSvg=c.svgFor(hist);
  assert.match(histSvg, /<text x="1035" y="566"[^>]+>5<\/text>/,'Histogram X endpoint must be 5');
  assert.equal((histSvg.match(/fill="#477ca7"/g)||[]).length,5,'Histogram bins must be exactly five bars');
  assert(!histSvg.includes('NaN'));
  // Bounds are independent of bins and are shared by the visual editor and MCP.
  const bar=c.svgFor({...c.makeExample('bar'),xMin:0,xMax:5});
  assert.match(bar, /<text x="1035" y="566"[^>]+>5<\/text>/);
  assert(c.svgFor({...c.makeExample('boxplot'),xMin:0,xMax:5}).includes('>5</text>'));
  let cr=await a.createTalk({file:'talk.qmd',title:'Axis test'});
  cr=await m.addChart({file:'talk.qmd',expectedSha256:cr.sha256,slideIndex:1,spec:hist});
  const before=fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8');
  assert.equal(c.safeParse(fs.readFileSync(path.join(tmp,cr.chartSpec),'utf8')).rendererVersion,4);
  // A prior V4.2.1 generated image must not become a false stale warning.
  const legacySource={...c.makeExample('histogram'),typography:{title:30,subtitle:19,axis:22,tick:19,legend:20,value:20}};
  const legacyRaw=JSON.stringify(legacySource,null,2);
  fs.writeFileSync(path.join(tmp,cr.chartSpec),legacyRaw);
  fs.writeFileSync(path.join(tmp,cr.figure),'a valid legacy SVG whose renderer output differs');
  assert(!a.validate({file:'talk.qmd'}).issues.some(i=>i.message.includes('out of date')),'Legacy rendering must not be flagged as stale');
  // Restore the versioned chart before testing hash-guarded updates.
  fs.writeFileSync(path.join(tmp,cr.chartSpec),JSON.stringify(c.validate(hist),null,2));
  fs.writeFileSync(path.join(tmp,cr.figure),c.svgFor(hist));
  const info=await m.chartInfo({file:'talk.qmd',expectedSha256:cr.sha256,specPath:cr.chartSpec});
  assert.equal(info.spec.xMin,0);assert.equal(info.spec.xMax,5);
  const updated=await m.updateChart({file:'talk.qmd',expectedSha256:cr.sha256,specPath:cr.chartSpec,expectedChartSha256:info.chartSha256,spec:{...info.spec,xMax:4,bins:8}});
  assert.equal(fs.readFileSync(path.join(tmp,'talk.qmd'),'utf8'),before,'Chart updates must not change .qmd');
  const stored=c.safeParse(fs.readFileSync(path.join(tmp,updated.specPath),'utf8'));
  assert.equal(stored.xMax,4);assert.equal(stored.bins,8);
  assert(a.validate({file:'talk.qmd'}).valid);
  const html=fs.readFileSync(path.join(root,'extension.js'),'utf8');
  const js=fs.readFileSync(path.join(root,'media/designer.js'),'utf8');
  for(const key of ['XMin','XMax','YMin','YMax']){
    assert(html.includes(`id="chart${key}"`),`Form field chart${key}`);
    assert(js.includes(`els.chart${key}`),`Controller chart${key}`);
  }
  const guide=fs.readFileSync(path.join(root,'mcp/AUTHORING-GUIDE.md'),'utf8');
  for(const key of ['xMin','xMax','yMin','yMax'])assert(guide.includes(key));
  console.log('V4.2.2 numeric axis ranges, histogram bins, MCP source preservation, form and guide passed');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
test().catch(err=>{console.error(err);process.exitCode=1;});
