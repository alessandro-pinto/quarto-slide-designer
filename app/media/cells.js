/* global acquireVsCodeApi, QSDOverview, QSDRich, QSDMath, QSDTables */
'use strict';
(()=>{
  const vscode=acquireVsCodeApi();
  const root=document.getElementById('cells');
  const info=document.getElementById('cellStatus');
  const overview=document.getElementById('overviewLayer');
  const propsLayer=document.getElementById('propertiesLayer');
  const fields=document.getElementById('propertiesFields');
  let cells=[],slides=[],version=-1,activeKey='',propertiesKey='',lastKey='',requestedFocus=null;
  const pending=new Map(),pendingTitles=new Map(),inFlight=new Map();
  const pendingBase=new Map(),pendingTitleBase=new Map();
  const pendingOriginal=new Map(),pendingTitleOriginal=new Map();
  let propertiesVersion=-1;
  const post=(type,payload={})=>vscode.postMessage({type,version,...payload});
  const node=(tag,cls,text)=>{
    const el=document.createElement(tag);if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;return el;
  };
  function button(text,cls,action){const b=node('button',cls,text);b.type='button';b.addEventListener('click',action);return b;}
  function status(text,error=false){info.textContent=text;info.classList.toggle('error',error);}
  function grow(field){field.style.height='auto';field.style.height=Math.max(48,Math.min(field.scrollHeight+4,600))+'px';}
  function isEdited(c){return pending.has(c.key)||pendingTitles.has(c.key);}
  function stage(c,content,title=false){
    const store=title?pendingTitles:pending;
    if(!store.has(c.key)){
      if(title){pendingTitleBase.set(c.key,version);pendingTitleOriginal.set(c.key,c.title);}
      else{pendingBase.set(c.key,version);pendingOriginal.set(c.key,c.content);}
    }
    store.set(c.key,content);
    // Reopen With can dispose this webview without firing a DOM blur.
    // The host holds the latest field value until Apply, discard or close.
    post('stageCell',{key:c.key,kind:c.kind,field:title?'cellTitle':'cellContent',content,
      original:(title?pendingTitleOriginal:pendingOriginal).get(c.key),
      version:(title?pendingTitleBase:pendingBase).get(c.key)});
  }
  function save(c,title=false){
    const store=title?pendingTitles:pending;
    const base=title?pendingTitleBase:pendingBase;
    if(!store.has(c.key)||inFlight.has(c.key))return;
    if(base.get(c.key)!==version){
      status('The .qmd changed while you were editing. Your text is retained; discard or review the cell before applying.',true);
      return;
    }
    inFlight.set(c.key,store.get(c.key));
    post(title?'cellTitle':'cellContent',{key:c.key,kind:c.kind,content:store.get(c.key),
      original:(title?pendingTitleOriginal:pendingOriginal).get(c.key)});
    status(`Applying ${c.heading.toLowerCase()}…`);
  }
  function contentInput(c,multiline=true){
    const value=pending.get(c.key)??c.content??'';
    const field=multiline?node('textarea','cell-input'):node('input','cell-input single');
    if(multiline){field.rows=Math.min(10,Math.max(2,value.split('\n').length+1));field.spellcheck=true;}
    field.value=value;field.dataset.cellkey=c.key;field.dataset.field='content';
    field.addEventListener('focus',()=>{activeKey=c.key;lastKey=c.key;});
    field.addEventListener('input',()=>{
      stage(c,field.value);status('Unsaved cell edits · Click Apply or leave the cell');
      if(multiline)grow(field);
    });
    field.addEventListener('blur',()=>{if(pending.has(c.key))save(c);});
    field.addEventListener('keydown',e=>{
      if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();save(c);field.blur();}
      if(e.key==='Escape'){field.blur();}
      if(e.key==='/' && !e.metaKey && !e.ctrlKey && !e.altKey && !field.value.trim()){
        e.preventDefault();openInsertMenu(c.slideIndex);
      }
    });
    if(multiline)requestAnimationFrame(()=>{if(field.isConnected)grow(field);});
    return field;
  }
  function richInput(c){
    const value=pending.get(c.key)??c.content??'';
    const field=QSDRich.create(value,c.inlinePrefixStyle||'',()=>{
      stage(c,QSDRich.serialize(field));
      status('Unsaved rich-text edits · Click Apply or leave the cell');
    });
    field.dataset.cellkey=c.key;field.dataset.field='content';
    field.addEventListener('focus',()=>{activeKey=c.key;lastKey=c.key;});
    field.addEventListener('blur',()=>{if(pending.has(c.key))save(c);});
    field.addEventListener('keydown',e=>{
      if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();save(c);field.blur();}
      if(e.key==='Escape'){field.blur();}
    });
    QSDMath.attachInline(field,()=>{
      stage(c,QSDRich.serialize(field));
      status('Unsaved LaTeX edit · Click Apply or leave the cell');
    });
    return field;
  }
  function editableContent(c){
    const text=pending.get(c.key)??c.content??'';
    if((c.kind==='table'||c.kind==='markdown'||c.kind==='textbox'||c.kind==='card')&&QSDTables.parse(text))return tableInput(c);
    if(c.kind==='math')return mathInput(c);
    if(['textbox','markdown','card','callout','notes','todo'].includes(c.kind)&&QSDRich.eligible(text))
      return richInput(c);
    return contentInput(c,true);
  }
  // The table grid is a view of the native Markdown pipe table, not a second data model.
  // Edits are held locally until Apply/blur, then written through the same versioned WorkspaceEdit.
  function tableInput(c){
    const original=pending.get(c.key)??c.content??'';
    const parsed=QSDTables.parse(original);
    if(!parsed)return contentInput(c,true);
    const model={headers:[...parsed.headers],alignments:[...parsed.alignments],rows:parsed.rows.map(r=>[...r])};
    const wrapper=node('div','table-cell-editor');wrapper.dataset.cellkey=c.key;
    const controls=node('div','table-controls');
    const gridHost=node('div','table-scroll');
    const write=()=>{
      stage(c,QSDTables.serialize(model));
      status('Unsaved table changes · Click Apply or leave the table');
    };
    function renderGrid(focusRow=-1,focusCol=-1){
      const table=node('table','editable-markdown-table');
      const head=node('thead');const tr=node('tr');
      for(let column=0;column<model.headers.length;column++){
        const th=node('th');const input=node('input','table-input');input.value=model.headers[column];input.placeholder=`Column ${column+1}`;
        input.dataset.cellkey=c.key;input.dataset.field='content';
        input.setAttribute('aria-label',`Column ${column+1} heading`);
        input.addEventListener('input',()=>{model.headers[column]=input.value;write();});
        th.append(input);
        const select=node('select','table-alignment');
        for(const [value,label] of [['default','Default'],['left','Left'],['center','Center'],['right','Right']]){
          const opt=node('option','',label);opt.value=value;if(value===model.alignments[column])opt.selected=true;select.append(opt);
        }
        select.setAttribute('aria-label',`Column ${column+1} alignment`);
        select.addEventListener('change',()=>{model.alignments[column]=select.value;write();});
        th.append(select);tr.append(th);
      }
      head.append(tr);table.append(head);
      const tbody=node('tbody');
      model.rows.forEach((row,ri)=>{
        const tr=node('tr');
        row.forEach((value,ci)=>{
          const td=node('td');const input=node('input','table-input');input.value=value;
          input.dataset.cellkey=c.key;input.dataset.field='content';
          input.dataset.row=String(ri);input.dataset.col=String(ci);
          input.setAttribute('aria-label',`Row ${ri+1}, column ${ci+1}`);
          input.addEventListener('input',()=>{model.rows[ri][ci]=input.value;write();});
          td.append(input);
          if(/\$[^$]+\$|\\\([^)]*\\\)/.test(value)){
            const math=node('div','table-math-preview',value);math.title='Math preview; edit LaTeX in the field above';td.append(math);
          }
          tr.append(td);
        });
        const action=node('td','table-row-action');action.append(button('−','table-small-button',()=>{
          model.rows.splice(ri,1);write();renderGrid(Math.max(0,ri-1),0);
        }));tr.append(action);tbody.append(tr);
      });
      table.append(tbody);gridHost.replaceChildren(table);
      QSDMath.typeset(gridHost);
      if(focusRow>=0){
        const target=gridHost.querySelector(`[data-row="${focusRow}"][data-col="${focusCol}"]`);
        target?.focus();
      }
    }
    controls.append(
      button('＋ Row','table-control',()=>{model.rows.push(Array(model.headers.length).fill(''));write();renderGrid(model.rows.length-1,0);}),
      button('＋ Column','table-control',()=>{
        if(model.headers.length>=30){status('Maximum 30 columns.',true);return;}
        model.headers.push('New column');model.alignments.push('default');model.rows.forEach(r=>r.push(''));
        write();renderGrid();
      }),
      button('− Last column','table-control',()=>{
        if(model.headers.length<=2){status('A table needs at least two columns.',true);return;}
        model.headers.pop();model.alignments.pop();model.rows.forEach(r=>r.pop());write();renderGrid();
      })
    );
    wrapper.append(controls,gridHost,node('p','hint-note','Edit cells directly. Use the alignment menus for each column. Apply saves as a native Quarto Markdown table.'));
    wrapper.addEventListener('focusin',()=>{activeKey=c.key;lastKey=c.key;});
    wrapper.addEventListener('focusout',()=>setTimeout(()=>{
      if(!wrapper.contains(document.activeElement)&&pending.has(c.key))save(c);
    },0));
    wrapper.addEventListener('keydown',e=>{
      if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();save(c);}
    });
    renderGrid();return wrapper;
  }
  function mathInput(c){
    const wrap=node('div','math-cell-editor');const current=pending.get(c.key)??c.content??'';
    const preview=node('div','cell-math-preview',current);
    preview.setAttribute('aria-label','Rendered mathematical expression');
    const edit=button('✎ Edit LaTeX','math-edit-button',()=>{
      textarea.classList.toggle('hidden');
      edit.textContent=textarea.classList.contains('hidden')?'✎ Edit LaTeX':'Hide LaTeX editor';
      if(!textarea.classList.contains('hidden'))textarea.focus();
    });
    const textarea=contentInput(c,true);textarea.classList.add('hidden');
    let renderTimer;
    textarea.addEventListener('input',()=>{
      clearTimeout(renderTimer);
      renderTimer=setTimeout(()=>{
        preview.textContent=textarea.value;
        QSDMath.typeset(preview);
      },200);
    });
    wrap.append(preview,edit,textarea,node('p','hint-note','Preview renders with MathJax. Click Edit LaTeX to change the source; the Quarto math markup is preserved.'));
    return wrap;
  }
  function cellCard(c){
    const article=node('article','cell-card');article.dataset.cellkey=c.key;
    article.classList.add('kind-'+c.kind);
    if(isEdited(c))article.classList.add('modified');
    const header=node('div','cell-card-header');
    const left=node('div','cell-card-name');
    const glyph={table:'▦',heading:'§',section:'§',textbox:'T',markdown:'¶',card:'▤',notes:'✎',todo:'☐',drawio:'⬡',chart:'▥',image:'▧',arrow:'⇢',shape:'▭',math:'∑',callout:'!',columns:'▥',preamble:'⚙'}[c.kind]||'▦';
    left.append(node('span','cell-glyph',glyph),node('strong','',({textbox:'Text box',markdown:'Markdown',callout:'Callout',drawio:'Draw.io diagram',chart:'Scientific chart',arrow:'Connector',math:'Math / equation',table:'Editable table',heading:'Slide title',section:'Section',todo:'TODO',preamble:'Document settings'}[c.kind]||c.heading)));
    if(c.id)left.append(node('span','cell-subtle',c.id));
    header.append(left);
    const actions=node('div','cell-actions');
    if(c.header){actions.append(button('⚙ Properties','icon-action',()=>openProperties(c)));}
    actions.append(button('↗ Source','icon-action',()=>post('openSource',{start:c.start})));
    if(!c.readOnly && !['chart','drawio','image'].includes(c.kind))actions.append(button('Apply','apply',()=>save(c)));
    if(isEdited(c))actions.append(button('Discard','icon-action',()=>{
      post('discardCell',{key:c.key});
      pending.delete(c.key);pendingTitles.delete(c.key);pendingBase.delete(c.key);pendingTitleBase.delete(c.key);pendingOriginal.delete(c.key);pendingTitleOriginal.delete(c.key);
      render();status('Local edit discarded; file unchanged.');
    }));
    header.append(actions);article.append(header);
    const body=node('div','cell-body');
    if(c.kind==='card'&&c.titleStart!==null){
      const titleInput=node('input','cell-input card-title');titleInput.placeholder='Card title';
      titleInput.value=pendingTitles.get(c.key)??c.title;
      titleInput.dataset.cellkey=c.key;titleInput.dataset.field='title';
      titleInput.addEventListener('focus',()=>{activeKey=c.key;lastKey=c.key;});
      titleInput.addEventListener('input',()=>{stage(c,titleInput.value,true);status('Unsaved card title');});
      titleInput.addEventListener('blur',()=>save(c,true));
      titleInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();save(c,true);titleInput.blur();}});
      body.append(node('label','field-caption','Title'),titleInput,node('label','field-caption','Body'));
    }
    if(['chart','drawio','image'].includes(c.kind)){
      const asset=c.kind==='chart'?c.chartSpec:c.image;
      const desc=node('div','asset-summary');
      desc.append(node('span','asset-icon',c.kind==='chart'?'▥':c.kind==='drawio'?'⬡':'▧'),node('span','asset-path',asset||'No linked asset'));
      if(asset)desc.append(button(c.kind==='chart'?'Chart settings':c.kind==='drawio'?'Edit Draw.io':'Open image','asset-button',()=>post('openAsset',{path:asset})));
      if(c.kind==='chart'){
        const csv=node('div','csv-source');
        csv.append(node('span','field-caption','CSV data source'),node('span','csv-path',c.csvFile||'No CSV assigned'));
        csv.append(button('Browse CSV','asset-button',()=>post('chartCsv',{key:c.key,action:'browse'})),
          button(c.csvFile?'Edit CSV':'Create & Edit CSV','asset-button primary',()=>post('chartCsv',{key:c.key,action:'edit'})));
        if(c.csvError)csv.append(node('p','cell-warning',c.csvError));
        if(c.csvColumns?.length)csv.append(node('small','csv-columns','Columns: '+c.csvColumns.join(', ')));
        body.append(csv);
      }else body.append(button('Browse / Replace','asset-button',()=>post('pickAsset',{key:c.key})));
      body.append(desc);
      if(c.previewUri){const preview=node('img','cell-asset-preview');preview.src=c.previewUri;preview.alt=c.kind==='chart'?'Chart preview':c.kind==='drawio'?'Diagram preview':'Linked image preview';preview.loading='lazy';body.append(preview);}
      body.append(node('p','hint-note',c.kind==='chart'?'Edit the CSV to change values; save it to regenerate the chart SVG. Use Designer for appearance and positioning.':'Linked assets remain in Quarto. Use Designer to adjust placement.'));
    }else if(c.readOnly){
      body.append(node('p','hint-note',c.kind==='arrow'?'Connector geometry and line style are available under Properties.':'Drawing properties are available under Properties.'));
    }else{
      if(c.kind==='preamble'){
        const details=node('details','preamble-details');const summary=node('summary','', 'Edit YAML front matter and document settings');
        details.append(summary,contentInput(c));body.append(details);
      }else {
        if(c.kind==='heading'||c.kind==='section')body.append(contentInput(c,false));
        else body.append(editableContent(c));
      }
    }
    article.append(body);
    return article;
  }
  function render(){
    const focused=document.activeElement;
    const key=focused?.dataset?.cellkey;
    const field=focused?.dataset?.field;
    const start=Number.isInteger(focused?.selectionStart)?focused.selectionStart:0;
    const end=Number.isInteger(focused?.selectionEnd)?focused.selectionEnd:start;
    const scrollY=window.scrollY;
    const frag=document.createDocumentFragment();
    const preamble=cells.filter(c=>c.slideIndex===-1);
    for(const c of preamble)frag.append(cellCard(c));
    for(const slide of slides){
      const section=node('section','slide-section');section.dataset.slide=String(slide.index);
      const heading=node('div','slide-divider');
      heading.append(node('span','slide-number',`${slide.index+1}`),node('strong','',slide.title||'Untitled'));
      if(slide.level===1)heading.append(node('span','section-flag','§ Section'));
      if(slide.hidden)heading.append(node('span','hidden-flag','Hidden'));
      heading.append(button('＋ Cell','add-cell',()=>openInsertMenu(slide.index)));
      section.append(heading);
      for(const c of cells.filter(c=>c.slideIndex===slide.index))section.append(cellCard(c));
      frag.append(section);
    }
    root.replaceChildren(frag);
    QSDMath.typeset(root);
    if(key){
      const target=[...root.querySelectorAll('[data-cellkey]')].find(el=>el.dataset.cellkey===key&&el.dataset.field===field);
      if(target?.focus){target.focus({preventScroll:true});if(target.value!==undefined)target.setSelectionRange?.(Math.min(start,target.value.length),Math.min(end,target.value.length));}
    }
    if(!requestedFocus)window.scrollTo(0,scrollY);
    else{jump(requestedFocus);requestedFocus=null;}
  }
  function jump(index){
    overview.classList.add('hidden');
    const section=[...root.querySelectorAll('.slide-section')].find(s=>Number(s.dataset.slide)===index);
    if(section){section.scrollIntoView({behavior:'smooth',block:'start'});
      section.classList.add('jump-highlight');setTimeout(()=>section.classList.remove('jump-highlight'),1100);
      section.querySelector('[data-field="content"]')?.focus({preventScroll:true});}
  }
  const cardPresetColors = [
    ['Red','#c80000'],
    ['Dark Red','#8b0000'],
    ['Blue','#275cd7'],
    ['Dark Blue','#1f4e79'],
    ['Teal','#0f766e'],
    ['Green','#147e3b'],
    ['Orange','#d97706'],
    ['Gold','#b8860b'],
    ['Purple','#7c3aed'],
    ['Gray','#6b7280'],
    ['Dark Gray','#374151'],
    ['Black','#111827'],
    ['White','#ffffff'],
    ['Light Gray','#f1f5f9'],
    ['Light Blue','#e8f2fe'],
    ['Light Green','#eaf7ef'],
    ['Light Gold','#fff6db']
  ];
  const propList=[
    ['left','X / left','px'],['top','Y / top','px'],['width','Width','px'],['height','Height','px'],
    ['font-size','Font size','px'],['color','Text / stroke color','CSS color'],['background-color','Fill / background','CSS color'],
    ['opacity','Opacity','0–1'],['border-color','Border color','CSS color'],['z-index','Layer order','number'],['text-align','Text alignment','left / center / right']
  ];
  function openProperties(c){
    if(!c?.header){status('This Markdown cell has no object properties. Use Source for raw Quarto markup.');return;}
    activeKey=c.key;propertiesKey=c.key;propertiesVersion=version;
    document.getElementById('propertiesTitle').textContent=`${c.heading} properties`;
    fields.replaceChildren();
    if(c.kind==='callout'){
      const wrap=node('label','property-item');wrap.append(node('span','', 'Callout title'));
      const inp=node('input');inp.name='title';inp.value=(c.title||'');wrap.append(inp);fields.append(wrap);
    }
    const properties=c.kind==='card'
      ? [...propList,['--qsd-card-heading-color','Card heading color','CSS color']]
      : propList;
    for(const [name,label,placeholder] of properties){
      const wrap=node('label','property-item');wrap.append(node('span','',label));
      const inp=node('input');inp.name=name;inp.value=c.style?.[name]??'';inp.placeholder=placeholder;
      if(c.kind==='card'&&['background-color','--qsd-card-heading-color'].includes(name)){
        const select=node('select','card-preset-picker');select.setAttribute('aria-label',`${label} preset`);
        const defaultOption=node('option','', 'Default / no override');defaultOption.value='default';select.append(defaultOption);
        cardPresetColors.forEach(([title,hex])=>{const opt=node('option','',`● ${title} · ${hex.toUpperCase()}`);opt.value=hex;opt.style.color=hex;select.append(opt);});
        const custom=node('option','', 'Custom color…');custom.value='custom';select.append(custom);
        select.value=cardPresetColors.some(([,hex])=>hex===inp.value.toLowerCase())?inp.value.toLowerCase():(inp.value?'custom':'default');
        select.addEventListener('change',()=>{if(select.value!=='custom')inp.value=select.value==='default'?'':select.value;});
        inp.addEventListener('input',()=>{select.value='custom';});
        wrap.append(select);
      }
      wrap.append(inp);fields.append(wrap);
    }
    const fragment=node('label','property-item');fragment.append(node('span','', 'Fragment order'));
    const inp=node('input');inp.name='fragment-index';inp.value=c.fragment||'';inp.placeholder='Optional';fragment.append(inp);fields.append(fragment);
    document.getElementById('rawHeader').value=c.header;
    document.querySelector('.properties-dialog details').open=false;
    propsLayer.classList.remove('hidden');fields.querySelector('input')?.focus();
  }
  function closeProps(){propsLayer.classList.add('hidden');propertiesKey='';}
  function applyProps(){
    const c=cells.find(c=>c.key===propertiesKey);if(!c){closeProps();return;}
    const changes={};
    for(const [name] of [...propList,...(c.kind==='card'?[['--qsd-card-heading-color']]:[])]){const el=[...fields.querySelectorAll('input')].find(i=>i.name===name);changes[name]=el?.value??'';}
    const attrs={style:changes,'fragment-index':([...fields.querySelectorAll('input')].find(i=>i.name==='fragment-index')?.value||'')};
    const titleField=[...fields.querySelectorAll('input')].find(i=>i.name==='title');if(titleField)attrs.title=titleField.value;
    const advanced=document.querySelector('.properties-dialog details');
    if(advanced.open){attrs.rawHeader=document.getElementById('rawHeader').value;delete attrs.style;delete attrs['fragment-index'];delete attrs.title;}
    vscode.postMessage({type:'cellProperties',version:propertiesVersion,key:c.key,properties:attrs});
    closeProps();status('Applying properties…');
  }
  const insertMenu=document.createElement('div');insertMenu.className='insert-menu hidden';insertMenu.setAttribute('role','menu');document.body.append(insertMenu);
  const insertItems=[['Overview','overview'],['New slide','newslide'],['Section','section'],['Text box','textbox'],['Markdown','markdown'],['Table','table'],['Card','card'],['Notes','notes'],['TODO','todo'],['Equation','equation'],['Image','image'],['Chart','chart'],['Draw.io diagram','drawio']];
  let insertSlide=0;
  function openInsertMenu(slideIndex){
    insertSlide=slideIndex;
    insertMenu.replaceChildren(node('div','insert-title','Insert cell or open Overview'));
    insertItems.forEach(([name,kind])=>insertMenu.append(button(name,'insert-choice',()=>{
      insertMenu.classList.add('hidden');
      if(kind==='overview')showOverview();
      else post('insertCell',{slideIndex:insertSlide,kind});
    })));
    insertMenu.classList.remove('hidden');insertMenu.scrollIntoView({block:'nearest'});
  }
  function showOverview(){
    if(pending.size||pendingTitles.size){status('Apply pending cell edits before rearranging slides.',true);return;}
    insertMenu.classList.add('hidden');overview.classList.remove('hidden');document.getElementById('slideSearch').focus();
  }
  function closeOverview(){overview.classList.add('hidden');}
  document.getElementById('overviewButton').addEventListener('click',showOverview);
  document.getElementById('closeOverview').addEventListener('click',closeOverview);
  document.getElementById('designerButton').addEventListener('click',()=>post('openDesigner'));
  document.getElementById('sourceButton').addEventListener('click',()=>post('openSource'));
  document.getElementById('closeProperties').addEventListener('click',closeProps);
  document.getElementById('cancelProperties').addEventListener('click',closeProps);
  document.getElementById('applyProperties').addEventListener('click',applyProps);
  propsLayer.addEventListener('click',e=>{if(e.target===propsLayer)closeProps();});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(!propsLayer.classList.contains('hidden'))closeProps();
      else if(!document.getElementById('importOverlay').classList.contains('hidden'))return;
      else if(!overview.classList.contains('hidden'))closeOverview();
      else insertMenu.classList.add('hidden');
    }
    if((e.metaKey||e.ctrlKey)&&e.altKey&&e.key.toLowerCase()==='o'){e.preventDefault();showOverview();}
    if((e.metaKey||e.ctrlKey)&&e.altKey&&e.key.toLowerCase()==='p'){
      e.preventDefault();const c=cells.find(c=>c.key===(document.activeElement?.dataset?.cellkey||activeKey||lastKey));if(c)openProperties(c);
    }
    if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){
      const key=document.activeElement?.dataset?.cellkey;
      const c=cells.find(c=>c.key===key);if(c)save(c,document.activeElement.dataset.field==='title');
    }
  });
  QSDOverview.init(msg=>vscode.postMessage(msg));
  window.addEventListener('message',event=>{
    const msg=event.data;if(!msg?.type)return;
    if(msg.type==='cells'){
      if(msg.version<version)return;
      version=msg.version;cells=msg.cells||[];slides=msg.slides||[];
      // Independent edits from Designer or Markdown should not make a text
      // cell permanently stale. Only rebase pending input when this exact
      // cell's original content is unchanged. A true same-cell conflict stays
      // protected; stable object IDs survive insertions earlier in the slide.
      for(const [key,original] of pendingOriginal){
        const fresh=cells.find(c=>c.key===key);
        if(fresh&&fresh.content===original)pendingBase.set(key,version);
      }
      for(const [key,original] of pendingTitleOriginal){
        const fresh=cells.find(c=>c.key===key);
        if(fresh&&fresh.title===original)pendingTitleBase.set(key,version);
      }

      document.getElementById('fileLabel').textContent=msg.filename||'';
      if(!inFlight.size&&!pending.size&&!pendingTitles.size)status(msg.dirty?'Modified · Save with Ctrl/Cmd+S':'Synchronized with .qmd');
      render();
      if([...pendingBase.values(),...pendingTitleBase.values()].some(v=>v!==version))
        status('The document changed while you were editing a cell. Your text is retained; review or discard before applying.',true);
      // A card can have two separately editable fields. Apply the second
      // change after receiving the first edit's new document version.
      for(const c of cells){
        if(inFlight.has(c.key))continue;
        if(pendingTitles.has(c.key)&&document.activeElement?.dataset?.cellkey!==c.key){save(c,true);break;}
        if(pending.has(c.key)&&document.activeElement?.dataset?.cellkey!==c.key){save(c);break;}
      }
    }
    if(msg.type==='cellSaved'){
      const sent=inFlight.get(msg.key);
      inFlight.delete(msg.key);
      if(msg.field==='cellTitle'||msg.field==='cellContent'){
        const title=msg.field==='cellTitle';
        const store=title?pendingTitles:pending,base=title?pendingTitleBase:pendingBase;
        const original=title?pendingTitleOriginal:pendingOriginal;
        if(store.get(msg.key)===sent){
          store.delete(msg.key);base.delete(msg.key);original.delete(msg.key);
        }else if(store.has(msg.key)){
          // More typing arrived while the previous value was saving.
          original.set(msg.key,sent);
        }
      }
      status(msg.diskSaved?'Cell updated and saved to .qmd':'Cell updated in VS Code. Use File > Save.',!msg.diskSaved);
    }
    if(msg.type==='assetUpdated'){status(msg.message||'Linked asset updated');}
    if(msg.type==='assetError'){status(msg.message||'Linked asset update failed',true);}
    if(msg.type==='cellError'){
      inFlight.delete(msg.key);status(msg.message||'Cell update failed.',true);
    }
    if(msg.type==='navigateCellSlide')jump(msg.index);
    if(msg.type==='openOverview')showOverview();
  });
  post('cellReady');
})();
