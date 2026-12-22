/* Bundled MathJax rendering with non-destructive source-backed inline math editing. */
/* global window, document */
'use strict';
window.QSDMath=(()=>{
  let sequence=Promise.resolve(),activePopup=null;
  function typeset(root){
    if(!root||!root.isConnected)return Promise.resolve();
    const targets=[];
    if(root.matches?.('[data-latex],.cell-math-preview,.table-math-preview'))targets.push(root);
    if(root.querySelectorAll)targets.push(...root.querySelectorAll('[data-latex],.cell-math-preview,.table-math-preview'));
    if(!targets.length)return Promise.resolve();
    const work=async()=>{
      const mj=window.MathJax;if(!mj)return;
      try{
        if(mj.startup?.promise)await mj.startup.promise;
        const current=targets.filter(x=>x.isConnected);
        if(!current.length)return;
        if(typeof mj.typesetPromise==='function')await mj.typesetPromise(current);
        else mj.typeset?.(current);
      }catch(e){console.warn('Cell Editor MathJax:',e);}
    };
    sequence=sequence.then(work,work);return sequence;
  }
  function editInline(token,onUpdate){
    activePopup?.remove();
    const popup=document.createElement('div');popup.className='inline-math-popup';popup.setAttribute('role','dialog');popup.setAttribute('aria-label','Edit LaTeX');
    const title=document.createElement('label');title.textContent='Edit LaTeX (without delimiters)';popup.append(title);
    const input=document.createElement('input');const latex=token.dataset.latex||'';
    const delimiters=latex.startsWith('\\(')?['\\(','\\)']:['$','$'];
    input.value=latex.slice(delimiters[0].length,latex.length-delimiters[1].length);
    popup.append(input);
    const buttons=document.createElement('div');buttons.className='inline-math-buttons';
    const cancel=document.createElement('button');cancel.textContent='Cancel';
    const save=document.createElement('button');save.textContent='Apply';save.className='primary';
    const dismiss=()=>{popup.remove();if(activePopup===popup)activePopup=null;};
    cancel.addEventListener('click',dismiss);
    save.addEventListener('click',()=>{
      const next=delimiters[0]+input.value+delimiters[1];
      token.dataset.latex=next;token.textContent=next;
      onUpdate?.();dismiss();typeset(token);
    });
    input.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.preventDefault();dismiss();}
      if(e.key==='Enter'){e.preventDefault();save.click();}
    });
    buttons.append(cancel,save);popup.append(buttons);document.body.append(popup);
    const rect=token.getBoundingClientRect();
    popup.style.top=Math.max(8,Math.min(window.innerHeight-135,rect.bottom+8))+'px';
    popup.style.left=Math.max(8,Math.min(window.innerWidth-330,rect.left))+'px';
    activePopup=popup;input.focus();input.select();
  }
  function attachInline(editor,onUpdate){
    editor.addEventListener('dblclick',e=>{
      const el=e.target?.closest?.('[data-latex]');
      if(el&&editor.contains(el)){e.preventDefault();editInline(el,onUpdate);}
    });
  }
  return {typeset,attachInline};
})();
