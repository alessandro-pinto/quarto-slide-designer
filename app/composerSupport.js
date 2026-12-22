'use strict';
// Source-preserving slide operations for QSD Composer / Slide Overview.
// The same # / ## boundaries, fenced-div and fenced-code rules as the Designer
// are used; every unchanged slide (including speaker notes, TODOs, object IDs,
// and custom Quarto markup) is retained byte-for-byte.

function scanSlides(source) {
  const text = String(source ?? '');
  const lines = [];
  const lineRe = /([^\r\n]*)(\r\n|\n|\r|$)/g;
  let match;
  while ((match = lineRe.exec(text)) && match[0].length) {
    lines.push({ text: match[1], start: match.index, end: match.index + match[0].length });
  }
  const starts = [];
  const frontMatter = lines[0]?.text.trim() === '---';
  let frontOpen = frontMatter;
  let fenceChar = null;
  let fenceLen = 0;
  let divDepth = 0;
  let inComment = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].text;
    const trimmed = line.trim();
    if (frontOpen) {
      if (i > 0 && (trimmed === '---' || trimmed === '...')) frontOpen = false;
      continue;
    }
    if (inComment) {
      if (line.includes('-->')) inComment = false;
      continue;
    }
    // A comment beginning on a line is ignored as a whole, as in the
    // Designer parser. A heading following an inline comment is not a heading.
    if (fenceChar === null && line.includes('<!--')) {
      if (!line.includes('-->') || line.indexOf('-->') < line.indexOf('<!--')) inComment = true;
      continue;
    }
    const code = line.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (code && (fenceChar === null || code[1][0] === fenceChar)) {
      if (fenceChar === null) { fenceChar = code[1][0]; fenceLen = code[1].length; }
      else if (code[1].length >= fenceLen && /^\s*$/.test(code[2])) { fenceChar = null; fenceLen = 0; }
      continue;
    }
    if (fenceChar !== null) continue;
    if (/^\s*:{3,}\s*\{[^}]*\}\s*$/.test(line)) { divDepth++; continue; }
    if (/^\s*:{3,}\s*$/.test(line) && divDepth > 0) { divDepth--; continue; }
    if (divDepth !== 0) continue;
    const heading = line.match(/^(#{1,2})\s+(.+?)\s*$/);
    if (!heading) continue;
    const attrs = heading[2].match(/\s+(\{[^}]*\})\s*$/);
    starts.push({ line:i, start:lines[i].start, level:heading[1].length,
      title:(attrs ? heading[2].slice(0, -attrs[0].length) : heading[2]).trim(),
      heading:line, attrs:attrs?.[1] || '' });
  }
  const slides = starts.map((s,i) => {
    const end = i+1 < starts.length ? starts[i+1].start : text.length;
    const raw = text.slice(s.start,end);
    const body = raw.slice(s.heading.length);
    const image = [...body.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(m => m[1].trim().replace(/^['"]|['"]$/g,''));
    const objectType = [...body.matchAll(/\{[^\n}]*\.qsd-(?:chart|drawio|textbox|image|shape|mathblock)[^\n}]*\}/g)].map(m=>{
      const q=m[0].match(/\.qsd-(chart|drawio|textbox|image|shape|mathblock)/);return q?q[1]:null;
    }).filter(Boolean);
    const plain = body.replace(/<!--[\s\S]*?-->/g,' ').replace(/:{3,}[^\n]*/g,' ').replace(/`{3,}[\s\S]*?`{3,}/g,' ')
      .replace(/!\[[^\]]*\]\([^)]+\)/g,' ').replace(/\[[^\]]*\]\([^)]*\)/g,' ').replace(/\{[^}\n]*\}/g,' ')
      .replace(/[#*`_$<>|]/g,' ').replace(/\s+/g,' ').trim();
    return { ...s, index:i, end, body, raw, image, objectType, preview:plain.slice(0,240),
      hasNotes: /:{3,}\s*\{\.notes\}/.test(body), hasTodo: /<!--\s*QSD-COMMENT/.test(body),
      hidden:/data-visibility\s*=\s*["']?(hidden|uncounted)/i.test(s.attrs) };
  });
  return { slides, preamble:text.slice(0,slides[0]?.start ?? text.length), eol:text.includes('\r\n')?'\r\n':'\n' };
}

function rebuild(scan, pieces) { return scan.preamble + pieces.join(''); }
function moveSlide(source, from, before) {
  const scan=scanSlides(source), slides=scan.slides;
  if (!Number.isInteger(from) || !slides[from] || !Number.isInteger(before) || before < 0 || before > slides.length)
    throw new Error('Invalid source/target slide number.');
  let start=from,end=from+1;
  // Move complete # section, including its ordinary slides, as one block.
  if (slides[from].level===1) {
    while(end<slides.length && slides[end].level!==1)end++;
    if(before < slides.length && slides[before].level!==1) {
      while(before>0 && slides[before].level!==1)before--;
    }
  }
  if (before >= start && before <= end) return { source, index:from };
  const pieces=slides.map(s=>s.raw), moving=pieces.splice(start,end-start);
  const insertAt=before>end ? before-(end-start):before;
  pieces.splice(insertAt,0,...moving);
  return { source:rebuild(scan,pieces), index:insertAt };
}
function deleteSlide(source,index) {
  const scan=scanSlides(source),slides=scan.slides;
  if(!slides[index])throw new Error('Invalid slide number.');
  let end=index+1;
  if(slides[index].level===1)while(end<slides.length && slides[end].level!==1)end++;
  const pieces=slides.map(s=>s.raw);
  pieces.splice(index,end-index);
  if(!pieces.length)pieces.push(`## Slide 1${scan.eol}${scan.eol}`);
  return {source:rebuild(scan,pieces),index:Math.min(index,pieces.length-1),count:end-index};
}
function insertSlide(source,afterIndex,template='blank') {
  const scan=scanSlides(source), slides=scan.slides;
  if (!Number.isInteger(afterIndex) || afterIndex < -1 || afterIndex >= slides.length) throw new Error('Invalid slide insertion point.');
  const e=scan.eol;
  const templates={
    blank:`## New slide${e}${e}`, section:`# New section${e}${e}`,
    comparison:`## Comparison${e}${e}:::: {.columns}${e}::: {.column width="50%"}${e}### Approach A${e}${e}First approach${e}:::${e}::: {.column width="50%"}${e}### Approach B${e}${e}Second approach${e}:::${e}::::${e}${e}`,
    chart_metrics:`## Results${e}${e}::: {.columns}${e}::: {.column width="65%"}${e}![Replace with chart](figures/replace-chart.svg)${e}:::${e}::: {.column width="35%"}${e}### Key results${e}${e}- **Metric 1**: value${e}- **Metric 2**: value${e}:::${e}:::${e}${e}`,
    figure_takeaway:`## Main finding${e}${e}![Replace with figure](figures/replace-figure.svg)${e}${e}---${e}${e}**Takeaway:** State the evidence-backed conclusion.${e}${e}`
  };
  if(!Object.hasOwn(templates,template))throw new Error('Unknown slide template.');
  const pieces=slides.map(s=>s.raw);
  const index=afterIndex+1;
  const prior=index>0?pieces[index-1]:scan.preamble;
  const pre=prior && !/[\r\n]$/.test(prior)? e+e : prior && !/(?:\r\n|\n|\r){2}$/.test(prior)?e:'';
  pieces.splice(index,0,pre+templates[template]);
  return {source:rebuild(scan,pieces),index};
}
function duplicateSlide(source,index) {
  const scan=scanSlides(source),slides=scan.slides;
  const slide=slides[index];if(!slide)throw new Error('Invalid slide number.');
  const allIds=[...source.matchAll(/data-qsd-id=["']obj-(\d+)["']/g)].map(m=>Number(m[1]));
  let next=Math.max(0,...allIds)+1;
  let copy=slide.raw;
  const oldToNew=new Map();
  copy=copy.replace(/data-qsd-id=(["'])((?:obj-)\d+)\1/g,(_m,q,old)=>{
    if(!oldToNew.has(old))oldToNew.set(old,`obj-${next++}`);
    return `data-qsd-id=${q}${oldToNew.get(old)}${q}`;
  });
  copy=copy.replace(/data-(start|end)-object=(["'])(obj-\d+)\2/g,(full,side,q,id)=>
    oldToNew.has(id)?`data-${side}-object=${q}${oldToNew.get(id)}${q}`:full);
  // Preserve the original Quarto heading attributes, but avoid a duplicate
  // label for the copied heading itself.
  copy=copy.replace(/^(#{1,2})\s+([^\r\n]+)/,(_m,mark,rest)=>{
    const attr=rest.match(/\s+(\{[^}]*\})\s*$/);
    const title=(attr?rest.slice(0,-attr[0].length):rest).trim();
    // A heading ID must be unique in a copied slide; other attributes remain.
    const attrs=attr?attr[1].replace(/(^|\s)#[a-zA-Z0-9_-]+(?=\s|}|$)/g,'$1'):'';
    return `${mark} ${title} copy${attrs?` ${attrs}`:''}`;
  });
  // Native theorem labels need to be distinct in the copied slide.
  copy=copy.replace(/\{#(thm|lem|def|cor|prp|exm|exr)-([a-zA-Z0-9_-]+)/g,
    (_m,prefix,name)=>`{#${prefix}-${name}-copy-${next++}`);
  const pieces=slides.map(s=>s.raw);
  pieces.splice(index+1,0,copy);
  return {source:rebuild(scan,pieces),index:index+1};
}
function cycleVisibility(source,index) {
  const scan=scanSlides(source), slide=scan.slides[index];
  if(!slide)throw new Error('Invalid slide number.');
  const current=slide.heading.match(/data-visibility\s*=\s*["']?(hidden|uncounted)/i)?.[1] || 'visible';
  const next={visible:'hidden',hidden:'uncounted',uncounted:'visible'}[current];
  const escaped=slide.heading.replace(/\s*data-visibility\s*=\s*(?:"[^"]*"|'[^']*'|[^\s}]+)/gi,'');
  let heading=escaped;
  if(next!=='visible')heading= /\{[^}]*\}\s*$/.test(heading)?heading.replace(/}\s*$/,` data-visibility="${next}"}`):`${heading} {data-visibility="${next}"}`;
  const pieces=scan.slides.map(s=>s.raw);
  pieces[index]=heading+slide.raw.slice(slide.heading.length);
  return {source:rebuild(scan,pieces),index,visibility:next};
}

// Unlike a move within the same deck, importing foreign slide source must
// allocate new object and theorem identifiers. Keep cross-object arrow
// attachments (and Quarto cross-references inside the imported slides) valid.
function remapImportedObjects(pieces,existingSource) {
  const originals=Array.isArray(pieces)?pieces.map(s=>String(s)):[];
  const existing=String(existingSource||'');
  const oldIds=[...existing.matchAll(/data-qsd-id=["']obj-(\d+)["']/g)].map(m=>Number(m[1]));
  let next=Math.max(0,...oldIds)+1;
  const map=new Map();
  for(const raw of originals)for(const match of raw.matchAll(/data-qsd-id=["'](obj-\d+)["']/g)){
    if(!map.has(match[1]))map.set(match[1],`obj-${next++}`);
  }
  const usedTheorems=new Set([...existing.matchAll(/\{#((?:thm|lem|def|cor|prp|exm|exr)-[a-zA-Z0-9_-]+)/g)].map(m=>m[1]));
  const theoremMap=new Map();
  for(const raw of originals)for(const match of raw.matchAll(/\{#((?:thm|lem|def|cor|prp|exm|exr)-[a-zA-Z0-9_-]+)/g)){
    const label=match[1];if(theoremMap.has(label))continue;
    let replacement=label;
    if(usedTheorems.has(replacement)){
      for(let n=1;n<10000;n++)if(!usedTheorems.has(`${label}-import-${n}`)){
        replacement=`${label}-import-${n}`;break;
      }
    }
    theoremMap.set(label,replacement);usedTheorems.add(replacement);
  }
  return originals.map(raw=>{
    let changed=raw.replace(/data-qsd-id=(["'])(obj-\d+)\1/g,(full,q,id)=>
      `data-qsd-id=${q}${map.get(id)||id}${q}`);
    changed=changed.replace(/data-(start|end)-object=(["'])(obj-\d+)\2/g,(full,side,q,id)=>
      map.has(id)?`data-${side}-object=${q}${map.get(id)}${q}`:full);
    for(const [oldLabel,newLabel] of theoremMap){
      if(oldLabel===newLabel)continue;
      changed=changed.replaceAll(`{#${oldLabel}`,`{#${newLabel}`);
      changed=changed.replaceAll(`@${oldLabel}`,`@${newLabel}`);
    }
    return changed;
  });
}

module.exports={scanSlides,moveSlide,deleteSlide,insertSlide,duplicateSlide,cycleVisibility,remapImportedObjects};
