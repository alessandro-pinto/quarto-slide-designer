'use strict';

// Lightweight bibliography index and Markdown citation-token discovery.
// This module never rewrites BibTeX or Markdown. Pandoc/citeproc is the
// authority for formatting, ordering and bibliography generation.
const KEY = '[A-Za-z0-9_:.#$%&+?<>~/-]+';
const CLUSTER = new RegExp('\\[[^\\]\\n]*@' + KEY + '[^\\]\\n]*\\]', 'g');
const BARE = new RegExp('(^|[^A-Za-z0-9_@])(@' + KEY + ')', 'g');

function citationOccurrences(markdown) {
  const source = String(markdown || '').replace(/\r\n/g, '\n');
  const result = [];
  let inFrontMatter = source.startsWith('---\n');
  let fence = null;
  let inComment = false;
  let offset = 0;
  for (const original of source.split('\n')) {
    const trimmed = original.trim();
    if (inFrontMatter) {
      if (offset > 0 && trimmed === '---') inFrontMatter = false;
      offset += original.length + 1;
      continue;
    }
    if (inComment) {
      if (original.includes('-->')) inComment = false;
      offset += original.length + 1;
      continue;
    }
    if (/^\s*<!--/.test(original)) {
      if (!original.includes('-->')) inComment = true;
      offset += original.length + 1;
      continue;
    }
    const marker = trimmed.match(/^(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = null;
      offset += original.length + 1;
      continue;
    }
    if (fence || /^\s{4}/.test(original)) { offset += original.length + 1; continue; }
    // Exclude inline code and inline TeX, retaining character offsets.
    const protectedLine = original.replace(/`+[^`]*`+|\$[^$\n]+\$|<!--.*?-->/g, m => ' '.repeat(m.length));
    const spans = [];
    CLUSTER.lastIndex = 0;
    for (const m of protectedLine.matchAll(CLUSTER)) {
      spans.push({ at: m.index, end: m.index + m[0].length, raw: original.slice(m.index, m.index + m[0].length) });
    }
    const masked = protectedLine.split('');
    for (const s of spans) masked.fill(' ', s.at, s.end);
    BARE.lastIndex = 0;
    for (const m of masked.join('').matchAll(BARE)) {
      const at = m.index + m[1].length;
      // The terminal period/comma is normally punctuation, not part of a key.
      const raw = m[2].replace(/[.,;:!?]+$/, '');
      if (raw.length > 1) spans.push({at, end: at + raw.length, raw});
    }
    for (const s of spans.sort((a,b)=>a.at-b.at)) {
      result.push({ raw:s.raw, offset:offset + s.at, keys:[...s.raw.matchAll(new RegExp('@(' + KEY + ')','g'))].map(m=>m[1]) });
    }
    offset += original.length + 1;
  }
  return result;
}

function splitBibFields(text) {
  const fields = {};
  let p = 0;
  while (p < text.length) {
    while (p < text.length && /[\s,]/.test(text[p])) p++;
    const match = text.slice(p).match(/^([a-zA-Z][\w-]*)\s*=/);
    if (!match) break;
    const name = match[1].toLowerCase();
    p += match[0].length;
    while (/\s/.test(text[p] || '')) p++;
    let value = '';
    if (text[p] === '{' || text[p] === '"') {
      const start = text[p++];
      const end = start === '{' ? '}' : '"';
      let depth = 1;
      while (p < text.length && depth > 0) {
        const ch = text[p++];
        if (ch === '\\' && text[p] === end) { value += ch + text[p++]; continue; }
        if (start === '{' && ch === '{') depth++;
        else if (ch === end) depth--;
        if (depth > 0) value += ch;
      }
    } else {
      const start = p;
      while (p < text.length && text[p] !== ',') p++;
      value = text.slice(start,p).trim();
    }
    fields[name] = value.replace(/[{}]/g,'').replace(/\\([%&_#])/g,'$1').replace(/\s+/g,' ').trim();
  }
  return fields;
}

function parseBibtex(text, origin = '') {
  const src = String(text || '');
  const entries = [];
  const marker = /@([a-zA-Z]+)\s*([({])/g;
  let m;
  while ((m = marker.exec(src))) {
    const type = m[1].toLowerCase();
    const closing = m[2] === '(' ? ')' : '}';
    let p = marker.lastIndex, depth = 1;
    const start = p;
    let quote = false;
    while (p < src.length && depth) {
      const ch = src[p++];
      if (ch === '"' && src[p-2] !== '\\') quote = !quote;
      if (quote) continue;
      if (ch === m[2]) depth++;
      else if (ch === closing) depth--;
    }
    marker.lastIndex = p;
    if (['comment','string','preamble'].includes(type)) continue;
    const raw = src.slice(start, depth===0?p-1:p);
    const comma = raw.indexOf(',');
    if (comma < 0) continue;
    const key = raw.slice(0,comma).trim();
    if (!key) continue;
    const fields = splitBibFields(raw.slice(comma+1));
    entries.push({key, type, title:fields.title || fields.booktitle || '(untitled)', author:fields.author || fields.editor || '', year:fields.year || (fields.date || '').slice(0,4), venue:fields.journal || fields.journaltitle || fields.booktitle || fields.publisher || '', doi:fields.doi || '', origin});
  }
  return entries;
}
function parseCslJson(text, origin = '') {
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  const records = Array.isArray(data) ? data : (Array.isArray(data.references) ? data.references : []);
  return records.filter(x=>x && typeof x.id === 'string').map(x=>{
    const authors = Array.isArray(x.author) ? x.author.map(a=>a.literal || [a.given,a.family].filter(Boolean).join(' ')).join(', ') : '';
    const dates = x.issued?.['date-parts']?.[0] || x['event-date']?.['date-parts']?.[0] || [];
    return {key:x.id, type:x.type || '', title:x.title || '(untitled)', author:authors, year:String(dates[0] || x.year || ''), venue:x['container-title'] || x.publisher || '', doi:x.DOI || '', origin};
  });
}
function indexBibliography(files) {
  const byKey = new Map();
  const duplicates = [];
  for (const file of files) {
    const records = /\.json$/i.test(file.name) ? parseCslJson(file.content,file.name) : parseBibtex(file.content,file.name);
    for (const item of records) {
      if (byKey.has(item.key)) duplicates.push(item.key);
      else byKey.set(item.key,item);
    }
  }
  return { entries:[...byKey.values()].sort((a,b)=>a.key.localeCompare(b.key)), duplicates:[...new Set(duplicates)] };
}
module.exports = { citationOccurrences, parseBibtex, parseCslJson, indexBibliography };
