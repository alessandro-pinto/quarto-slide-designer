/* Conservative Markdown-backed rich editor for simple cell text.
   Unsupported Quarto constructs remain in the original source textarea. */
/* global window, document */
'use strict';
window.QSDRich=(()=>{
  const palette={Navy:'#243b53',Blue:'#2563eb',Green:'#15803d',Red:'#b91c1c',Amber:'#b45309',Gray:'#64748b'};
  const classPalette={'dark-red':'#a52a2a',red:'#b91c1c',blue:'#2563eb',green:'#15803d',orange:'#b45309',gray:'#64748b'};
  function eligible(value){
    const s=String(value||'');
    // These constructs must not be normalized by a basic DOM editor.
    return s.length<15000&&!/(^|\n)\s*(?:#{1,6}\s|:{3,}|`{3,}|~{3,}|\|.*\||>\s|\$\$|!\[|<|\[[^\]]*\]\([^)]*\))/.test(s)
      && !/\[@|\{#|\{\.(?!qsd-color-)[A-Za-z0-9_-]+/.test(s);
  }
  function parseInline(source,target){
    const regex=/(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\$[^$\n]+\$|\\\([^\n]+?\\\)|\[[^\]\n]+\]\{\.qsd-color-[\w-]+\}|\[[^\]\n]+\]\{style="color:\s*#[0-9a-fA-F]{3,8};?"\})/g;
    let m,position=0;
    while((m=regex.exec(source))){
      if(m.index>position)target.append(document.createTextNode(source.slice(position,m.index)));
      const token=m[0];let el;
      if(token.startsWith('**')){el=document.createElement('strong');el.textContent=token.slice(2,-2);}
      else if(token.startsWith('*')){el=document.createElement('em');el.textContent=token.slice(1,-1);}
      else if(token.startsWith('$')||token.startsWith('\\(')){el=document.createElement('span');el.className='cell-math-token';el.dataset.latex=token;el.textContent=token;el.contentEditable='false';el.title='Double-click to edit LaTeX';}
      else {
        el=document.createElement('span');parseInline(token.slice(1,token.indexOf(']')),el);
        const q=token.match(/\.qsd-color-([\w-]+)/);
        if(q){el.dataset.quartoColor=q[1];el.style.color=classPalette[q[1]]||'';}
        else{const color=token.match(/color:\s*(#[0-9a-fA-F]{3,8})/);if(color)el.style.color=color[1];}
      }
      target.append(el);position=m.index+token.length;
    }
    if(position<source.length)target.append(document.createTextNode(source.slice(position)));
  }
  function populate(editor,markdown,initialColor){
    editor.replaceChildren();
    const lines=String(markdown).split('\n');
    lines.forEach((raw,i)=>{
      const line=document.createElement('div');line.className='rich-line';
      let body=raw;
      const list=raw.match(/^(\s*)([-*+] |\d+\. )/);
      if(list){body=raw.slice(list[0].length);line.dataset.listPrefix=list[0];line.classList.add('rich-list-line');}
      if(i===0&&initialColor){
        const span=document.createElement('span');span.dataset.originalColor='true';
        const k=initialColor.match(/\.qsd-color-([\w-]+)/)?.[1];
        if(k)span.style.color=classPalette[k]||'#a52a2a';
        parseInline(body,span);line.append(span);
      }else parseInline(body,line);
      if(!line.childNodes.length)line.append(document.createElement('br'));
      editor.append(line);
    });
  }
  function contentOf(el){
    if(el.nodeType===Node.TEXT_NODE)return el.textContent;
    if(el.nodeType!==Node.ELEMENT_NODE)return '';
    if(el.tagName==='BR')return '';
    if(el.dataset?.latex)return el.dataset.latex; // MathJax replaces descendants with SVG; never serialize its output.
    const children=[...el.childNodes].map(contentOf).join('');
    if(el.dataset?.originalColor==='true')return children;
    if(el.dataset?.quartoColor)return `[${children}]{.qsd-color-${el.dataset.quartoColor}}`;
    if(el.classList?.contains('cell-math-token'))return el.textContent;
    if(el.tagName==='STRONG'||el.tagName==='B')return `**${children}**`;
    if(el.tagName==='EM'||el.tagName==='I')return `*${children}*`;
    if(el.tagName==='SPAN'&&el.style?.color){
      const color=el.style.color;
      const norm=/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
      const hex=norm?'#'+norm.slice(1).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):color;
      return `[${children}]{style="color: ${hex};"}`;
    }
    return children;
  }
  function serialize(editor){
    return [...editor.childNodes].map((line)=>{
      if(line.nodeType===Node.TEXT_NODE)return line.textContent;
      if(line.nodeType!==Node.ELEMENT_NODE)return '';
      if(line.tagName==='BR')return '';
      const content=[...line.childNodes].map(contentOf).join('');
      return (line.dataset?.listPrefix||'')+content;
    }).join('\n');
  }
  let menu=null;
  function contextMenu(editor,event,onUpdate){
    event.preventDefault();
    if(menu)menu.remove();
    const selection=window.getSelection();
    if(!selection||selection.isCollapsed||!editor.contains(selection.anchorNode)||!editor.contains(selection.focusNode))return;
    const range=selection.getRangeAt(0).cloneRange();
    menu=document.createElement('div');menu.className='rich-color-menu';menu.setAttribute('role','menu');
    const header=document.createElement('div');header.className='rich-menu-heading';header.textContent='Selected text color';menu.append(header);
    Object.entries(palette).forEach(([label,color])=>{
      const b=document.createElement('button');b.type='button';b.textContent=label;b.style.setProperty('--swatch',color);
      b.addEventListener('mousedown',e=>e.preventDefault());
      b.addEventListener('click',()=>{
        try{
          // Restrict rich coloring to text within one paragraph. Users can
          // color multiple paragraphs separately without rewriting their structure.
          const first=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
          const last=range.endContainer.nodeType===1?range.endContainer:range.endContainer.parentElement;
          if(first.closest('.rich-line')!==last.closest('.rich-line'))throw new Error('Select text within one paragraph.');
          const span=document.createElement('span');span.style.color=color;
          span.append(range.extractContents());range.insertNode(span);
          onUpdate();editor.focus();
        }catch(err){window.alert(err.message);}
        menu?.remove();menu=null;
      });
      menu.append(b);
    });
    menu.style.left=Math.max(10,Math.min(window.innerWidth-230,event.clientX))+'px';
    menu.style.top=Math.max(10,Math.min(window.innerHeight-300,event.clientY))+'px';
    document.body.append(menu);
  }
  function create(markdown,initialColor,onChange){
    const editor=document.createElement('div');editor.className='cell-rich';editor.contentEditable='true';editor.spellcheck=true;
    editor.setAttribute('role','textbox');editor.setAttribute('aria-multiline','true');
    populate(editor,markdown,initialColor);
    editor.addEventListener('input',onChange);
    editor.addEventListener('keydown',e=>{
      if((e.metaKey||e.ctrlKey)&&['b','i'].includes(e.key.toLowerCase())){
        e.preventDefault();document.execCommand(e.key.toLowerCase()==='b'?'bold':'italic',false);onChange();
      }
    });
    editor.addEventListener('paste',e=>{
      e.preventDefault();document.execCommand('insertText',false,e.clipboardData?.getData('text/plain')||'');
    });
    editor.addEventListener('contextmenu',e=>contextMenu(editor,e,onChange));
    return editor;
  }
  return {eligible,create,serialize,populate};
})();
