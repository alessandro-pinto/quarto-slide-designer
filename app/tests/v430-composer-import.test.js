'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const chart=require('../chartSupport');
const {copySlideAssets}=require('../composerAssets');
async function run(){
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'qsd-overview-import-'));
 try{
  const src=path.join(tmp,'from'),dst=path.join(tmp,'to');
  await fs.mkdir(path.join(src,'figures'),{recursive:true});await fs.mkdir(path.join(src,'charts'));
  await fs.mkdir(path.join(dst,'figures'),{recursive:true});await fs.mkdir(path.join(dst,'charts'));
  const spec=chart.makeExample('line');
  await fs.writeFile(path.join(src,'charts','chart-1.chart.json'),JSON.stringify(spec));
  await fs.writeFile(path.join(src,'figures','chart-1.svg'),chart.svgFor(spec));
  await fs.writeFile(path.join(src,'figures','plot.drawio.svg'),'<svg content="editable"/>');
  await fs.writeFile(path.join(src,'figures','plot.drawio'),'<mxfile/>');
  await fs.writeFile(path.join(dst,'figures','plot.drawio.svg'),'old');
  const source='## Imported\n\n::: {.qsd-chart .qsd-image data-qsd-chart-spec="charts/chart-1.chart.json"}\n![](figures/chart-1.svg)\n:::\n\n![](figures/plot.drawio.svg)\n';
  const u=p=>({scheme:'file',fsPath:p});
  const imported=await copySlideAssets({},u(path.join(src,'from.qmd')),u(path.join(dst,'to.qmd')),source);
  assert(imported.raw.includes('data-qsd-chart-spec="charts/import-chart-1.chart.json"'));
  assert(imported.raw.includes('![](figures/import-chart-1.svg)'));
  assert(imported.raw.includes('![](figures/plot-import-1.drawio.svg)'));
  assert.equal(await fs.readFile(path.join(dst,'figures','plot.drawio.svg'),'utf8'),'old','no overwrites');
  assert((await fs.readFile(path.join(dst,'figures','import-chart-1.svg'),'utf8')).includes('<svg'));
  assert.equal(await fs.readFile(path.join(dst,'figures','plot-import-1.drawio'),'utf8'),'<mxfile/>');
  await assert.rejects(copySlideAssets({},u(path.join(src,'from.qmd')),u(path.join(dst,'to.qmd')),'![bad](../secret.svg)'),/Unsafe referenced asset path/);
  await assert.rejects(copySlideAssets({},u(path.join(src,'from.qmd')),u(path.join(dst,'to.qmd')),'![bad](figures/not-here.svg)'),/ENOENT/);
  const list=await fs.readdir(path.join(dst,'figures'));
  assert.equal(list.length,4);
  console.log('V4.3.0 Overview import copies linked charts and editable Draw.io assets safely without overwriting destination files');
 }finally{await fs.rm(tmp,{recursive:true,force:true});}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
