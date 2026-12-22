'use strict';
// Deterministic, dependency-free SVG output for editable QSD scientific charts.
// The JSON spec, not the SVG, is the editable canonical chart asset.
const fs = require('node:fs');
const path = require('node:path');
const TYPES = Object.freeze(['line','scatter','bar','grouped_bar','stacked_bar','histogram','boxplot','heatmap']);
const COLORS = ['#477ca7','#bb5b55','#b88a49','#39866c','#786ca5','#5e8b8d','#a77764','#607d95'];
const esc = x => String(x ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const num = x => (x === '' || x == null ? NaN : Number(x));
// Geometry coordinates use compact SVG precision; quantitative values must NOT
// use this formatter or small real numbers become displayed as zero.
const fmt = x => !Number.isFinite(x) ? '' : Math.abs(x) >= 100 ? String(Math.round(x)) : Number(x.toFixed(1)).toString();
// Show enough significant digits to distinguish measured quantities, including
// sub-milliunit readings, without exposing floating-point representation noise.
function formatValue(value){
  if(!Number.isFinite(value))return '';
  if(value===0)return '0';
  return String(Number(value.toPrecision(8)));
}
// Axis ticks derive their precision from the visible tick interval, not a fixed
// number of decimal places. Extremely small intervals use scientific notation.
function axisTickFormatter(min,max,steps){
  const step=Math.abs((max-min)/steps);
  if(!Number.isFinite(step)||step===0)return formatValue;
  const decimalPlaces=Math.max(0,Math.min(12,Math.ceil(-Math.log10(step))+1));
  if(step<1e-7 || Math.max(Math.abs(min),Math.abs(max))>=1e10){
    return value=>value===0?'0':Number(value.toPrecision(4)).toExponential(2).replace(/\.00e/,'e').replace(/(\.[0-9]*?)0+e/,'$1e');
  }
  return value=>String(Number(value.toFixed(decimalPlaces)));
}
// Retain the useful previous rounding for ordinary-size bars, but allow
// subunit scales. Example: 0.028889 -> 0.03 rather than the former minimum 10.
function barMaximum(value){
  if(!Number.isFinite(value)||value<=0)return 1;
  const mag=10**Math.floor(Math.log10(value));
  return Math.ceil(value/mag-1e-12)*mag;
}
const finite = (x,label) => { const y=num(x); if(!Number.isFinite(y)) throw new Error(`${label} must be numeric.`); return y; };
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
const ax = s => ({'font-family':'Arial,Helvetica,sans-serif',fill:'#273b4b'});
const text = (x,y,value,opts={}) => `<text x="${fmt(x)}" y="${fmt(y)}" font-family="Arial,Helvetica,sans-serif" font-size="${opts.size||19}" fill="${opts.color||'#273b4b'}"${opts.anchor?` text-anchor="${opts.anchor}"`:''}${opts.weight?` font-weight="${opts.weight}"`:''}>${esc(value)}</text>`;
const line = (x1,y1,x2,y2,color='#dce3e9',width=1,dash='') => `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const rect = (x,y,w,h,fill,rx=0) => `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(Math.max(0,w))}" height="${fmt(Math.max(0,h))}" fill="${fill}"${rx?` rx="${rx}"`:''}/>`;
const pathEsc = x => esc(x);
const dataLimit = 5000;
// Pixel sizes in the source SVG's 1100x620 coordinate system. They are saved in
// the canonical .chart.json spec, so the canvas, Reveal and PDF share typography.
const DEFAULT_TYPOGRAPHY = Object.freeze({title:30,subtitle:19,axis:22,tick:19,legend:20,value:20});
const FONT_SIZE_MIN = 10;
const FONT_SIZE_MAX = 64;
// Layout is kept in the editable chart spec. Automatic layout is intentionally
// the default: users should not have to shorten category names to avoid clipping.
function normalizeLayout(source){
  if(source===undefined || source===null)return {};
  if(typeof source!=='object' || Array.isArray(source))throw new Error('layout must be an object.');
  const out={};
  for(const [key,value] of Object.entries(source)){
    if(key==='categoryLabelWidth'){
      if(!Number.isInteger(value) || value<120 || value>480)throw new Error('layout.categoryLabelWidth must be 120–480 SVG pixels.');
    }else if(key==='legendColumns'){
      if(!Number.isInteger(value) || value<1 || value>8)throw new Error('layout.legendColumns must be between 1 and 8, or omitted for Auto.');
    }else throw new Error(`Unknown layout setting ${key}.`);
    out[key]=value;
  }
  return out;
}
// Deterministic conservative Arial width estimate, without browser or npm
// dependencies. All text remains genuine SVG text; it is never rasterized.
function measuredWidth(value,size){
  let units=0;
  for(const c of String(value??'')){
    if(/[ilI.,:;!| '\t]/.test(c))units+=.29;
    else if(/[MW@#%&]/.test(c))units+=.91;
    else if(/[mw]/.test(c))units+=.79;
    else if(/[A-Z0-9]/.test(c))units+=.68;
    else if(/[()\[\]{}\/_+-]/.test(c))units+=.42;
    else units+=.56;
  }
  return units*size*1.09;
}
function fitText(value,size,width){
  const str=String(value??'');
  if(measuredWidth(str,size)<=width)return str;
  let out='';for(const c of str){if(measuredWidth(out+c+'…',size)>width)break;out+=c;}
  return out+'…';
}
function wrapText(value,size,maxWidth,maxLines=2){
  const input=String(value??'').trim();
  if(!input)return [''];
  const words=input.split(/\s+/),lines=[];let current='';
  for(const word of words){
    const combined=current?current+' '+word:word;
    if(measuredWidth(combined,size)<=maxWidth){current=combined;continue;}
    if(current){lines.push(current);current='';}
    if(measuredWidth(word,size)<=maxWidth){current=word;continue;}
    // A single unbroken word should wrap rather than disappear off-slide.
    for(const char of word){
      if(measuredWidth(current+char,size)>maxWidth && current){lines.push(current);current='';}
      current+=char;
    }
  }
  if(current)lines.push(current);
  if(lines.length<=maxLines)return lines;
  return [...lines.slice(0,maxLines-1),fitText(lines.slice(maxLines-1).join(' '),size,maxWidth)];
}
function categoryColumn(rows,key,tick,manualWidth){
  const longest=Math.max(0,...rows.map((r,i)=>measuredWidth(String(r[key]??`Group ${i+1}`),tick)));
  const width=manualWidth ?? clamp(Math.ceil(longest+20),165,465);
  // Keep a useful plotting region even if the labels are exceptionally long.
  return {x0:Math.max(205,Math.min(515,40+width)),maxTextWidth:Math.max(100,width-10)};
}
function legendLayout(items,x0,x1,top,font,columns){
  if(!items.length)return {height:0,entries:[]};
  const available=x1-x0,marker=14,markerGap=12,itemGap=30;
  const rowHeight=Math.max(29,Math.ceil(font*1.38));
  const entries=[];let x=x0,row=0;
  if(columns){
    const colCount=Math.min(columns,items.length),colW=available/colCount;
    for(let i=0;i<items.length;i++){
      const col=i%colCount;row=Math.floor(i/colCount);
      entries.push({x:x0+col*colW,row,name:fitText(items[i].name,font,Math.max(10,colW-marker-markerGap-itemGap)),color:items[i].color,fullName:items[i].name});
    }
  }else{
    const maxItemWidth=Math.max(80,available*.72);
    for(const item of items){
      const name=fitText(item.name,font,maxItemWidth-marker-markerGap-itemGap);
      const width=marker+markerGap+measuredWidth(name,font)+itemGap;
      if(x+width>x1 && x>x0){row++;x=x0;}
      entries.push({x,row,name,color:item.color,fullName:item.name});x+=width;
    }
    // Eight extremely long series names would otherwise consume the plot.
    // Use compact columns and ellipses, never overlap the plotting area.
    if(row>=4)return legendLayout(items,x0,x1,top,font,2);
  }
  const count=Math.max(...entries.map(e=>e.row))+1;
  return {height:count*rowHeight+16,entries:entries.map(e=>({...e,y:top+font+e.row*rowHeight}))};
}

function normalizeTypography(source){
  if(source !== undefined && (source === null || typeof source !== 'object' || Array.isArray(source)))
    throw new Error('typography must be an object with title, subtitle, axis, tick, legend and value sizes.');
  const result={...DEFAULT_TYPOGRAPHY};
  if(source === undefined)return result;
  for(const [key,val] of Object.entries(source)){
    if(!Object.hasOwn(DEFAULT_TYPOGRAPHY,key))throw new Error(`Unknown typography field ${key}.`);
    if(typeof val !== 'number' || !Number.isInteger(val) || val<FONT_SIZE_MIN || val>FONT_SIZE_MAX)
      throw new Error(`typography.${key} must be an integer from ${FONT_SIZE_MIN} to ${FONT_SIZE_MAX} SVG pixels.`);
    result[key]=val;
  }
  return result;
}
function validate(spec){
  if(!spec || typeof spec!=='object' || Array.isArray(spec)) throw new Error('Chart specification must be an object.');
  const type=String(spec.type||'');
  if(!TYPES.includes(type))throw new Error(`Unsupported chart type ${type}.`);
  if(!Array.isArray(spec.data) || spec.data.length > dataLimit)throw new Error('Chart data must be an array of at most 5000 rows.');
  if(spec.data.some(r=>r==null || typeof r !== 'object' || Array.isArray(r)))throw new Error('Each data row must be an object.');
  if(spec.data.length===0)throw new Error('Chart data cannot be empty.');
  const fields=['title','subtitle','xLabel','yLabel','xKey','valueKey','groupKey','orientation'];
  for(const field of fields) if(spec[field]!==undefined && (typeof spec[field]!=='string'||spec[field].length>200))throw new Error(`${field} must be a string of up to 200 characters.`);
  if(spec.series!==undefined){
    if(!Array.isArray(spec.series)||spec.series.length>8||spec.series.some(s=>!s||typeof s!=='object'||typeof s.key!=='string'||!/^[a-zA-Z0-9_-]{1,60}$/.test(s.key)))throw new Error('series must contain at most eight {key,name} objects.');
  }
  if(spec.bins!==undefined && (!Number.isInteger(spec.bins)||spec.bins<2||spec.bins>50))throw new Error('bins must be 2–50.');
  // Numeric axis limits are independent of histogram bin count. Omitted/empty
  // limits mean automatic bounds; explicit zero must be retained.
  for(const k of ['xMin','xMax','yMin','yMax']){
    if(spec[k] !== undefined && spec[k] !== null && (typeof spec[k]!=='number' || !Number.isFinite(spec[k])))
      throw new Error(`${k} must be a finite number, or omitted for Auto.`);
  }
  if(spec.xMin!=null && spec.xMax!=null && spec.xMin>=spec.xMax)throw new Error('xMin must be smaller than xMax.');
  if(spec.yMin!=null && spec.yMax!=null && spec.yMin>=spec.yMax)throw new Error('yMin must be smaller than yMax.');
  if(type==='heatmap' && ['xMin','xMax','yMin','yMax'].some(k=>spec[k]!=null))
    throw new Error('Heatmap axes are categorical. Numeric axis limits are not supported.');
  if(['bar','grouped_bar','stacked_bar','boxplot'].includes(type) && (spec.yMin!=null || spec.yMax!=null))
    throw new Error(`${type} has categorical rows; use xMin/xMax for its numeric axis.`);
  if(spec.dataFile!==undefined && (typeof spec.dataFile!=='string'||!/^data\/[a-zA-Z0-9_.\-/]+\.csv$/i.test(spec.dataFile)||spec.dataFile.split('/').some(p=>p==='..'||p==='.'||!p)))throw new Error('dataFile must be a safe relative data/*.csv path.');
  const result={version:1,rendererVersion:4,type,title:String(spec.title||''),subtitle:String(spec.subtitle||''),xLabel:String(spec.xLabel||''),yLabel:String(spec.yLabel||''),xKey:String(spec.xKey||'category'),valueKey:String(spec.valueKey||'value'),groupKey:String(spec.groupKey||'group'),orientation:spec.orientation==='vertical'?'vertical':'horizontal', bins:spec.bins||10, series:(spec.series||[]).map((s,i)=>({key:s.key,name:String(s.name||s.key).slice(0,75),color:/^#[0-9a-f]{6}$/i.test(s.color||'')?s.color:COLORS[i]})),typography:normalizeTypography(spec.typography),layout:normalizeLayout(spec.layout),data:spec.data};
  if(spec.dataFile)result.dataFile=spec.dataFile;
  if(!result.series.length && ['line','scatter','bar','grouped_bar','stacked_bar'].includes(type))result.series=[{key:result.valueKey,name:'Value',color:COLORS[0]}];
  if(type==='heatmap' && !spec.xKey) result.xKey='x';
  for(const key of ['xMin','xMax','yMin','yMax'])if(spec[key] !== undefined && spec[key] !== null) result[key]=spec[key];
  return result;
}
function makeExample(type){
  const base={version:1,type,title:'Example data — replace with your results',xLabel:'',yLabel:'',xKey:'category'};
  if(type==='line'||type==='scatter')return {...base,xKey:'miss_share',xLabel:'Injected miss share (%)',yLabel:'Collision rate (%)',series:[{key:'persistent',name:'Persistent omissions',color:'#bb5b55'},{key:'framewise',name:'Frame-wise misses',color:'#477ca7'}],data:[{miss_share:0,persistent:0,framewise:0},{miss_share:10,persistent:16,framewise:0},{miss_share:25,persistent:38,framewise:0},{miss_share:50,persistent:59.5,framewise:0},{miss_share:100,persistent:87,framewise:13}]};
  if(type==='bar')return {...base,xKey:'metric',xLabel:'',yLabel:'Accuracy (%)',series:[{key:'value',name:'Accuracy'}],data:[{metric:'Object recall',value:30.8},{metric:'Direction accuracy',value:23.3},{metric:'Distance accuracy',value:32.9},{metric:'Size accuracy',value:58.9}]};
  if(type==='grouped_bar')return {...base,xKey:'metric',series:[{key:'system_a',name:'System A'},{key:'system_b',name:'System B'}],data:[{metric:'Recall',system_a:68,system_b:55},{metric:'Precision',system_a:48,system_b:62},{metric:'Distance',system_a:81,system_b:69}]};
  if(type==='stacked_bar')return {...base,xKey:'system',xLabel:'Worlds',series:[{key:'success',name:'Reached goal',color:'#36866d'},{key:'collision',name:'Collision',color:'#bb5b55'},{key:'timeout',name:'Timeout',color:'#b88a49'}],data:[{system:'Camera oracle',success:30,collision:0,timeout:0},{system:'Qwen + depth',success:11,collision:2,timeout:17},{system:'Qwen + ground ray',success:1,collision:12,timeout:17}]};
  if(type==='histogram')return {...base,valueKey:'value',xLabel:'Measurement',yLabel:'Frequency',bins:9,data:Array.from({length:80},(_,i)=>({value:Math.round((23+12*Math.sin(i*2.4)+6*Math.cos(i*1.31))*10)/10}))};
  if(type==='boxplot')return {...base,groupKey:'group',valueKey:'value',yLabel:'Error',data:['Baseline','Method A','Method B'].flatMap((group,j)=>Array.from({length:35},(_,i)=>({group,value:Math.round((j===0?18:j===1?12:8)+(Math.sin(i*1.7+j)*5)+(i%13===0?7:0))*10/10})))};
  return {...base,xKey:'x',groupKey:'y',valueKey:'value',data:['Temp','Pressure','Flux','Entropy'].flatMap((y,j)=>['Temp','Pressure','Flux','Entropy'].map((x,i)=>({x,y,value:i===j?1:Math.round(Math.cos(i+j*2)*80)/100}))) };
}
function niceMax(v){if(v<=0||!Number.isFinite(v))return 1;const mag=10**Math.floor(Math.log10(v));const frac=v/mag;return (frac<=1?1:frac<=2?2:frac<=5?5:10)*mag;}
function bounds(vals,includeZero=false){
  const finiteVals=vals.map(num).filter(Number.isFinite);
  if(!finiteVals.length)return [0,1];
  let min=Math.min(...finiteVals),max=Math.max(...finiteVals);
  if(includeZero){min=Math.min(0,min);max=Math.max(0,max);}
  if(min===max){const delta=Math.abs(min)*0.2||1;min-=delta;max+=delta;}
  return [min,max];
}
// Resolve explicit limits against the automatic range. If only one endpoint is
// provided, adapt the automatic opposite endpoint when needed to stay valid.
function axisBounds(autoMin,autoMax,manualMin,manualMax){
  let min=manualMin ?? autoMin, max=manualMax ?? autoMax;
  if(min>=max){
    const gap=Math.max(1,Math.abs(manualMin ?? manualMax ?? 1)*0.1);
    if(manualMin!=null && manualMax==null)max=min+gap;
    else if(manualMax!=null && manualMin==null)min=max-gap;
    else max=min+gap;
  }
  return [min,max];
}
function svgFor(raw){
  const s=validate(raw),W=1100,H=620;
  const font=s.typography;
  const bits=[rect(0,0,W,H,'#ffffff')];
  const place=(x,y,t,o)=>bits.push(text(x,y,t,o));
  const put=(x,y,w,h,col,rx=0)=>bits.push(rect(x,y,w,h,col,rx));
  const stroke=(...args)=>bits.push(line(...args));
  const titleSpace=s.title?48:0;
  if(s.title)place(60,48,s.title,{size:font.title,weight:700});
  if(s.subtitle)place(60,76,s.subtitle,{size:font.subtitle,color:'#63717c'});
  const top=100+(s.subtitle?14:0),bottom=540;
  const color=(i)=>s.series[i]?.color||COLORS[i%COLORS.length];
  const series=s.series;
  const axisX=(x0,x1,y0,y1,min,max,n=5)=>{
    const formatTick=axisTickFormatter(min,max,n);
    for(let i=0;i<=n;i++){const v=min+(max-min)*i/n,x=x0+(x1-x0)*i/n;stroke(x,y0,x,y1,'#e6ebef');place(x,y1+26,formatTick(v),{size:font.tick,anchor:'middle',color:'#52636e'});}
    stroke(x0,y1,x1,y1,'#91a0aa',1.5);
  };
  const axisY=(x0,x1,y0,y1,min,max,n=4)=>{
    const formatTick=axisTickFormatter(min,max,n);
    for(let i=0;i<=n;i++){const v=min+(max-min)*i/n,y=y1-(y1-y0)*i/n;stroke(x0,y,x1,y,'#e7ebef');place(x0-13,y+5,formatTick(v),{size:font.tick,anchor:'end',color:'#52636e'});}
    stroke(x0,y0,x0,y1,'#91a0aa',1.5);
  };
  const drawLegend=(layout)=>{
    for(const e of layout.entries){
      put(e.x,e.y-font.legend*.73,14,14,e.color,3);
      place(e.x+26,e.y,e.name,{size:font.legend,color:'#40515c'});
      if(e.name!==e.fullName){bits.push(`<title>${esc(e.fullName)}</title>`);}
    }
  };
  const drawRowLabel=(raw,x,cy,width,spacing)=>{
    const maxLines=clamp(Math.floor((spacing-5)/(font.tick*1.16)),1,3);
    const lines=wrapText(raw,font.tick,width,maxLines),lh=font.tick*1.17;
    lines.forEach((word,i)=>place(x,cy+font.tick*.33+(i-(lines.length-1)/2)*lh,word,{size:font.tick,anchor:'end'}));
  };
  if(s.type==='line'||s.type==='scatter'){
    const x0=120,x1=1030;
    const lg=legendLayout(series.map((r,i)=>({...r,color:color(i)})),x0,x1,top,font.legend,s.layout.legendColumns);
    const y0=top+17+lg.height,y1=bottom-12;
    if(y0>y1-120)throw new Error('Chart legend consumes too much room. Reduce legend font size or use more legend columns.');
    const xs=s.data.map(r=>r[s.xKey]),numeric=xs.every(v=>Number.isFinite(num(v)));
    if(!numeric && (s.xMin!=null || s.xMax!=null))throw new Error('X limits require a numeric X column for line/scatter charts.');
    const all=series.flatMap(ser=>s.data.map(r=>num(r[ser.key]))).filter(Number.isFinite);
    const [autoMinY,autoMaxY]=bounds(all,true);
    const [minY,maxY]=axisBounds(Math.min(0,autoMinY),niceMax(autoMaxY),s.yMin,s.yMax);
    const xvals=numeric?xs.map(num):[];
    let minX=numeric?Math.min(...xvals):0,maxX=numeric?Math.max(...xvals):Math.max(1,s.data.length-1);
    if(minX===maxX){minX-=0.5;maxX+=0.5;}
    [minX,maxX]=axisBounds(minX,maxX,s.xMin,s.xMax);
    const xScale=v=>x0+(x1-x0)*(v-minX)/(maxX-minX);
    const yScale=v=>y1-(y1-y0)*(v-minY)/(maxY-minY);
    axisY(x0,x1,y0,y1,minY,maxY);axisX(x0,x1,y0,y1,minX,maxX);
    bits.push(`<defs><clipPath id="qsd-chart-plot-clip"><rect x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}"/></clipPath></defs>`);
    bits.push('<g clip-path="url(#qsd-chart-plot-clip)">');
    for(let i=0;i<series.length;i++){
      const sr=series[i];const pts=s.data.map((r,j)=>({x:xScale(numeric?num(r[s.xKey]):j),y:yScale(num(r[sr.key])),v:num(r[sr.key])})).filter(p=>Number.isFinite(p.v));
      if(s.type==='line'&&pts.length>1)bits.push(`<polyline fill="none" stroke="${color(i)}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p=>`${fmt(p.x)},${fmt(p.y)}`).join(' ')}"/>`);
      for(const p of pts)bits.push(`<circle cx="${fmt(p.x)}" cy="${fmt(p.y)}" r="${s.type==='scatter'?6:5.5}" fill="${color(i)}"/>`);
    }
    bits.push('</g>');
    drawLegend(lg);
    if(s.xLabel)place((x0+x1)/2,H-22,s.xLabel,{size:font.axis,anchor:'middle'});
    if(s.yLabel)place(x0,top-29,s.yLabel,{size:font.axis});
  }else if(['bar','grouped_bar','stacked_bar'].includes(s.type)){
    const rows=s.data.slice(0,40);
    const col=categoryColumn(rows,s.xKey,font.tick,s.layout.categoryLabelWidth);
    const x0=col.x0,x1=1035;
    const lg=s.type==='bar'?{height:0,entries:[]}:legendLayout(series.map((r,i)=>({...r,color:color(i)})),x0,x1,top,font.legend,s.layout.legendColumns);
    const y0=top+17+lg.height,y1=bottom;
    if(y0>y1-120)throw new Error('Chart legend consumes too much room. Reduce legend font size, shorten series names, or set layout.legendColumns.');
    const gap=(y1-y0)/(rows.length||1),barH=Math.min(55,gap*(s.type==='grouped_bar'?0.57:0.46));
    let max=0;for(const r of rows){let v=s.type==='stacked_bar'?series.reduce((sum,sr)=>sum+Math.max(0,num(r[sr.key])||0),0):Math.max(0,...series.map(sr=>num(r[sr.key])||0));max=Math.max(max,v);}
    const upper=s.type==='bar' && s.yLabel.includes('%') ? Math.max(100,barMaximum(max)) : barMaximum(max);
    const [minX,maxX]=axisBounds(0,upper,s.xMin,s.xMax);
    const xScale=v=>x0+(x1-x0)*(v-minX)/(maxX-minX);
    // If the automatic range is a tidy multiple of its magnitude, put ticks
    // on tidy values as well (0, .01, .02, .03 instead of .006 increments).
    const span=maxX-minX,mag=10**Math.floor(Math.log10(span));
    const tidy=span/mag,segments=Number.isInteger(Math.round(tidy*1e8)/1e8) && minX===0 && tidy>=3 && tidy<=5 ? Math.round(tidy) : 5;
    axisX(x0,x1,y0,y1,minX,maxX,segments);
    bits.push(`<defs><clipPath id="qsd-chart-plot-clip"><rect x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}"/></clipPath></defs>`);
    rows.forEach((r,j)=>{
      const cy=y0+gap*(j+0.5);
      drawRowLabel(String(r[s.xKey]??`Group ${j+1}`),x0-19,cy,x0-45,gap);
      bits.push('<g clip-path="url(#qsd-chart-plot-clip)">');
      const bar=(start,end,top,height,fill,rx=0)=>put(xScale(start),top,xScale(end)-xScale(start),height,fill,rx);
      if(s.type==='stacked_bar'){
        let pos=0;
        series.forEach((sr,i)=>{const v=Math.max(0,num(r[sr.key])||0);const before=pos;pos+=v;
          if(v>0){bar(before,pos,cy-barH/2,barH,color(i));if(xScale(pos)-xScale(before)>35)place((xScale(before)+xScale(pos))/2,cy+6,formatValue(v),{size:font.value,weight:700,color:'#ffffff',anchor:'middle'});}
        });
      }else if(s.type==='grouped_bar'){
        const subH=Math.max(5,Math.min(22,(barH*1.45)/Math.max(1,series.length))),start=cy-series.length*subH/2;
        series.forEach((sr,i)=>{const v=Math.max(0,num(r[sr.key])||0);bar(0,v,start+i*subH+1,subH-2,color(i),2);});
      }else{
        const v=Math.max(0,num(r[series[0].key])||0);
        bar(minX,maxX,cy-barH/2,barH,'#e9eef1',6);bar(0,v,cy-barH/2,barH,color(0),6);
      }
      bits.push('</g>');
      if(s.type==='bar'){
        const v=Math.max(0,num(r[series[0].key])||0);
        // Very long bars would put a dark value label over the colored fill.
        // For those, place a white label wholly inside the bar instead.
        const inside=xScale(v)>x1-125 && xScale(v)>x0+170;
        place(inside?xScale(v)-12:x1-1,cy+6,`${formatValue(v)}${s.yLabel.includes('%')?'%':''}`,{size:font.value,anchor:'end',weight:700,color:inside?'#ffffff':'#273b4b'});
      }
    });
    if(s.type!=='bar')drawLegend(lg);
    if(s.xLabel)place((x0+x1)/2,H-25,s.xLabel,{size:font.axis,anchor:'middle'});
  }else if(s.type==='histogram'){
    const vals=s.data.map(r=>num(r[s.valueKey])).filter(Number.isFinite);if(!vals.length)throw new Error(`Histogram requires numeric ${s.valueKey} values.`);
    const [autoMin,autoMax]=bounds(vals);
    const [minX,maxX]=axisBounds(autoMin,autoMax,s.xMin,s.xMax),bins=s.bins;
    const counts=Array(bins).fill(0);
    // Values outside the selected X window are excluded (not folded into edge bins).
    for(const v of vals){if(v<minX || v>maxX)continue;counts[clamp(Math.floor((v-minX)/(maxX-minX)*bins),0,bins-1)]++;}
    const x0=125,x1=1035,y0=top+12,y1=bottom;
    const [minY,maxY]=axisBounds(0,niceMax(Math.max(...counts)),s.yMin,s.yMax);
    axisY(x0,x1,y0,y1,minY,maxY,4);
    // If the automatic range is a tidy multiple of its magnitude, put ticks
    // on tidy values as well (0, .01, .02, .03 instead of .006 increments).
    const span=maxX-minX,mag=10**Math.floor(Math.log10(span));
    const tidy=span/mag,segments=Number.isInteger(Math.round(tidy*1e8)/1e8) && minX===0 && tidy>=3 && tidy<=5 ? Math.round(tidy) : 5;
    axisX(x0,x1,y0,y1,minX,maxX,segments);
    bits.push(`<defs><clipPath id="qsd-chart-plot-clip"><rect x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}"/></clipPath></defs>`);
    bits.push('<g clip-path="url(#qsd-chart-plot-clip)">');
    for(let i=0;i<bins;i++){
      const w=(x1-x0)/bins,height=(y1-y0)*Math.max(0,counts[i]-minY)/(maxY-minY);
      put(x0+i*w+1,y1-height,Math.max(0,w-3),height,COLORS[0]);
    }
    bits.push('</g>');
    if(s.xLabel)place((x0+x1)/2,H-25,s.xLabel,{size:font.axis,anchor:'middle'});
    if(s.yLabel)place(x0,top-15,s.yLabel,{size:font.axis});
  }else if(s.type==='boxplot'){
    const groups=[...new Set(s.data.map(r=>String(r[s.groupKey]??'')))].slice(0,12);const all=s.data.map(r=>num(r[s.valueKey])).filter(Number.isFinite);
    if(!all.length)throw new Error(`Boxplot requires numeric ${s.valueKey} values.`);
    const [autoMin,autoMax]=bounds(all),[minX,maxX]=axisBounds(autoMin,autoMax,s.xMin,s.xMax);
    const col=categoryColumn(groups.map(group=>({group})),'group',font.tick,s.layout.categoryLabelWidth);
    const x0=col.x0,x1=1035,y0=top+12,y1=bottom;axisX(x0,x1,y0,y1,minX,maxX);
    const vToX=v=>x0+(x1-x0)*(v-minX)/(maxX-minX);const quant=(arr,q)=>{const p=(arr.length-1)*q,a=Math.floor(p),b=Math.ceil(p);return arr[a]+(arr[b]-arr[a])*(p-a);};
    bits.push(`<defs><clipPath id="qsd-chart-plot-clip"><rect x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}"/></clipPath></defs>`);
    groups.forEach((g,i)=>{const vals=s.data.filter(r=>String(r[s.groupKey])===g).map(r=>num(r[s.valueKey])).filter(Number.isFinite).sort((a,b)=>a-b);if(!vals.length)return;
      const cy=y0+(i+0.5)*(y1-y0)/groups.length,q1=quant(vals,.25),q2=quant(vals,.5),q3=quant(vals,.75),lo=vals[0],hi=vals.at(-1);
      drawRowLabel(g,x0-19,cy,x0-45,(y1-y0)/groups.length);
      bits.push('<g clip-path="url(#qsd-chart-plot-clip)">');
      stroke(vToX(lo),cy,vToX(hi),cy,'#667f92',2);put(vToX(q1),cy-18,vToX(q3)-vToX(q1),36,COLORS[i%COLORS.length]);stroke(vToX(q2),cy-18,vToX(q2),cy+18,'#ffffff',3);stroke(vToX(lo),cy-11,vToX(lo),cy+11,'#667f92',2);stroke(vToX(hi),cy-11,vToX(hi),cy+11,'#667f92',2);
      bits.push('</g>');
    });
    if(s.xLabel)place((x0+x1)/2,H-25,s.xLabel,{size:font.axis,anchor:'middle'});
  }else if(s.type==='heatmap'){
    const xs=[...new Set(s.data.map(r=>String(r[s.xKey]??'')))].slice(0,24),ys=[...new Set(s.data.map(r=>String(r[s.groupKey]??'')))].slice(0,24);
    const col=categoryColumn(ys.map(group=>({group})),'group',font.tick,s.layout.categoryLabelWidth);
    const x0=col.x0,x1=1035,y0=top+20,y1=bottom,cellW=(x1-x0)/xs.length,cellH=(y1-y0)/ys.length;
    const vals=s.data.map(r=>num(r[s.valueKey])).filter(Number.isFinite),[mn,mx]=bounds(vals);
    const hue=v=>{const t=clamp((v-mn)/(mx-mn),0,1);return `rgb(${Math.round(38+(236-38)*(1-t))},${Math.round(93+(245-93)*(1-Math.abs(2*t-1)))},${Math.round(174+(230-174)*(1-t))})`;};
    ys.forEach((y,j)=>{drawRowLabel(y,x0-19,y0+(j+.5)*cellH,x0-45,cellH);xs.forEach((x,i)=>{const r=s.data.find(r=>String(r[s.xKey])===x&&String(r[s.groupKey])===y);const v=r?num(r[s.valueKey]):NaN;put(x0+i*cellW+2,y0+j*cellH+2,cellW-4,cellH-4,Number.isFinite(v)?hue(v):'#f0f1f3',3);if(Number.isFinite(v)&&cellW>50&&cellH>28)place(x0+(i+.5)*cellW,y0+(j+.5)*cellH+5,formatValue(v),{size:font.value,anchor:'middle',color:v>(mn+mx)/2?'#ffffff':'#1d3345'});});});
    xs.forEach((x,i)=>place(x0+(i+.5)*cellW,y1+25,x.slice(0,12),{size:font.tick,anchor:'middle'}));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(s.title||s.type+' chart')}">${bits.join('')}</svg>`;
}
const chartStem = p => /^[a-zA-Z0-9][\w-]{0,90}\.chart\.json$/.test(path.basename(p||''));
function safeChartPath(relative){return typeof relative==='string' && /^charts\/[a-zA-Z0-9][\w-]{0,90}\.chart\.json$/.test(relative)?relative:null;}
function svgPathFor(relative){const p=safeChartPath(relative);if(!p)throw new Error('Expected a project-local charts/name.chart.json file.');return `figures/${path.basename(p,'.chart.json')}.svg`;}
function safeParse(json){if(typeof json!=='string'||json.length>2_000_000)throw new Error('Chart JSON is too large.');return validate(JSON.parse(json));}
module.exports={TYPES,COLORS,DEFAULT_TYPOGRAPHY,validate,makeExample,svgFor,safeChartPath,svgPathFor,safeParse};
