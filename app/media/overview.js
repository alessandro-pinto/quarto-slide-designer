/* global acquireVsCodeApi */
'use strict';
(()=>{
  function init(postMessage){
  const grid=document.getElementById('slideGrid'),search=document.getElementById('slideSearch');
  const modal=document.getElementById('importOverlay'),importGrid=document.getElementById('importGrid');
  const status=document.getElementById('status'),counter=document.getElementById('counter');
  let items=[],version=-1,selected=-1,importItems=[],importSelected=new Set(),dragged=null;
  const post=(type,params={})=>postMessage({type,version,...params});
  const node=(tag,className,text)=>{
    const el=document.createElement(tag);if(className)el.className=className;
    if(text!==undefined)el.textContent=text;return el;
  };
  function createPreview(slide){
    const preview=node('div','preview');
    if(slide.headingBg)preview.style.backgroundColor=slide.headingBg;
    if(slide.level===1)preview.classList.add('section-preview');
    const heading=node('strong','preview-heading',slide.title||'Untitled');preview.appendChild(heading);
    if(slide.previewImage){
      const img=node('img','preview-image');img.src=slide.previewImage;img.alt='';img.loading='lazy';preview.appendChild(img);
    }else if(slide.objectTypes?.length){
      const icons=node('div','object-overview');
      slide.objectTypes.slice(0,5).forEach(type=>{
        const glyph={chart:'▥',drawio:'⬡',textbox:'T',shape:'▭',mathblock:'∑',image:'▧'}[type]||'▣';
        icons.appendChild(node('div','object-chip',glyph));
      });preview.appendChild(icons);
    }
    if(slide.preview)preview.appendChild(node('p','preview-summary',slide.preview));
    return preview;
  }
  function actionButton(label,title,handler){
    const b=node('button','card-action',label);b.type='button';b.title=title;b.setAttribute('aria-label',title);
    b.addEventListener('click',e=>{e.stopPropagation();handler();});return b;
  }
  function card(slide,importMode=false){
    const outer=node('article','slide-card'+(selected===slide.index&&!importMode?' selected':''));
    outer.dataset.index=String(slide.index);
    if(slide.hidden)outer.classList.add('is-hidden');
    if(importMode){
      const pick=node('label','import-pick');const check=document.createElement('input');
      check.type='checkbox';check.checked=importSelected.has(slide.index);
      check.addEventListener('change',()=>{if(check.checked)importSelected.add(slide.index);else importSelected.delete(slide.index);});
      pick.append(check,document.createTextNode(` ${slide.index+1}. ${slide.title}`));outer.appendChild(pick);
      const preview=createPreview(slide);
      preview.addEventListener('click',()=>{check.checked=!check.checked;check.dispatchEvent(new Event('change'));});
      outer.appendChild(preview);return outer;
    }
    outer.draggable=true;
    outer.addEventListener('dragstart',e=>{dragged=slide.index;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(slide.index));});
    outer.addEventListener('dragover',e=>{e.preventDefault();outer.classList.add('drag-target');e.dataTransfer.dropEffect='move';});
    outer.addEventListener('dragleave',()=>outer.classList.remove('drag-target'));
    outer.addEventListener('drop',e=>{
      e.preventDefault();outer.classList.remove('drag-target');
      const from=dragged==null?Number(e.dataTransfer.getData('text/plain')):dragged;
      dragged=null;if(Number.isInteger(from)&&from!==slide.index)post('move',{from,before:slide.index});
    });
    outer.addEventListener('dragend',()=>{dragged=null;document.querySelectorAll('.drag-target').forEach(el=>el.classList.remove('drag-target'));});
    const display=node('button','preview-button');display.type='button';display.title='Jump to this slide in the Markdown editor';
    display.appendChild(createPreview(slide));display.addEventListener('click',()=>post('navigate',{index:slide.index}));
    outer.appendChild(display);
    const footer=node('div','card-footer');
    const title=node('div','slide-name',`${slide.index+1}. ${slide.title||'Untitled'}`);
    footer.appendChild(title);
    const flags=node('div','flags');if(slide.level===1)flags.appendChild(node('span','flag','§ Section'));
    if(slide.hasNotes)flags.appendChild(node('span','flag','Notes'));
    if(slide.hasTodo)flags.appendChild(node('span','flag','TODO'));
    if(slide.hidden)flags.appendChild(node('span','flag','Hidden'));
    footer.appendChild(flags);outer.appendChild(footer);
    const actions=node('div','card-actions');
    actions.appendChild(actionButton('↑','Move slide or section up',()=>post('move',{from:slide.index,before:Math.max(0,slide.index-1)})));
    actions.appendChild(actionButton('↓','Move slide or section down',()=>{
      const current=items[slide.index];
      let before=slide.index+2;
      if(current?.level===1){let end=slide.index+1;while(end<items.length&&items[end].level!==1)end++;
        if(end>=items.length)return;
        before=end+1;while(before<items.length&&items[before].level!==1)before++;
      }
      post('move',{from:slide.index,before:Math.min(items.length,before)});
    }));
    actions.appendChild(actionButton('＋','Insert slide after this slide',()=>post('new',{index:slide.index})));
    actions.appendChild(actionButton('⧉','Duplicate slide',()=>post('duplicate',{index:slide.index})));
    actions.appendChild(actionButton('◉','Cycle visibility: visible / hidden / uncounted',()=>post('hide',{index:slide.index})));
    actions.appendChild(actionButton('✕','Delete slide or whole section',()=>post('delete',{index:slide.index})));
    outer.appendChild(actions);
    return outer;
  }
  function draw(){
    const q=search.value.trim().toLowerCase();const matching=items.filter(s=>!q||`${s.title} ${s.preview}`.toLowerCase().includes(q));
    grid.replaceChildren(...matching.map(s=>card(s)));
    counter.textContent=`${matching.length} / ${items.length} slides`;
  }
  function drawImport(){importGrid.replaceChildren(...importItems.map(s=>card(s,true)));}
  function setStatus(message,kind=''){status.textContent=message;status.dataset.kind=kind;}
  document.getElementById('newSlide').addEventListener('click',()=>post('new',{index:items.length-1}));
  document.getElementById('importSlide').addEventListener('click',()=>post('import'));
  document.getElementById('openDesigner').addEventListener('click',()=>post('openDesigner'));
  document.getElementById('closeImport').addEventListener('click',closeImport);
  document.getElementById('cancelImport').addEventListener('click',closeImport);
  document.getElementById('confirmImport').addEventListener('click',()=>{
    if(!importSelected.size){setStatus('Select at least one slide to import.','error');return;}
    post('confirmImport',{indices:[...importSelected].sort((a,b)=>a-b),index:items.length-1});
  });
  modal.addEventListener('click',e=>{if(e.target===modal)closeImport();});
  function closeImport(){modal.classList.add('hidden');importSelected.clear();post('cancelImport');}
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.classList.contains('hidden'))closeImport();});
  search.addEventListener('input',draw);
  window.addEventListener('message',event=>{
    const msg=event.data;if(!msg||!msg.type)return;
    if(msg.type==='slides'){
      version=msg.version;items=msg.items||[];document.getElementById('fileName').textContent=msg.file||'';
      setStatus('');draw();return;
    }
    if(msg.type==='select'){selected=msg.index;draw();const el=grid.querySelector(`[data-index="${selected}"]`);el?.scrollIntoView({block:'nearest'});return;}
    if(msg.type==='importOptions'){
      importItems=msg.items||[];importSelected.clear();modal.classList.remove('hidden');drawImport();setStatus(`Import from ${msg.source}`);return;
    }
    if(msg.type==='importComplete'){modal.classList.add('hidden');importSelected.clear();setStatus('Slides imported. Save the .qmd document when ready.');return;}
    if(msg.type==='error'){setStatus(msg.message,'error');return;}
  });
  post('ready');
  return {refresh:draw};
  }
  window.QSDOverview={init};
  if(document.body.dataset.overviewStandalone==='true') {
    const vscode=acquireVsCodeApi();
    init(msg=>vscode.postMessage(msg));
  }
})();
