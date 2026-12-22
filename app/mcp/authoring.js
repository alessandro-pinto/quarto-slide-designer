'use strict';
// Native QSD .qmd authoring bridge. Only edits a designated local project;
// all revisions require an exact source SHA-256. No VS Code in-memory edits.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const chartSupport = require('../chartSupport');

const W = 1280, H = 720;
const CARD_TYPES = ['classic','insight','metric','claim','comparison','process','figure','quote'];
const MATH_PREFIX = Object.freeze({theorem:'thm',lemma:'lem',proposition:'prp',corollary:'cor',definition:'def',conjecture:'cnj',example:'exm',exercise:'exr',remark:'rem',solution:'sol',proof:''});
const KINDS = ['textbox','table','equation','code','shape','arrow','image','drawio','chart'];
const DEFAULTS = {card:[100,160,420,220,22], mathblock:[100,155,650,270,24],textbox:[100,160,460,140,24],table:[100,170,720,260,22],equation:[160,200,520,120,30],code:[100,180,620,300,20],image:[100,160,480,300,20],drawio:[100,160,500,300,20],chart:[100,160,600,340,20],shape:[160,180,300,180,20]};
const sha256 = text => crypto.createHash('sha256').update(text, 'utf8').digest('hex');
const isWithin = (root, p) => p === root || p.startsWith(root + path.sep);
const trim = s => String(s ?? '').trim();
function assert(condition, message) { if (!condition) throw new Error(message); }
function projectRoot() {
  const env = process.env.QSD_PROJECT_ROOT;
  assert(env && path.isAbsolute(env), 'QSD_PROJECT_ROOT must be an absolute path to a trusted talk folder.');
  const real = fs.realpathSync(env);
  assert(fs.statSync(real).isDirectory(), 'QSD_PROJECT_ROOT is not a directory.');
  return real;
}
function nameToFile(name='talk.qmd', create=false) {
  assert(/^[A-Za-z0-9][A-Za-z0-9._-]*\.qmd$/i.test(name) && !name.includes('..'), 'Use a simple .qmd filename in the talk root, such as talk.qmd.');
  const root = projectRoot(), p = path.join(root,name);
  assert(isWithin(root,path.resolve(p)), 'File is outside the talk project.');
  if (fs.existsSync(p)) {
    const stats = fs.lstatSync(p);
    assert(stats.isFile() && !stats.isSymbolicLink(), 'Refusing non-file or symlink .qmd target.');
  } else if (!create) throw new Error(`Cannot find ${name}. Start with qsd_create_talk or choose an existing file.`);
  return p;
}
function resolveAsset(relative) {
  assert(/^figures\/[A-Za-z0-9_./ -]+\.(?:svg|png|jpe?g|webp|gif)$/i.test(relative) && !relative.split('/').includes('..'), 'Use an existing project-relative image path under figures/.');
  const root=projectRoot(), candidate=path.resolve(root,relative);
  assert(isWithin(root,candidate),'Asset outside talk root.');
  const resolved=fs.realpathSync(candidate);
  assert(isWithin(root,resolved),'Asset symlink resolves outside talk root.');
  assert(fs.statSync(resolved).isFile(),'Asset is not a file.');
  return resolved;
}
function validText(text, field, max=30000) {
  assert(typeof text === 'string' && text.length <= max && !text.includes('\0'), `${field} must be a string of at most ${max} characters.`);
  return text;
}
function inlineText(text, field) {
  const s=trim(validText(text,field,250));
  assert(s && !/[\r\n{}]/.test(s), `${field} must be a short single-line string without braces.`);
  return s;
}
function yamlScalar(text) { return JSON.stringify(text).replace(/\\u2028/g,' '); }
function attr(text) { return String(text).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/[\r\n]/g,' '); }
function slug(text) { return String(text).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,65)||'result'; }
function geometry(kind, input) {
  const d=DEFAULTS[kind]||DEFAULTS.card;
  const g=input || {};
  const out={};
  for(const [key,idx] of [['x',0],['y',1],['width',2],['height',3],['fontSize',4]]) {
    const n=g[key] === undefined ? d[idx] : Number(g[key]);
    assert(Number.isFinite(n), `${key} must be a finite number.`);
    out[key]=Math.round(n*10)/10;
  }
  assert(out.x>=0 && out.y>=0 && out.width>=30 && out.height>=24 && out.x+out.width<=W && out.y+out.height<=H,`Object must fit within ${W}×${H}.`);
  assert(out.fontSize>=8 && out.fontSize<=100,'fontSize must be between 8 and 100.');
  return out;
}
function style(g, withFont=true) {
  return `position: absolute; left: ${g.x}px; top: ${g.y}px; width: ${g.width}px; height: ${g.height}px;${withFont?' font-size: '+g.fontSize+'px;':''}`;
}
function scan(text) {
  const source=String(text).replace(/\r\n/g,'\n'), lines=source.split('\n');
  let code=null, div=0, comment=false, yaml=false, yamlDone=false;
  const starts=[];
  for(let i=0;i<lines.length;i++) {
    const line=lines[i];
    if(i===0 && line==='---') {yaml=true;continue;}
    if(yaml) {if(line==='---') {yaml=false; yamlDone=true;} continue;}
    if(comment) {if(line.includes('-->')) comment=false;continue;}
    if(!code && line.includes('<!--')) {if(!line.includes('-->')||line.indexOf('-->')<line.indexOf('<!--')) comment=true;continue;}
    const fence=line.match(/^\s*(`{3,}|~{3,})/);
    if(fence) {if(!code) code=fence[1]; else if(fence[1][0]===code[0] && fence[1].length>=code.length) code=null;continue;}
    if(code) continue;
    if(/^\s*:{3,}\s*\{[^}]*\}\s*$/.test(line)) {div++;continue;}
    if(/^\s*:{3,}\s*$/.test(line) && div>0){div--;continue;}
    if(div===0 && /^#{1,2}\s+/.test(line)) {
      const m=line.match(/^(#{1,2})\s+(.*?)(\s+\{.*\})?\s*$/);
      starts.push({start:i, title:(m?.[2]||line.replace(/^#{1,2}\s+/,'')),level:m?.[1].length||2});
    }
  }
  const slides=starts.map((s,i)=>({...s,end:starts[i+1]?.start??lines.length,index:i+1,content:lines.slice(s.start,starts[i+1]?.start??lines.length).join('\n')}));
  return {lines,slides,source,eol:text.includes('\r\n')?'\r\n':'\n',yamlDone};
}
function info(file='talk.qmd') {
  const p=nameToFile(file);
  const raw=fs.readFileSync(p,'utf8'), deck=scan(raw);
  const slides=deck.slides.map(s=>({index:s.index,title:s.title,level:s.level===1?'section':'slide',objects:(s.content.match(/data-qsd-id="[^"]+"/g)||[]).length,hasNotes:/^:{3,}\s*\{\.notes\}/m.test(s.content),hasTodo:s.content.includes('QSD-COMMENT')}));
  return {file, sha256:sha256(raw),byteLength:Buffer.byteLength(raw),slides,root:projectRoot()};
}
function nextObjectId(source){ const ids=[...source.matchAll(/data-qsd-id="obj-(\d+)"/g)].map(m=>Number(m[1])); return `obj-${Math.max(0,...ids)+1}`; }
function validateHash(expected) {assert(/^[a-f0-9]{64}$/i.test(expected||''),'expectedSha256 is required. Call qsd_project_info immediately before editing.');}
async function modify(file,expectedSha256,editor) {
  validateHash(expectedSha256);
  const p=nameToFile(file), lock=p+'.qsd-mcp.lock';
  let lockHandle, temp;
  try{
    lockHandle=await fsp.open(lock,'wx');
    const before=await fsp.readFile(p,'utf8');
    assert(sha256(before)===expectedSha256, 'Source version mismatch. No changes made. Reinspect the .qmd and recover any unsaved Slide Designer edits first.');
    const next=await editor(before);
    assert(typeof next==='string' && next!==before,'Edit produced no changes.');
    assert(scan(next).slides.length>0,'Refusing edit that leaves no slides.');
    const now=await fsp.readFile(p,'utf8');
    assert(sha256(now)===expectedSha256,'Concurrent change detected. No changes made.');
    const backupDir=path.join(projectRoot(),'.qsd','mcp-backups');
    await fsp.mkdir(backupDir,{recursive:true});
    const backupName=`${path.basename(file)}.${new Date().toISOString().replace(/[.:]/g,'-')}.${expectedSha256.slice(0,12)}.bak`;
    await fsp.writeFile(path.join(backupDir,backupName),before,{flag:'wx'});
    temp=path.join(path.dirname(p),`.${path.basename(file)}.${crypto.randomBytes(8).toString('hex')}.tmp`);
    await fsp.writeFile(temp,next,{flag:'wx'});
    const last=await fsp.readFile(p,'utf8');
    assert(sha256(last)===expectedSha256,'Source changed before replacement. No changes made.');
    await fsp.rename(temp,p); temp=null;
    return {file,sha256:sha256(next),previousSha256:expectedSha256,backup:path.relative(projectRoot(),path.join(backupDir,backupName)),bytes:Buffer.byteLength(next)};
  }finally {if(temp) await fsp.rm(temp,{force:true}).catch(()=>{});if(lockHandle){await lockHandle.close();await fsp.rm(lock,{force:true}).catch(()=>{});}}
}
function applyInsertion(before, slideIndex, piece){
  const scanResult=scan(before), s=scanResult.slides[Number(slideIndex)-1];
  assert(Number.isInteger(slideIndex) && s,`slideIndex must be a valid one-based slide number (1-${scanResult.slides.length}).`);
  let at=s.end;
  // Insert before trailing speaker notes if they exist; don't alter their contents.
  for(let i=s.start+1;i<s.end;i++) if(/^:{3,}\s*\{\.notes\}\s*$/.test(scanResult.lines[i])) {at=i;break;}
  const l=scanResult.lines;
  // new object's paragraph separators are deliberate; all other lines are untouched
  const insertion=['',...piece.split('\n'),''];
  l.splice(at,0,...insertion);
  return l.join(scanResult.eol);
}
function makeCard(a,id){
  assert(CARD_TYPES.includes(a.template),'Invalid card template.');
  const g=geometry('card',a.geometry), heading=inlineText(a.heading||'Card','heading'), body=validText(a.body??'','body');
  if(a.template==='comparison') assert(/\|[^\n]+\|/.test(body) && /^\s*\|?\s*:?-{3,}/m.test(body), 'Comparison card needs a Markdown pipe table with two columns.');
  if(a.template==='process') assert(/^\s*\d+\.\s+/m.test(body),'Process card body should contain an ordered Markdown list.');
  const attrs=[`.card`, `style="${style(g)}"`, `data-qsd-id="${id}"`];
  if(a.template!=='classic') attrs.push(`data-qsd-card-template="${a.template}"`);
  if(a.template==='comparison') attrs.push(`data-qsd-compare-layout="${a.comparisonLayout==='stacked'?'stacked':'side-by-side'}"`);
  return `::: {${attrs.join(' ')}}\n\n[${heading.replace(/\]/g,'\\]')}]{.card-heading}\n\n${body}\n\n:::`;
}
function makeMath(a,id,raw){
  assert(Object.hasOwn(MATH_PREFIX,a.kind),'Invalid math block kind.');
  const g=geometry('mathblock',a.geometry), body=validText(a.body??'','body');
  const prefix=MATH_PREFIX[a.kind];
  const title=a.kind==='proof'?'':inlineText(a.title||a.kind,'title');
  let label='';
  if(prefix){
    const wanted=trim(a.label || `${prefix}-${slug(title)}`);
    assert(new RegExp(`^${prefix}-[a-z0-9][a-z0-9-]*$`).test(wanted),'Invalid native Quarto theorem label.');
    assert(!new RegExp(`#${wanted}(?![A-Za-z0-9-])`).test(raw),`Theorem label ${wanted} already exists.`);
    label=wanted;
  }
  const native=prefix?`#${label}`:'.proof';
  return `:::: {.qsd-mathblock .fit-text style="${style(g)}" data-math-kind="${a.kind}" data-qsd-id="${id}"}\n\n::: {${native}}\n${title?`## ${title}\n\n`:''}${body}\n:::\n\n::::`;
}
function makeVisual(a,id){
  assert(KINDS.includes(a.kind),'Invalid object kind.');
  const kind=a.kind;
  if(kind==='arrow'){
    const c=a.coordinates||{};let coords={};
    for(const k of ['x1','y1','x2','y2']) {const v=Number(c[k]);assert(Number.isFinite(v)&&v>=0&&v<=(k[0]==='x'?W:H),`${k} must be within canvas.`);coords[k]=v;}
    const stroke=a.strokeColor||'#333333';assert(/^#[0-9a-f]{6}$/i.test(stroke),'Invalid stroke color.');
    return `::: {.qsd-arrow data-qsd-id="${id}" data-x1="${coords.x1}" data-y1="${coords.y1}" data-x2="${coords.x2}" data-y2="${coords.y2}" data-stroke-width="3" data-stroke-color="${stroke}" data-start-head="none" data-end-head="arrow"}\n\n:::`;
  }
  const g=geometry(kind,a.geometry);
  if(kind==='code') assert(!String(a.content||'').includes('```'),'Embedded triple-backticks need manual code editing; this tool emits standard triple-backtick code objects.');
  if(kind==='shape'){
    assert(['rectangle','roundrect','ellipse'].includes(a.shapeType||'rectangle'),'Invalid shapeType.');
    const fill=a.fill||'#ffffff',stroke=a.stroke||'#333333';
    assert((/^#[a-f0-9]{6}$/i.test(fill)||fill==='none')&&(/^#[a-f0-9]{6}$/i.test(stroke)||stroke==='none'),'Use #RRGGBB or none for fill/stroke.');
    const strokeWidth=Number(a.strokeWidth??2);assert(Number.isFinite(strokeWidth)&&strokeWidth>=0&&strokeWidth<=12,'strokeWidth must be 0-12.');
    return `::: {.qsd-shape style="${style(g,false)}" data-qsd-id="${id}" data-shape="${a.shapeType||'rectangle'}" data-fill="${fill}" data-stroke="${stroke}" data-stroke-width="${strokeWidth}"}\n\n:::`;
  }
  let content=validText(a.content??'','content');
  if(kind==='image'||kind==='drawio'||kind==='chart') {
    if(kind==='chart'){
      const specPath=chartSupport.safeChartPath(a.specPath);
      assert(specPath && chartSupport.svgPathFor(specPath)===content,'A chart must reference its own charts/name.chart.json and figures/name.svg.');
      const specReal=path.resolve(projectRoot(),specPath);
      assert(isWithin(projectRoot(),specReal) && fs.existsSync(specReal) && fs.statSync(specReal).isFile(),'Chart specification is missing.');
    }
    resolveAsset(content);
    if(kind==='drawio') assert(content.endsWith('.drawio.svg'),'Draw.io objects must reference an existing editable .drawio.svg.');
    content=`![](${content.replace(/ /g,'%20')})`;
  } else if(kind==='equation') content=`$$\n${content.trim()}\n$$`;
  else if(kind==='code') {assert(/^[A-Za-z0-9_-]{0,30}$/.test(a.language||''),'Invalid code language.');content=`\`\`\`${a.language||''}\n${content}\n\`\`\``;}
  else if(kind==='table') assert(/^\s*\|?.+\|.+/m.test(content),'A table object needs a Markdown pipe table.');
  const cls=kind==='drawio'?'.qsd-drawio .qsd-image':kind==='chart'?'.qsd-chart .qsd-image':`.qsd-${kind}`;
  return `::: {${cls} style="${style(g,!['image','drawio','chart'].includes(kind))}" data-qsd-id="${id}"${kind==='chart'?` data-qsd-chart-spec="${attr(a.specPath)}"`: ''}}\n\n${content}\n\n:::`;
}
async function addObject(a,kind){
  let id;
  const result=await modify(a.file||'talk.qmd',a.expectedSha256,(before)=>{
    id=nextObjectId(before);
    const content=kind==='card'?makeCard(a,id):kind==='mathblock'?makeMath(a,id,before):makeVisual(a,id);
    return applyInsertion(before,a.slideIndex,content);
  });
  return {...result,objectId:id,kind:kind==='visual'?a.kind:kind};
}
function locateObject(source, slideIndex, objectId) {
  assert(/^obj-[0-9]+$/.test(objectId||''),'Object ID must be obj-N from the source.');
  const d=scan(source),slide=d.slides[Number(slideIndex)-1];
  assert(Number.isInteger(slideIndex)&&slide,'Invalid slideIndex.');
  let start=-1, opener='';
  for(let i=slide.start+1;i<slide.end;i++){
    const line=d.lines[i];
    if(line.includes(`data-qsd-id="${objectId}"`) && /^:{3,}\s*\{/.test(line)){start=i;opener=line;break;}
  }
  assert(start>=0,`Object ${objectId} not found on slide ${slideIndex}.`);
  let depth=0,close=-1,code=null;
  for(let i=start;i<slide.end;i++){
    const line=d.lines[i], fenced=line.match(/^\s*(`{3,}|~{3,})/);
    if(fenced){if(!code)code=fenced[1];else if(fenced[1][0]===code[0]&&fenced[1].length>=code.length)code=null;continue;}
    if(code)continue;
    if(/^:{3,}\s*\{[^}]*\}\s*$/.test(line))depth++;
    else if(/^:{3,}\s*$/.test(line)){depth--;if(depth===0){close=i;break;}}
  }
  assert(close>=start,`Object ${objectId} has an unclosed fenced div.`);
  const kind=opener.includes('.qsd-mathblock')?'mathblock':opener.includes('.card')?'card':
    ['textbox','table','code','equation','drawio','image','shape','arrow'].find(k=>opener.includes(`.qsd-${k}`))||'';
  assert(kind,`Unsupported object type for ${objectId}.`);
  return {d,slide,start,close,kind};
}
async function updateObjectContent(a){
  const nextContent=validText(a.content,'content');
  const result=await modify(a.file||'talk.qmd',a.expectedSha256,(source)=>{
    const {d,start,close,kind}=locateObject(source,a.slideIndex,a.objectId);
    assert(['card','mathblock','textbox','table','code','equation'].includes(kind),
      `Content updates for ${kind} are unsupported. Use the visual editor.`);
    let inner='';
    if(kind==='mathblock'){
      const lines=d.lines.slice(start+1,close);
      const native=lines.findIndex(line=>/^:{3,}\s*\{(?:#[a-z0-9-]+|\.proof)\}\s*$/.test(line));
      assert(native>=0,'Mathematical block lacks native theorem/proof wrapper.');
      const nativeOpen=lines[native];
      const titleLine=lines.slice(native+1).find(line=>/^##\s+/.test(line));
      // Preserve the native theorem label/type and title exactly as authored.
      inner=`\n${nativeOpen}\n${titleLine?titleLine+'\n\n':''}${nextContent.trim()}\n:::\n`;
    }else if(kind==='card'){
      const existing=d.lines.slice(start+1,close).join('\n');
      const oldHeading=(existing.match(/\[([^\]\n]+)\]\{\.card-heading\}/)||[])[1]||'Card';
      const newHeading=a.heading?inlineText(a.heading,'heading'):oldHeading;
      inner=`\n[${newHeading}]{.card-heading}\n\n${nextContent}\n`;
    }else if(kind==='code'){
      assert(!nextContent.includes('```'),'Code cannot contain triple-backtick delimiters in this first editor API.');
      const existing=d.lines.slice(start+1,close).join('\n');
      const language=(existing.match(/```([A-Za-z0-9_-]*)\n/)||[])[1]||'';
      inner=`\n\`\`\`${language}\n${nextContent}\n\`\`\`\n`;
    }else if(kind==='equation')inner=`\n$$\n${nextContent}\n$$\n`;
    else inner=`\n${nextContent}\n`;
    d.lines.splice(start+1,close-start-1,...inner.split('\n'));
    return d.lines.join(d.eol);
  });
  return {...result,objectId:a.objectId};
}
async function deleteObject(a){
  const result=await modify(a.file||'talk.qmd',a.expectedSha256,(source)=>{
    const {d,start,close}=locateObject(source,a.slideIndex,a.objectId);
    d.lines.splice(start,close-start+1);
    return d.lines.join(d.eol);
  });
  return {...result,objectId:a.objectId,warning:'Only the slide object was removed. Linked assets (including Draw.io files) were not deleted.'};
}

async function addSlide(a) {
  const title=inlineText(a.title,'title');
  const result=await modify(a.file||'talk.qmd',a.expectedSha256,(before)=>{
    const deck=scan(before), after=a.afterSlide===undefined?deck.slides.length:Number(a.afterSlide);
    assert(Number.isInteger(after)&&after>=0&&after<=deck.slides.length,'afterSlide must be 0 .. slide count.');
    const header=`${a.section?'#':'##'} ${title}`;
    const todo=a.todo?`\n\n<!-- QSD-COMMENT\n${validText(a.todo,'todo',8000).replace(/-->/g,'-- >')}\n-->`:'';
    const notes=a.notes?`\n\n::: {.notes}\n${validText(a.notes,'notes',8000)}\n:::`:'';
    const position=after===0?deck.slides[0]?.start ?? deck.lines.length:deck.slides[after-1]?.end ?? deck.lines.length;
    deck.lines.splice(position,0,'',...(`${header}${todo}${notes}`).split('\n'),'');
    return deck.lines.join(deck.eol);
  });
  return result;
}
async function setNotes(a) {
  const notes=validText(a.notes,'notes',16000);
  return modify(a.file||'talk.qmd',a.expectedSha256,(before)=>{
    const d=scan(before),s=d.slides[Number(a.slideIndex)-1];assert(s,'Invalid slideIndex.');
    const notesIndices=[];
    for(let i=s.start+1;i<s.end;i++)if(/^:{3,}\s*\{\.notes\}\s*$/.test(d.lines[i]))notesIndices.push(i);
    assert(notesIndices.length<=1,'Multiple notes blocks found. Edit manually instead.');
    if(notesIndices.length){
      const start=notesIndices[0], end=d.lines.findIndex((x,i)=>i>start && i<s.end && /^:{3,}\s*$/.test(x));
      assert(end>start,'Unclosed notes block.');
      d.lines.splice(start,end-start+1,...`::: {.notes}\n${notes}\n:::`.split('\n'));
    }else d.lines.splice(s.end,0,'',...`::: {.notes}\n${notes}\n:::`.split('\n'),'');
    return d.lines.join(d.eol);
  });
}
async function setTodo(a) {
  const todo=validText(a.todo,'todo',12000);
  return modify(a.file||'talk.qmd',a.expectedSha256,(before)=>{
    const d=scan(before),s=d.slides[Number(a.slideIndex)-1];assert(s,'Invalid slideIndex.');
    const from=d.lines.findIndex((line,i)=>i>s.start && i<s.end && line.trim()==='<!-- QSD-COMMENT');
    if(from>=0){
      const to=d.lines.findIndex((line,i)=>i>from && i<s.end && line.trim()==='-->');
      assert(to>from,'Unclosed QSD comment.');
      d.lines.splice(from,to-from+1,...`<!-- QSD-COMMENT\n${todo.replace(/-->/g,'-- >')}\n-->`.split('\n'));
    }else d.lines.splice(s.start+1,0,'',...`<!-- QSD-COMMENT\n${todo.replace(/-->/g,'-- >')}\n-->`.split('\n'),'');
    return d.lines.join(d.eol);
  });
}
async function createTalk(a) {
  const file=a.file||'talk.qmd', p=nameToFile(file,true);
  assert(!fs.existsSync(p),`Refusing to overwrite existing ${file}. Inspect it instead.`);
  const title=inlineText(a.title,'title'), author=a.author?inlineText(a.author,'author'):'';
  const root=projectRoot();
  const dir=path.join(root,'.qsd');
  await fsp.mkdir(path.join(root,'figures'),{recursive:true});
  await fsp.mkdir(dir,{recursive:true});
  const runtimeDir=path.join(__dirname,'..','runtime');
  for(const f of ['qsd.css','qsd.js','qsd-after-body.html']){
    const dest=path.join(dir,f);
    if(!fs.existsSync(dest)) await fsp.copyFile(path.join(runtimeDir,f),dest,fs.constants.COPYFILE_EXCL);
  }
  const yamlPath=path.join(root,'_quarto.yml');
  if(!fs.existsSync(yamlPath)){
    const y=`format:\n  revealjs:\n    width: 1280\n    height: 720\n    css: .qsd/qsd.css\n    include-after-body: .qsd/qsd-after-body.html\n`;
    await fsp.writeFile(yamlPath,y,{flag:'wx'});
  }
  const doc=`---\ntitle: ${yamlScalar(title)}\n${author?`author: ${yamlScalar(author)}\n`:''}---\n\n## ${title}\n\n::: {.notes}\nIntroduction.\n:::\n`;
  await fsp.writeFile(p,doc,{flag:'wx'});
  return {...info(file),created:true,warning:'If using an existing _quarto.yml, check that it includes the .qsd CSS and after-body runtime. Do not overwrite its template settings.'};
}
function validate(a) {
  const file=a.file||'talk.qmd', p=nameToFile(file), raw=fs.readFileSync(p,'utf8'),d=scan(raw);
  const issues=[], boxesBySlide=[], allIds=new Set();
  if(!d.slides.length)issues.push({severity:'error',message:'No slide headings found.'});
  if(!fs.existsSync(path.join(projectRoot(),'.qsd','qsd.css')))issues.push({severity:'warning',message:'Missing .qsd/qsd.css; run Setup / Update Talk.'});
  for(const s of d.slides){
    const boxes=[];
    for(const m of s.content.matchAll(/data-qsd-id="([^"]+)"/g)){
      if(allIds.has(m[1]))issues.push({severity:'error',slide:s.index,message:`Duplicate object ID: ${m[1]}`});
      allIds.add(m[1]);
    }
    const re=/{\.(?:card|qsd-textbox|qsd-mathblock|qsd-image|qsd-drawio|qsd-chart|qsd-table|qsd-code|qsd-equation)[^\n]*style="([^"]*)"/g;
    for(const m of s.content.matchAll(re)){
      const get=(k)=>{const n=m[1].match(new RegExp(`${k}:\\s*([0-9.]+)px`));return n?Number(n[1]):NaN;};
      const b={x:get('left'),y:get('top'),w:get('width'),h:get('height')};
      if(Object.values(b).some(n=>!Number.isFinite(n)))continue;
      if(b.x<0||b.y<0||b.x+b.w>W||b.y+b.h>H)issues.push({severity:'warning',slide:s.index,message:'Object extends beyond the slide.'});
      if(b.y<105)issues.push({severity:'warning',slide:s.index,message:'Positioned object overlaps typical slide title region.'});
      if(b.y+b.h>672)issues.push({severity:'warning',slide:s.index,message:'Positioned object may overlap slide footer/logo.'});
      for(const o of boxes){
        const iw=Math.min(b.x+b.w,o.x+o.w)-Math.max(b.x,o.x),ih=Math.min(b.y+b.h,o.y+o.h)-Math.max(b.y,o.y);
        if(iw>15&&ih>15&&iw*ih>0.10*Math.min(b.w*b.h,o.w*o.h)) issues.push({severity:'warning',slide:s.index,message:'Two positioned content objects overlap substantially (verify visually).'});
      }
      boxes.push(b);
    }
    boxesBySlide.push({index:s.index,boxes:boxes.length});
  }
  for(const m of raw.matchAll(/!\[[^\]]*\]\((figures\/[^)]+)\)/g)) {
    const relative=decodeURIComponent(m[1]).split(/[?#]/)[0];
    try {resolveAsset(relative);}catch(e){issues.push({severity:'error',message:`Missing or unsafe asset ${relative}: ${e.message}`});}
  }
  for(const m of raw.matchAll(/data-qsd-chart-spec="([^"]+)"/g)){
    try { const relative=chartSupport.safeChartPath(m[1]); if(!relative)throw new Error('Unsafe chart path');
      const specFile=path.join(projectRoot(),relative);
      const savedChartSource=fs.readFileSync(specFile,'utf8');
      const actual=chartSupport.safeParse(savedChartSource);
      const svgFile=path.join(projectRoot(),chartSupport.svgPathFor(relative));
      if(!fs.existsSync(svgFile))throw new Error('Generated SVG is missing');
      // Renderer v4 adds adaptive small-number labels and automatic numeric scaling. Older charts may lack the
      // rendererVersion marker: do not flag their unmodified SVGs as stale.
      // Any new/edited chart carries the marker and receives strict validation.
      if(JSON.parse(savedChartSource).rendererVersion>=4 &&
        fs.readFileSync(svgFile,'utf8')!==chartSupport.svgFor(actual))
        issues.push({severity:'warning',message:`Chart SVG out of date: ${relative}. Regenerate it from the JSON source.`});
    }catch(error){issues.push({severity:'error',message:`Invalid chart ${m[1]}: ${error.message}`});}
  }
  return {file,sha256:sha256(raw),slides:d.slides.length,objects:allIds.size,issues,valid:!issues.some(x=>x.severity==='error'),layoutWarnings:issues.filter(x=>x.severity==='warning').length};
}
module.exports={CARD_TYPES,MATH_PREFIX,KINDS,projectRoot,scan,info,createTalk,addSlide,addObject,updateObjectContent,deleteObject,setNotes,setTodo,validate,sha256,makeCard,makeMath,makeVisual,modify,applyInsertion,nextObjectId,nameToFile,geometry,style,assert};
