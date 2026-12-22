/* Source-safe editing of simple Quarto/GFM pipe tables. Complex tables remain raw source. */
'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.QSDTables=api;
})(typeof window!=='undefined'?window:null,function(){
  function splitRow(line){
    const s=String(line||'').trim();
    if(!s.includes('|')||s.includes('`'))return null;
    const parts=[];let buffer='',escaped=false;
    for(const c of s){
      if(escaped){buffer+='\\'+c;escaped=false;continue;}
      if(c==='\\'){escaped=true;continue;}
      if(c==='|'){parts.push(buffer.trim());buffer='';continue;}
      buffer+=c;
    }
    if(escaped)buffer+='\\';
    parts.push(buffer.trim());
    if(s.startsWith('|'))parts.shift();
    if(s.endsWith('|'))parts.pop();
    return parts.length>=2?parts:null;
  }
  function alignment(s){
    const raw=String(s||'').replace(/\s/g,'');
    if(!/^:?-{3,}:?$/.test(raw))return null;
    return raw.startsWith(':')&&raw.endsWith(':')?'center':raw.endsWith(':')?'right':raw.startsWith(':')?'left':'default';
  }
  function parse(source){
    const original=String(source||'');
    const lines=original.trim().split(/\r?\n/);
    if(lines.length<2||lines.some(s=>!s.trim()))return null;
    const names=splitRow(lines[0]),delim=splitRow(lines[1]);
    if(!names||!delim||names.length!==delim.length||names.length>30)return null;
    const aligns=delim.map(alignment);if(aligns.includes(null))return null;
    const rows=[];
    for(const line of lines.slice(2)){
      const values=splitRow(line);
      if(!values||values.length!==names.length)return null;
      rows.push(values);
    }
    if(rows.length>200)return null;
    return {headers:names,alignments:aligns,rows};
  }
  function detect(lines,start){
    if(start+1>=lines.length)return 0;
    if(!splitRow(lines[start])||!splitRow(lines[start+1]))return 0;
    if(!parse(lines.slice(start,start+2).join('\n')))return 0;
    let end=start+2;
    const columns=splitRow(lines[start]).length;
    while(end<lines.length){
      if(!lines[end].trim())break;
      const cells=splitRow(lines[end]);
      if(!cells||cells.length!==columns)break;
      end++;
    }
    return end-start;
  }
  function serialize(spec){
    if(!spec||!Array.isArray(spec.headers)||spec.headers.length<2||spec.headers.length>30)throw new Error('Tables need 2–30 columns.');
    const n=spec.headers.length,rows=spec.rows||[];
    if(rows.length>200)throw new Error('Tables may have no more than 200 body rows.');
    if(rows.some(r=>!Array.isArray(r)||r.length!==n))throw new Error('Each table row must have the same number of columns.');
    const esc=x=>String(x??'').replace(/\r?\n/g,' ').replace(/(?<!\\)\|/g,'\\|').trim();
    const header='| '+spec.headers.map(esc).join(' | ')+' |';
    const separator='| '+spec.headers.map((_,i)=>({left:':---',center:':---:',right:'---:',default:'---'}[spec.alignments?.[i]||'default']||'---')).join(' | ')+' |';
    return [header,separator,...rows.map(r=>'| '+r.map(esc).join(' | ')+' |')].join('\n');
  }
  return {parse,serialize,detect,splitRow};
});
