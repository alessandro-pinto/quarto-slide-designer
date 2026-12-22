'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qsd-mcp-test-'));
process.env.QSD_PROJECT_ROOT=tmp;
const a=require('../mcp/authoring');
function guideParser(qmd){
  const src=fs.readFileSync(path.join(root,'media','designer.js'),'utf8');
  const start=src.indexOf('  function emptyModel()'),end=src.indexOf('  function applyPresentationCss()',start),registryStart=src.indexOf('  const CARD_TEMPLATES'),registryEnd=src.indexOf('  const FRAGMENT_EFFECTS',registryStart);
  assert(start>0 && end>start && registryStart>0 && registryEnd>registryStart);
  const lib=new Function(`const FRAGMENT_EFFECTS=['fade-up','fade-down','fade-left','fade-right','grow'];let nextId=1;const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));const numberOr=(x,d)=>x==null||x===''?d:Number(x);const normalizeHexColor=x=>x;${src.slice(registryStart,registryEnd)}${src.slice(start,end)}return {parseDocument,serializeDocument};`)();
  return lib.parseDocument(qmd);
}
async function run(){
  try{
    const created=await a.createTalk({file:'presentation.qmd',title:'Assurance & Autonomy',author:'JPL'});
    assert.equal(created.slides.length,1);
    assert(fs.existsSync(path.join(tmp,'.qsd','qsd.css')));
    assert(fs.existsSync(path.join(tmp,'_quarto.yml')));
    await assert.rejects(a.createTalk({file:'presentation.qmd',title:'Oops'}),/overwrite existing/);
    let info=a.info('presentation.qmd'), hash=info.sha256;
    const noteResult=await a.addSlide({file:'presentation.qmd',expectedSha256:hash,title:'Safety argument',afterSlide:1,notes:'Explain safety claim.',todo:'Confirm evidence.'});hash=noteResult.sha256;
    let r=await a.addObject({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,template:'metric',heading:'2.4×',body:'**Faster** than baseline.',geometry:{x:80,y:145,width:460,height:210,fontSize:26}},'card');hash=r.sha256;
    const metricId=r.objectId;
    r=await a.addObject({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,template:'comparison',heading:'Approaches',body:'| Formal | Simulation |\n|:-------|:-----------|\n| Guarantees | Empirical evidence |',comparisonLayout:'stacked',geometry:{x:630,y:155,width:535,height:240,fontSize:22}},'card');hash=r.sha256;
    r=await a.addObject({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,kind:'definition',title:'Safe State',body:'For $S$, all successors belong to $S$.',geometry:{x:80,y:415,width:1080,height:205,fontSize:22}},'mathblock');hash=r.sha256;
    assert.equal(r.objectId,'obj-3');
    const source=fs.readFileSync(path.join(tmp,'presentation.qmd'),'utf8');
    assert(source.includes('<!-- QSD-COMMENT\nConfirm evidence.\n-->'));
    assert(source.includes('::: {.notes}\nExplain safety claim.\n:::'));
    const parsed=guideParser(source);
    assert.equal(parsed.slides.length,2);
    assert.equal(parsed.slides[1].objects.length,3);
    assert.equal(parsed.slides[1].objects[0].id,metricId);
    assert.equal(parsed.slides[1].objects[0].cardTemplate,'metric');
    assert.equal(parsed.slides[1].objects[1].comparisonLayout,'stacked');
    assert.equal(parsed.slides[1].objects[2].mathKind,'definition');
    assert.equal(parsed.slides[1].objects[2].mathLabel,'def-safe-state');
    assert.equal(parsed.slides[1].notes,'Explain safety claim.');
    assert.equal(parsed.slides[1].comment,'Confirm evidence.');
    // Targeted in-place edits retain the theorem label and stable object ID.
    let change=await a.updateObjectContent({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,objectId:'obj-3',content:'A safe state remains in the invariant set.'}); hash=change.sha256;
    change=await a.updateObjectContent({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,objectId:'obj-1',content:'**Improved** baseline verification efficiency.',heading:'2.8×'});hash=change.sha256;
    const updated=guideParser(fs.readFileSync(path.join(tmp,'presentation.qmd'),'utf8'));
    assert.equal(updated.slides[1].objects[2].mathLabel,'def-safe-state');
    assert.equal(updated.slides[1].objects[2].content,'A safe state remains in the invariant set.');
    assert(updated.slides[1].objects[0].content.includes('2.8×'));
    assert.equal(updated.slides[1].notes,'Explain safety claim.');
    // Deleting objects never silently removes external asset files.
    change=await a.deleteObject({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,objectId:'obj-2'});hash=change.sha256;
    assert(!fs.readFileSync(path.join(tmp,'presentation.qmd'),'utf8').includes('data-qsd-id="obj-2"'));
    const sourceAfterUpdates=fs.readFileSync(path.join(tmp,'presentation.qmd'),'utf8');
    // Preserve everything byte-for-byte when a concurrent source edit occurs.
    await assert.rejects(a.addObject({file:'presentation.qmd',expectedSha256:'0'.repeat(64),slideIndex:2,template:'metric',heading:'bad',body:'bad'},'card'),/version mismatch/i);
    assert.equal(fs.readFileSync(path.join(tmp,'presentation.qmd'),'utf8'),sourceAfterUpdates);
    await assert.rejects(a.addObject({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,kind:'definition',title:'Safe State',body:'duplicate'},'mathblock'),/already exists/);
    assert.equal(fs.readFileSync(path.join(tmp,'presentation.qmd'),'utf8'),sourceAfterUpdates);
    // Existing asset must be linked, never fabricated.
    await assert.rejects(a.addObject({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,kind:'image',content:'figures/not-there.svg'},'visual'),/ENOENT/);
    fs.writeFileSync(path.join(tmp,'figures','illustration.svg'),'<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    r=await a.addObject({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,kind:'image',content:'figures/illustration.svg',geometry:{x:100,y:100,width:200,height:200}},'visual');hash=r.sha256;
    r=await a.setTodo({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,todo:'Recheck measurements'});hash=r.sha256;
    r=await a.setNotes({file:'presentation.qmd',expectedSha256:hash,slideIndex:2,notes:'Discuss the benchmark briefly.'});hash=r.sha256;
    const reopened=guideParser(fs.readFileSync(path.join(tmp,'presentation.qmd'),'utf8'));
    assert.equal(reopened.slides[1].notes,'Discuss the benchmark briefly.');
    assert.equal(reopened.slides[1].comment,'Recheck measurements');
    assert.equal(reopened.slides[1].objects.length,3);
    const v=a.validate({file:'presentation.qmd'});
    assert.equal(v.valid,true);
    assert.equal(v.slides,2);
    assert.equal(v.objects,3);
    assert(fs.readdirSync(path.join(tmp,'.qsd','mcp-backups')).length>=4);
    // Writes must not escape project root and must not follow linked assets.
    assert.throws(()=>a.info('../elsewhere.qmd'),/filename/);
    assert.throws(()=>a.info('/tmp/talk.qmd'),/filename/);
    await assert.rejects(a.createTalk({file:'../../escape.qmd',title:'Bad'}),/filename/);
    console.log('QSD MCP native authoring, serializer parity, notes/TODOs, safety checks passed');
  }finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
run().catch(err=>{console.error(err);process.exitCode=1;});
