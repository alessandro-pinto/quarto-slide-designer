'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const chartSupport=require('./chartSupport');
const {linkedChart}=require('./composerCsv');

function localSlideAssets(raw) {
  const seen=new Set();
  for(const match of String(raw).matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
    const rel=match[1].trim().replace(/^['"]|['"]$/g,'').split(/[?#]/)[0];
    if(rel)seen.add(rel);
  }
  for(const match of String(raw).matchAll(/data-qsd-chart-spec=["']([^"']+)["']/g))seen.add(match[1]);
  return [...seen].filter(s=>!/^([a-z]+:|\/|\\|#)/i.test(s));
}
async function copySlideAssets(vscode,sourceUri,destUri,raw) {
  if(sourceUri.scheme!=='file'||destUri.scheme!=='file')throw new Error('Import requires local presentations.');
  const srcRoot=await fs.realpath(path.dirname(sourceUri.fsPath));
  const dstRoot=await fs.realpath(path.dirname(destUri.fsPath));
  if(srcRoot===dstRoot)return {raw,created:[]};
  const created=[];
  const mappings=new Map();
  const refs=localSlideAssets(raw);
  if(refs.length>35)throw new Error('This slide references too many local assets to import safely (35 max).');
  const cleanRel=ref=>{
    const value=decodeURIComponent(ref).replace(/\\/g,'/');
    if(value.startsWith('/') || value.split('/').some(s=>s==='..'||s==='') || !/^[a-zA-Z0-9_.\-/]+$/.test(value))
      throw new Error(`Unsafe referenced asset path: ${ref}`);
    return value;
  };
  const read=async relative=>{
    const clean=cleanRel(relative);
    const absolute=path.resolve(srcRoot,clean);
    if(!absolute.startsWith(srcRoot+path.sep))throw new Error('Asset escapes presentation directory.');
    const real=await fs.realpath(absolute);
    if(!real.startsWith(srcRoot+path.sep))throw new Error('Referenced asset resolves outside source directory.');
    const info=await fs.stat(real);
    if(!info.isFile()||info.size>30*1024*1024)throw new Error('Referenced asset is too large or not a file.');
    return fs.readFile(real);
  };
  const used=new Set();
  async function reserve(subdir,original){
    await fs.mkdir(path.join(dstRoot,subdir),{recursive:true});
    const ext=original.endsWith('.drawio.svg')?'.drawio.svg':path.extname(original);
    const base=original.slice(0,-ext.length).replace(/[^a-zA-Z0-9._-]/g,'-')||'image';
    for(let n=0;n<10000;n++) {
      const name=n?`${base}-import-${n}${ext}`:`${base}${ext}`;
      const rel=`${subdir}/${name}`;
      if(used.has(rel))continue;
      try{await fs.access(path.join(dstRoot,rel));}catch{used.add(rel);return rel;}
    }
    throw new Error('Unable to allocate an imported asset filename.');
  }
  try {
    // First reserve both paths of each linked chart so the new chart JSON and
    // its rendered SVG remain in sync. Never copy a stale SVG as chart output.
    for(const ref of refs.filter(r=>r.endsWith('.chart.json'))) {
      const chartBuf=await read(ref);
      const spec=chartSupport.safeParse(chartBuf.toString('utf8'));
      await fs.mkdir(path.join(dstRoot,'charts'),{recursive:true});
      await fs.mkdir(path.join(dstRoot,'figures'),{recursive:true});
      let stem=null;
      for(let n=1;n<10000;n++){
        const candidate=`import-chart-${n}`;
        const j=`charts/${candidate}.chart.json`,v=`figures/${candidate}.svg`;
        if(used.has(j)||used.has(v))continue;
        const exists=async rel=>fs.access(path.join(dstRoot,rel)).then(()=>true,()=>false);
        if(!await exists(j)&&!await exists(v)){stem=candidate;used.add(j);used.add(v);break;}
      }
      if(!stem)throw new Error('Unable to allocate chart import paths.');
      const newJson=`charts/${stem}.chart.json`,newSvg=`figures/${stem}.svg`;
      let importedSpec=spec;
      if(spec.dataFile){
        // CSV is the editable source of truth. Keep it with the imported
        // presentation, rather than silently orphaning the JSON cache.
        const csv=await read(spec.dataFile);
        if(csv.length>2*1024*1024)throw new Error('Chart CSV exceeds 2 MB.');
        await fs.mkdir(path.join(dstRoot,'data'),{recursive:true});
        const csvRel=await reserve('data',`${stem}.csv`);
        importedSpec=linkedChart(spec,csvRel,csv.toString('utf8'));
        await fs.writeFile(path.join(dstRoot,csvRel),csv,{flag:'wx'});
        created.push(csvRel);
      }
      const oldSvg=String(raw).match(/!\[[^\]]*\]\((figures\/[^)]+\.svg)\)/g)?.map(s=>s.match(/\(([^)]+)\)/)[1])
        .find(s=>path.basename(s,'.svg')===path.basename(ref,'.chart.json'));
      const svgRef=oldSvg||`figures/${path.basename(ref,'.chart.json')}.svg`;
      await fs.writeFile(path.join(dstRoot,newJson),JSON.stringify(importedSpec,null,2)+'\n',{flag:'wx'});
      created.push(newJson);
      await fs.writeFile(path.join(dstRoot,newSvg),chartSupport.svgFor(importedSpec),{flag:'wx'});
      created.push(newSvg);
      mappings.set(ref,newJson);mappings.set(svgRef,newSvg);
    }
    for(const ref of refs) {
      if(mappings.has(ref))continue;
      const content=await read(ref);
      const ext=path.extname(ref).toLowerCase();
      if(!['.svg','.png','.jpg','.jpeg','.gif','.webp','.pdf','.drawio'].includes(ext))
        throw new Error(`Unsupported import asset type ${ext}.`);
      const relative=await reserve('figures',path.basename(ref));
      await fs.writeFile(path.join(dstRoot,relative),content,{flag:'wx'});
      created.push(relative);mappings.set(ref,relative);
      // Also preserve a separate native .drawio file when the SVG has one.
      if(ref.endsWith('.drawio.svg')) {
        const native=ref.slice(0,-'.svg'.length);
        try {
          const xml=await read(native);
          const linked=relative.slice(0,-'.svg'.length);
          if(!created.includes(linked)){
            await fs.writeFile(path.join(dstRoot,linked),xml,{flag:'wx'});
            created.push(linked);
          }
        }catch(error){if(error.code!=='ENOENT')throw error;}
      }
    }
    let result=raw;
    for(const [before,after] of mappings)result=result.split(before).join(after);
    return {raw:result,created};
  }catch(error){
    await Promise.all(created.map(rel=>fs.rm(path.join(dstRoot,rel),{force:true}).catch(()=>{})));
    throw error;
  }
}
module.exports={localSlideAssets,copySlideAssets};
