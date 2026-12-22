'use strict';
// Lossless projections of a Quarto source document into notebook-like cells.
// Neither parsing nor editing normalizes unrelated markup, attributes or EOLs.
const {scanSlides}=require('./composerSupport');
const QSDTables=require('./media/cellsTables');

function linesWithin(source,start,end){
  const out=[];let offset=start;
  while(offset<end){
    const next=source.indexOf('\n',offset);
    const e=next<0||next>=end?end:next+1;
    const raw=source.slice(offset,e);
    out.push({start:offset,end:e,raw,line:raw.replace(/\r?\n$/,'')});offset=e;
  }
  return out;
}
function splitSpace(body){
  const text=String(body||'');
  if(!text.trim())return {lead:text||'\n',text:'',tail:''};
  const lead=text.match(/^\s*/)?.[0]||'';
  const tail=text.match(/\s*$/)?.[0]||'';
  return {lead,text:text.slice(lead.length,text.length-tail.length),tail};
}
function describeClass(open){
  const c=[...open.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(x=>x[1]);
  if(c.includes('qsd-textbox'))return 'textbox';
  if(c.includes('qsd-chart'))return 'chart';
  if(c.includes('qsd-drawio'))return 'drawio';
  if(c.includes('qsd-image'))return 'image';
  if(c.includes('qsd-arrow'))return 'arrow';
  if(c.includes('qsd-shape'))return 'shape';
  if(c.includes('qsd-mathblock')||c.includes('qsd-equation'))return 'math';
  if(c.includes('qsd-table'))return 'table';
  if(c.includes('notes'))return 'notes';
  if(c.includes('card')||c.some(t=>t.startsWith('qsd-card')))return 'card';
  if(c.some(t=>t.startsWith('callout-')))return 'callout';
  if(c.includes('columns'))return 'columns';
  if(c.includes('column'))return 'column';
  return 'block';
}
function attributeValue(header,name){
  const m=header.match(new RegExp(`(?:^|[\\s{])${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s}]+))`));
  return m?m[1]??m[2]??m[3]??'':'';
}
function styleValues(header){
  const style=attributeValue(header,'style'); const result={};
  for(const entry of style.split(';')){
    const colon=entry.indexOf(':');if(colon<0)continue;
    const key=entry.slice(0,colon).trim().toLowerCase();const val=entry.slice(colon+1).trim();
    if(key)result[key]=val;
  }
  return result;
}
function makeDivCell(source,slideIndex,openLine,closeLine,index){
  const kind=describeClass(openLine.line);
  const contentStart=openLine.end, contentEnd=closeLine?.start??openLine.end;
  const original=source.slice(contentStart,contentEnd);
  let content=splitSpace(original);
  let title='',titleStart=null,titleEnd=null;
  let editStart=contentStart,editEnd=contentEnd;
  if(kind==='card'){
    const heading=original.match(/^\s*\[([^\]\r\n]*)\]\s*\{\.card-heading\}/);
    if(heading){
      title=heading[1];titleStart=contentStart+heading[0].indexOf('[')+1;
      titleEnd=titleStart+title.length;
      editStart=contentStart+heading[0].length;
      content=splitSpace(source.slice(editStart,contentEnd));
    }
  }
  if(kind==='callout')title=attributeValue(openLine.line,'title');
  // Common QSD inline color spans are a presentation detail, not the text a
  // scientist should have to edit. Hide the wrapper in the Cell Editor while
  // retaining it byte-for-byte around the edited first line when saving.
  let inlinePrefixStyle='';
  if(kind==='textbox'||kind==='callout'){
    const m=content.text.match(/^\[([^\]\r\n]*)\](\{\.qsd-color-[^}\r\n]+\})/);
    if(m){inlinePrefixStyle=m[2];content={...content,text:m[1]+content.text.slice(m[0].length)};}
  }
  const image=original.match(/!\[[^\]]*\]\(([^)]+)\)/)?.[1]||'';
  const id=attributeValue(openLine.line,'data-qsd-id')||'';
  const chartSpec=attributeValue(openLine.line,'data-qsd-chart-spec');
  return {key:id?`object:${id}`:`${slideIndex}:${index}`,kind,slideIndex,id,title,heading:kind.charAt(0).toUpperCase()+kind.slice(1),
    start:openLine.start,end:closeLine?.end??openLine.end, headerStart:openLine.start,headerEnd:openLine.start+openLine.line.length,
    header:openLine.line, contentStart:editStart,contentEnd:editEnd, content:content.text, lead:content.lead,tail:content.tail,
    titleStart,titleEnd,inlinePrefixStyle,attrs:openLine.line,style:styleValues(openLine.line),
    image,chartSpec, fragment:attributeValue(openLine.line,'fragment-index'),
    readOnly:kind==='arrow'||kind==='shape',raw:source.slice(openLine.start,closeLine?.end??openLine.end)};
}
function parseCells(source){
  const text=String(source??''),scan=scanSlides(text),cells=[],slides=[];
  if(scan.preamble.trim()){
    const p=splitSpace(scan.preamble);
    cells.push({key:'preamble',kind:'preamble',slideIndex:-1,heading:'Document settings',start:0,end:scan.preamble.length,
      contentStart:0,contentEnd:scan.preamble.length,content:p.text,lead:p.lead,tail:p.tail,raw:scan.preamble,readOnly:false});
  }
  const appendPlain=(slideIndex,start,end,kindOverride)=>{
    if(start>=end)return;
    const raw=text.slice(start,end);if(!raw.trim())return;
    const c=splitSpace(raw);
    const kind=kindOverride||(/^(?:!\[[^\]]*\]\([^)]*\))\s*$/.test(c.text)?'image':'markdown');
    const image=kind==='image'?c.text.match(/!\[[^\]]*\]\(([^)]+)\)/)?.[1]||'':'';
    cells.push({key:`${slideIndex}:${cells.length}`,kind,slideIndex,heading:kind==='image'?'Image':kind==='table'?'Table':kind==='math'?'Equation':'Markdown',
      start,end,contentStart:start,contentEnd:end,content:c.text,lead:c.lead,tail:c.tail,raw,image,readOnly:false});
  };
  const addPlain=(slideIndex,start,end)=>{
    if(start>=end)return;
    const lines=linesWithin(text,start,end);
    const rowText=lines.map(l=>l.line);
    let segmentStart=start,fenced=false;
    for(let i=0;i<lines.length;i++){
      const trimmed=lines[i].line.trim();
      // Respect code fences and don't reinterpret their table/math examples.
      if(/^(`{3,}|~{3,})/.test(trimmed)){fenced=!fenced;continue;}
      if(fenced)continue;
      let count=QSDTables.detect(rowText,i),kind=count?'table':'';
      // A stand-alone Markdown image is always its own cell, even when two
      // images are adjacent without a blank line. Never coalesce them into a
      // generic body/Markdown cell on a subsequent insertion or reparse.
      if(!count&&/^!\[[^\]\r\n]*\]\([^\)\r\n]+\)(?:\{[^}\r\n]*\})?$/.test(trimmed)){
        count=1;kind='image';
      }
      if(!count&&(/^\$\$.+\$\$\s*$/.test(trimmed)||/^\\\[.+\\\]\s*$/.test(trimmed))){count=1;kind='math';}
      if(!count&&/^\$\$\s*$/.test(trimmed)){
        let j=i+1;
        while(j<lines.length&&!/^\$\$\s*$/.test(lines[j].line.trim()))j++;
        if(j<lines.length){count=j-i+1;kind='math';}
      }
      if(!count&&/^\\\[\s*$/.test(trimmed)){
        let j=i+1;
        while(j<lines.length&&!/^\\\]\s*$/.test(lines[j].line.trim()))j++;
        if(j<lines.length){count=j-i+1;kind='math';}
      }
      if(!count)continue;
      const objectStart=lines[i].start,objectEnd=lines[i+count-1].end;
      appendPlain(slideIndex,segmentStart,objectStart);
      appendPlain(slideIndex,objectStart,objectEnd,kind);
      segmentStart=objectEnd;i+=count-1;
    }
    appendPlain(slideIndex,segmentStart,end);
  };
  for(const slide of scan.slides){
    slides.push({index:slide.index,title:slide.title,level:slide.level,hidden:slide.hidden,start:slide.start,end:slide.end});
    const titleStart=slide.start+slide.heading.indexOf(slide.title);
    cells.push({key:`${slide.index}:heading`,kind:slide.level===1?'section':'heading',slideIndex:slide.index,heading:slide.level===1?'Section':'Slide title',title:slide.title,
      start:slide.start,end:slide.start+slide.heading.length, contentStart:titleStart,contentEnd:titleStart+slide.title.length,
      content:slide.title,lead:'',tail:'',raw:slide.heading,header:slide.heading,
      headerStart:slide.start,headerEnd:slide.start+slide.heading.length,style:styleValues(slide.heading),readOnly:false});
    const bodyStart=slide.start+slide.heading.length;
    const rows=linesWithin(text,bodyStart,slide.end);
    let last=bodyStart;
    for(let i=0;i<rows.length;i++){
      const row=rows[i],trim=row.line.trim();
      if(/^<!--\s*QSD-COMMENT\b/.test(trim)){
        addPlain(slide.index,last,row.start);
        let end=i;
        while(end<rows.length&&!rows[end].line.includes('-->'))end++;
        if(end>=rows.length){last=row.start;break;}
        const full=text.slice(row.start,rows[end].end);
        const match=full.match(/<!--\s*QSD-COMMENT\s*([\s\S]*?)\s*-->/);
        const inner=match?.[1]||'',start=row.start+full.indexOf(inner);
        cells.push({key:`${slide.index}:todo:${cells.length}`,kind:'todo',slideIndex:slide.index,heading:'Slide TODO',
          start:row.start,end:rows[end].end,contentStart:start,contentEnd:start+inner.length,content:inner.trim(),
          lead:inner.match(/^\s*/)?.[0]||'',tail:inner.match(/\s*$/)?.[0]||'',raw:full,readOnly:false});
        i=end;last=rows[end].end;continue;
      }
      const opener=trim.match(/^(:{3,})\s+\{[^}]*\}\s*$/);
      if(!opener)continue;
      let j=i+1,depth=[opener[1].length];
      for(;j<rows.length;j++){
        const t=rows[j].line.trim();
        const nest=t.match(/^(:{3,})\s+\{[^}]*\}\s*$/);
        if(nest){depth.push(nest[1].length);continue;}
        const close=t.match(/^(:{3,})\s*$/);
        if(close){
          if(close[1].length>=depth[depth.length-1])depth.pop();
          if(!depth.length)break;
        }
      }
      if(depth.length)continue; // Unclosed/divergent fenced-div: preserve as editable markdown, not a misleading cell.
      addPlain(slide.index,last,row.start);
      cells.push(makeDivCell(text,slide.index,row,rows[j],cells.length));
      last=rows[j].end;i=j;
    }
    addPlain(slide.index,last,slide.end);
  }
  return {cells,slides,version:0};
}
function replaceCellContent(source,cell,text){
  if(!cell||cell.readOnly)throw new Error('This cell has no editable text; open its properties or source.');
  if(typeof text!=='string'||text.length>1000000)throw new Error('Invalid cell content.');
  const start=cell.contentStart,end=cell.contentEnd;
  if(start<0||end<start||end>source.length)throw new Error('Cell offsets are invalid.');
  // Preserve original whitespace around cell body and exact source elsewhere.
  let value=source.includes('\r\n')?text.replace(/\r?\n/g,'\r\n'):text;
  if(cell.inlinePrefixStyle){
    const m=value.match(/^([^\r\n]*)/);
    // Escape a closing bracket that would otherwise terminate the Markdown span.
    const first=(m?.[1]||'').replace(/\]/g,'\\]');
    value=`[${first}]${cell.inlinePrefixStyle}`+value.slice(m?.[1]?.length||0);
  }
  const result=cell.lead+value+cell.tail;
  return {start,end,replacement:result,source:source.slice(0,start)+result+source.slice(end)};
}
function updateStyle(header,changes){
  let next=String(header);
  const values=styleValues(next);
  for(const [key,value] of Object.entries(changes||{})){
    if(value==null)continue;
    const v=String(value).trim();
    if(v.length>120||/["'\n\r<>]/.test(v))throw new Error(`Invalid property: ${key}`);
    if(!['left','top','width','height','font-size','color','background-color','--qsd-card-heading-color','opacity','z-index','border-color','text-align'].includes(key))
      throw new Error(`Unsupported style property: ${key}`);
    if(v)values[key]=v;else delete values[key];
  }
  const newStyle=Object.entries(values).map(([k,v])=>`${k}: ${v};`).join(' ');
  if(/\bstyle\s*=\s*"[^"]*"/.test(next))next=next.replace(/\bstyle\s*=\s*"[^"]*"/,`style="${newStyle}"`);
  else if(newStyle){
    if(/}\s*$/.test(next))next=next.replace(/}\s*$/,` style="${newStyle}"}`);
    else if(/^#{1,2}\s+/.test(next))next+=` {style="${newStyle}"}`;
  }
  return next;
}
function updateAttribute(header,name,value){
  if(!/^(title|fragment-index|data-qsd-id|data-visibility)$/.test(name))throw new Error('Unsupported property.');
  if(value!=null&&(/["'<>\r\n]/.test(String(value))||String(value).length>240))throw new Error('Invalid property value.');
  const re=new RegExp(`(?:\\s+)${name}=(?:"[^"]*"|'[^']*'|[^\\s}]+)`);
  const val=String(value??'').trim();
  if(re.test(header))return header.replace(re,val?` ${name}="${val}"`:'');
  if(!val)return header;
  if(/}\s*$/.test(header))return header.replace(/}\s*$/,` ${name}="${val}"}`);
  if(/^#{1,2}\s+/.test(header))return `${header} {${name}="${val}"}`;
  return header;
}
function updateCellProperties(source,cell,properties){
  if(!cell?.headerStart && cell?.headerStart!==0)throw new Error('This cell does not have an attribute line.');
  let next=cell.header;
  if(properties?.style)next=updateStyle(next,properties.style);
  for(const name of ['title','fragment-index','data-visibility']){
    if(properties&&Object.hasOwn(properties,name))next=updateAttribute(next,name,properties[name]);
  }
  if(properties&&Object.hasOwn(properties,'rawHeader')){
    next=String(properties.rawHeader);
    if(next.length>2000||/[\r\n]/.test(next)||!/^\s*(?:#{1,2}\s+.+|:{3,}\s+\{[^}]*\})\s*$/.test(next))
      throw new Error('The attribute line must be a single valid Quarto heading or fenced-div opening.');
  }
  return {start:cell.headerStart,end:cell.headerEnd,replacement:next,source:source.slice(0,cell.headerStart)+next+source.slice(cell.headerEnd)};
}
module.exports={parseCells,splitSpace,replaceCellContent,updateStyle,updateCellProperties,styleValues,attributeValue};
