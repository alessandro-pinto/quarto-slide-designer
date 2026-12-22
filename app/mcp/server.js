#!/usr/bin/env node
'use strict';
// Local, dependency-free MCP stdio transport for Quarto Slide Designer.
// Never write protocol logs to stdout. The only file scope is QSD_PROJECT_ROOT.
const readline = require('node:readline');
const fs = require('node:fs');
const path = require('node:path');
const a = require('./authoring');
const chart = require('./chartAuthoring');

const properties = (props, required=[])=>({type:'object',properties:props,required,additionalProperties:false});
const str=(description)=>({type:'string',description});
const short=str('Project-root .qmd filename (default talk.qmd).');
const sha=str('Exact sha256 from the most recent qsd_project_info or successful editing tool. Required for safe edits.');
const idx={type:'integer',minimum:1,description:'One-based slide index from qsd_project_info.'};
const geometry={type:'object',description:'Optional absolute layout in 1280x720 slide coordinates.',properties:{x:{type:'number'},y:{type:'number'},width:{type:'number'},height:{type:'number'},fontSize:{type:'number'}},additionalProperties:false};
const editCommon={file:short,expectedSha256:sha,slideIndex:idx};
const TOOLS=[
  {name:'qsd_get_authoring_guide',description:'Read QSD native-object authoring, Markdown-first Composer/Slide Overview interaction, chart styling, and editable Draw.io Desktop CLI SVG export guidance before generating a talk.',inputSchema:properties({})},
  {name:'qsd_project_info',description:'Inspect current QSD .qmd, one-based slides, and source SHA-256. Must be called before every existing-file edit.',inputSchema:properties({file:short})},
  {name:'qsd_create_talk',description:'Create a NEW QSD project-root .qmd (and only missing QSD runtime files). Never overwrite an existing file. Existing JPL talks should be created with the VS Code template command instead.',inputSchema:properties({file:short,title:str('Presentation title'),author:str('Optional author')},['title'])},
  {name:'qsd_add_slide',description:'Insert a new section or ordinary slide with optional notes/TODO, preserving all other content.',inputSchema:properties({file:short,expectedSha256:sha,title:str('Short slide title'),section:{type:'boolean'},afterSlide:{type:'integer',minimum:0,description:'Insert after slide N (0 inserts first); omit to append.'},notes:str('Speaker notes'),todo:str('Non-rendered QSD TODO comment')},['expectedSha256','title'])},
  {name:'qsd_add_card',description:'Insert native positioned QSD card. Use comparison for a two-column Markdown pipe table and process for numbered workflow steps.',inputSchema:properties({...editCommon,template:{type:'string',enum:a.CARD_TYPES},heading:str('Prominent heading or metric'),body:str('Card body as Markdown'),geometry,comparisonLayout:{type:'string',enum:['side-by-side','stacked']}},['expectedSha256','slideIndex','template','heading','body'])},
  {name:'qsd_add_math_block',description:'Insert an editable positioned QSD math block with native numbered Quarto theorem/definition identifier or unnumbered proof.',inputSchema:properties({...editCommon,kind:{type:'string',enum:Object.keys(a.MATH_PREFIX)},title:str('Mathematical block title (not applicable for proof)'),label:str('Native Quarto label, e.g. def-invariant; auto-generated if omitted'),body:str('Markdown + LaTeX statement or proof body'),geometry},['expectedSha256','slideIndex','kind','body'])},
  {name:'qsd_add_visual_object',description:'Insert a native editable QSD textbox, table, equation, code, basic shape, connector arrow or linked image/Draw.io diagram. For Draw.io use kind=drawio and a pre-exported figures/*.drawio.svg (from the Desktop CLI -x -f svg -e).',inputSchema:properties({...editCommon,kind:{type:'string',enum:a.KINDS},content:str('Markdown content, equation body, code body or figures/file.drawio.svg path'),geometry,language:str('Code language'),shapeType:{type:'string',enum:['rectangle','roundrect','ellipse']},fill:str('Shape fill hex #RRGGBB or none'),stroke:str('Shape stroke hex #RRGGBB or none'),strokeWidth:{type:'number',minimum:0,maximum:12},coordinates:{type:'object',properties:{x1:{type:'number'},y1:{type:'number'},x2:{type:'number'},y2:{type:'number'}},required:['x1','y1','x2','y2'],additionalProperties:false},strokeColor:str('Arrow stroke color hex #RRGGBB')},['expectedSha256','slideIndex','kind'])},
  {name:'qsd_add_chart',description:'Create an editable native chart or graph: bar plot, grouped bars, stacked bars, histogram, boxplot, scatter plot, line plot or heatmap. Auto-fit category labels and legend; display small decimal values and adapt axis limits without rounding them to zero; store JSON and rendered SVG. Supply a structured chart spec; not an image paste.',inputSchema:properties({...editCommon,spec:{type:'object',description:'Chart spec for line/bar/scatter/histogram/boxplot/heatmap: type, data, xKey, series, title, axes, bins (histogram resolution only), optional numeric xMin/xMax/yMin/yMax (axis bounds), layout:{categoryLabelWidth,legendColumns} (automatic label padding and non-overlapping legends), typography:{title,subtitle,axis,tick,legend,value} integer SVG font sizes (10–64).',additionalProperties:true},type:{type:'string',enum:require('../chartSupport').TYPES},geometry},['expectedSha256','slideIndex'])},
  {name:'qsd_get_chart',description:'Read a native editable chart specification and its version hash.',inputSchema:properties({file:short,expectedSha256:sha,specPath:str('Project local charts/name.chart.json.')},['expectedSha256','specPath'])},
  {name:'qsd_update_chart',description:'Edit chart data, long category labels, legend layout/columns, colors, numeric axis bounds (spec.xMin/xMax/yMin/yMax), font sizes (spec.typography.title/subtitle/axis/tick/legend/value, 10–64), and chart layout (spec.layout.categoryLabelWidth or legendColumns). Regenerates SVG; requires current .qmd hash and chart hash; no .qmd rewrite.',inputSchema:properties({file:short,expectedSha256:sha,specPath:str('Project local charts/name.chart.json.'),expectedChartSha256:sha,spec:{type:'object',additionalProperties:true}},['expectedSha256','specPath','expectedChartSha256','spec'])},
  {name:'qsd_add_scientific_slide',description:'Add an editable scientific slide composition: chart + metrics, paired diagnostics, or outcome chart + evidence placeholders. Example data are explicitly placeholders.',inputSchema:properties({file:short,expectedSha256:sha,layout:{type:'string',enum:['chart_metrics','metric_columns','outcomes_evidence']},title:str('Slide title'),subtitle:str('Context subtitle'),takeaway:str('Evidence-backed main conclusion'),afterSlide:{type:'integer',minimum:0},notes:str('Speaker notes'),metrics:{type:'array',items:{type:'object',properties:{value:{type:'string'},label:{type:'string'}},additionalProperties:false},maxItems:2},chartSpecs:{type:'array',items:{type:'object',additionalProperties:true},maxItems:2,description:'Optional full chart specifications to replace the example data.'}},['expectedSha256','layout','title'])},
  {name:'qsd_update_object_content',description:'Replace the body of an existing card, theorem/proof, textbox, table, equation, or code object while preserving its stable object ID, theorem label and the surrounding source.',inputSchema:properties({...editCommon,objectId:str('Exact native data-qsd-id, e.g. obj-4'),content:str('New Markdown/body; for cards supply body without the card heading'),heading:str('Optional replacement for card heading')},['expectedSha256','slideIndex','objectId','content'])},
  {name:'qsd_delete_object',description:'Remove only the selected native slide object, preserving other content and ALL linked assets, including .drawio.svg. Does not delete underlying files.',inputSchema:properties({...editCommon,objectId:str('Exact native data-qsd-id')},['expectedSha256','slideIndex','objectId'])},
  {name:'qsd_set_speaker_notes',description:'Set native Quarto speaker notes for one slide without changing objects or other source sections.',inputSchema:properties({...editCommon,notes:str('Speaker notes Markdown')},['expectedSha256','slideIndex','notes'])},
  {name:'qsd_set_todo',description:'Set QSD non-rendered TODO comment on one slide.',inputSchema:properties({...editCommon,todo:str('TODO text')},['expectedSha256','slideIndex','todo'])},
  {name:'qsd_validate_talk',description:'Check QSD slide structure, duplicate object IDs, missing linked images, coordinate bounds, title/footer overlap, and possible object collisions. Warnings require visual inspection.',inputSchema:properties({file:short})}
];
const MAP={
  qsd_get_authoring_guide:async()=>({guide:fs.readFileSync(path.join(__dirname,'AUTHORING-GUIDE.md'),'utf8')}),
  qsd_project_info:async args=>a.info(args.file),
  qsd_create_talk:a.createTalk,
  qsd_add_slide:a.addSlide,
  qsd_add_card:args=>a.addObject(args,'card'),
  qsd_add_math_block:args=>a.addObject(args,'mathblock'),
  qsd_add_visual_object:args=>a.addObject(args,'visual'),
  qsd_update_object_content:a.updateObjectContent,
  qsd_add_chart:chart.addChart,
  qsd_get_chart:chart.chartInfo,
  qsd_update_chart:chart.updateChart,
  qsd_add_scientific_slide:chart.addScientificSlide,
  qsd_delete_object:a.deleteObject,
  qsd_set_speaker_notes:a.setNotes,
  qsd_set_todo:a.setTodo,
  qsd_validate_talk:a.validate
};
function output(data,isError=false){return {content:[{type:'text',text:JSON.stringify(data,null,2)}],isError};}
function rpcError(code,message){return {code,message};}
const PROMPT=`You are creating a native Quarto Slide Designer presentation, not a generic bullet-point Quarto deck. Call qsd_get_authoring_guide, then qsd_project_info (or qsd_create_talk for a new file). Build a visual narrative using qsd_add_scientific_slide, qsd_add_chart, qsd_add_slide, qsd_add_card, qsd_add_math_block, and qsd_add_visual_object. Favor data-driven charts and scientific slide layouts over bullet lists. For complex architecture/workflow diagrams use native Draw.io files and export embedded editable .drawio.svg via the Desktop CLI using the authoring guide, not manually generated SVG. Use deliberate 1280x720 positioning, titles, references and speaker notes, keeping the existing template and assets intact. Pass the updated sha256 from each tool result into the next editing call. Stop immediately on a version conflict; never overwrite dirty VS Code documents. Finally call qsd_validate_talk and inspect in Slide Designer/Quarto.`;
async function dispatch(req){
  if(!req || typeof req!=='object' || req.jsonrpc!=='2.0')throw rpcError(-32600,'Invalid JSON-RPC request.');
  const params=req.params||{};
  switch(req.method){
    case 'initialize':return {protocolVersion:['2026-07-28','2025-11-25','2025-06-18'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',capabilities:{tools:{listChanged:false},prompts:{listChanged:false}},serverInfo:{name:'quarto-slide-designer',version:'1.3.5'}};
    case 'ping':return {};
    case 'tools/list':return {tools:TOOLS};
    case 'tools/call':{
      const {name,arguments:args={}}=params;
      if(!MAP[name])throw rpcError(-32602,`Unknown tool ${name}`);
      try{ return output(await MAP[name](args)); }
      catch(e){return output({error:e.message||String(e),hint:'The file was not modified. Reinspect qsd_project_info if the SHA-256 changed.'},true);}
    }
    case 'prompts/list':return {prompts:[{name:'generate_qsd_presentation',description:'Generate a fully editable, card-oriented QSD technical presentation',arguments:[]}]};
    case 'prompts/get':return {description:'Create an editable Quarto Slide Designer presentation',messages:[{role:'user',content:{type:'text',text:PROMPT}}]};
    case 'notifications/initialized':return undefined;
    default:throw rpcError(-32601,`Method not found: ${req.method}`);
  }
}
const r=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
r.on('line',async line=>{
  let req;
  try{req=JSON.parse(line);}catch{process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:rpcError(-32700,'Parse error')})+'\n');return;}
  try{const result=await dispatch(req);if(req.id!==undefined)process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req.id,result:result??{}})+'\n');}
  catch(e){if(req.id!==undefined)process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req.id,error:e.code?e:rpcError(-32603,e.message||String(e))})+'\n');}
});
