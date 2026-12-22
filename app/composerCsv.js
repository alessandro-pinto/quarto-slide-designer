'use strict';
// CSV is the editable data source; chart JSON caches validated, typed rows.
// No spreadsheet dependency, shell execution, or HTML transformations.
const path=require('node:path');
const chart=require('./chartSupport');
const MAX_CSV_BYTES=2*1024*1024,MAX_ROWS=5000;
function parseCsv(input){
  const text=String(input??'').replace(/^\uFEFF/,'');
  if(Buffer.byteLength(text,'utf8')>MAX_CSV_BYTES)throw new Error('CSV exceeds 2 MB.');
  const records=[];let row=[],field='',inQuote=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(inQuote){
      if(c==='"'&&text[i+1]==='"'){field+='"';i++;}
      else if(c==='"')inQuote=false;
      else field+=c;
    }else if(c==='"'){
      if(field.length)throw new Error('Invalid quote in CSV field.');
      inQuote=true;
    }else if(c===','){row.push(field);field='';}
    else if(c==='\r'||c==='\n'){
      row.push(field);field='';
      if(row.some(s=>s!==''))records.push(row);
      if(records.length>MAX_ROWS+1)throw new Error('CSV exceeds 5000 data rows.');
      row=[];if(c==='\r'&&text[i+1]==='\n')i++;
    }else field+=c;
  }
  if(inQuote)throw new Error('Unclosed CSV quoted field.');
  row.push(field);if(row.some(s=>s!==''))records.push(row);
  if(records.length<2)throw new Error('CSV must contain a header and at least one data row.');
  const columns=records.shift().map(s=>s.trim());
  if(columns.some(s=>!s||s.length>60||!/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(s)))
    throw new Error('CSV headers must be unique identifiers (letters, numbers, hyphen, underscore; start with a letter).');
  if(new Set(columns).size!==columns.length)throw new Error('Duplicate CSV column names.');
  const rows=records.map((values,i)=>{
    if(values.length!==columns.length)throw new Error(`CSV row ${i+2} has ${values.length} columns; expected ${columns.length}.`);
    return Object.fromEntries(columns.map((key,j)=>{
      const raw=values[j].trim();
      const value=raw!==''&&Number.isFinite(Number(raw))?Number(raw):raw;
      return [key,value];
    }));
  });
  if(!rows.length)throw new Error('CSV has no data rows.');
  return {columns,rows};
}
function quoteCsv(value){const s=String(value??'');return /[",\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}
function csvFromSpec(spec){
  const rows=spec.data||[];
  const columns=[...new Set([...(spec.xKey?[spec.xKey]:[]),...(spec.groupKey?[spec.groupKey]:[]),...(spec.series||[]).map(s=>s.key),...(spec.valueKey?[spec.valueKey]:[]),...rows.flatMap(r=>Object.keys(r))])]
    .filter(key=>rows.some(r=>Object.hasOwn(r,key)));
  if(!columns.length)throw new Error('Chart has no columns to export.');
  return columns.map(quoteCsv).join(',')+'\n'+rows.map(r=>columns.map(k=>quoteCsv(r[k])).join(',')).join('\n')+'\n';
}
function linkedChart(spec,relative,csv){
  const {columns,rows}=parseCsv(csv);
  const next={...spec,data:rows,dataFile:relative};
  const numeric=columns.filter(key=>rows.some(r=>typeof r[key]==='number')&&rows.every(r=>typeof r[key]==='number'||r[key]===''));
  if(['bar','grouped_bar','stacked_bar','line','scatter'].includes(next.type)){
    if(!columns.includes(next.xKey))next.xKey=columns.find(k=>!numeric.includes(k))||columns[0];
    const valid=(next.series||[]).filter(s=>columns.includes(s.key)&&numeric.includes(s.key));
    const inferred=numeric.filter(k=>k!==next.xKey).slice(0,8).map((key,i)=>({key,name:key,color:chart.COLORS[i]}));
    next.series=valid.length?valid:inferred;
    if(!next.series.length)throw new Error('CSV needs at least one numeric series column.');
    next.valueKey=next.series[0].key;
  }else if(next.type==='histogram'||next.type==='boxplot'||next.type==='heatmap'){
    if(!columns.includes(next.valueKey)||!numeric.includes(next.valueKey)){
      next.valueKey=numeric.find(k=>k!==next.xKey)||numeric[0];
    }
    if(!next.valueKey)throw new Error('CSV needs a numeric value column.');
    if(next.type==='boxplot'&&!columns.includes(next.groupKey))next.groupKey=columns.find(k=>k!==next.valueKey)||columns[0];
    if(next.type==='heatmap'){
      const categories=columns.filter(k=>k!==next.valueKey);
      if(!columns.includes(next.xKey))next.xKey=categories[0];
      if(!columns.includes(next.groupKey))next.groupKey=categories.find(k=>k!==next.xKey)||categories[1];
    }
  }
  chart.validate(next);
  return next;
}
function safeLocalPath(root,relative,extension){
  const name=String(relative||'').replace(/\\/g,'/');
  if(!name||name.startsWith('/')||!new RegExp(`\\.${extension}$`,'i').test(name)||name.split('/').some(p=>!p||p==='.'||p==='..')||! /^[a-zA-Z0-9_.\-/]+$/.test(name))throw new Error(`Invalid local .${extension} path.`);
  const result=path.resolve(root,name);
  if(!result.startsWith(path.resolve(root)+path.sep))throw new Error('Linked file must be inside the presentation folder.');
  return result;
}
module.exports={parseCsv,csvFromSpec,linkedChart,safeLocalPath,MAX_CSV_BYTES};
