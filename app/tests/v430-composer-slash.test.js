'use strict';
const assert=require('node:assert/strict');
const {registerSlashCommands,SLASH_ITEMS,completionPrefix}=require('../composerCommands');
assert.equal(SLASH_ITEMS[0].label,'Overview');
for(const label of ['New slide','Text box','Chart','Draw.io diagram','Two columns','Card','Equation','Definition','Speaker notes','TODO','Citation'])
  assert(SLASH_ITEMS.some(s=>s.label===label),`Missing /${label}`);
let provider;
const handlers=new Map();
class Range{constructor(a,b,c,d){this.start={line:a,character:b};this.end={line:c,character:d};}}
class CompletionItem{constructor(label,kind){this.label=label;this.kind=kind;}}
class SnippetString{constructor(value){this.value=value;}}
const vscode={Range,CompletionItem,SnippetString,CompletionItemKind:{Module:5,Snippet:15},
 languages:{registerCompletionItemProvider(selectors,p,...triggers){provider=p;assert.deepEqual(triggers,['/']);return {dispose(){}};}},
 commands:{registerCommand(id,cb){handlers.set(id,cb);return {dispose(){}};}},window:{},workspace:{}};
registerSlashCommands(vscode,{subscriptions:[]},async()=>{});
assert(provider);
const mock=(text,name='presentation.qmd')=>({fileName:name,lineAt(){return{text:text.split('\n').at(-1)};},getText(){return text.slice(0,text.lastIndexOf('\n')+1);}});
const expected=completionPrefix(vscode,mock('## Slide\n//'),{line:1,character:2});
assert.deepEqual(expected,{start:0,text:'//'});
assert.equal(completionPrefix(vscode,mock('https://example.com/'),{line:0,character:20}),null);
assert.equal(completionPrefix(vscode,mock('```js\n/'),{line:1,character:1}),null);
const completions=provider.provideCompletionItems(mock('Text\n/'),{line:1,character:1});
assert.equal(completions[0].label,'Overview');
assert.equal(completions[0].insertText,'');
assert.equal(completions[0].command.command,'quartoSlideDesigner.v3.overview');
assert.equal(completions[1].insertText.value.includes('## ${1:Slide title}'),true);
const textbox=completions.find(c=>c.label==='Text box');
assert.match(textbox.insertText.value,/\.qsd-textbox/);
assert.match(textbox.insertText.value,/\$\{1:Start typing here\.\}/);
assert(completions.some(c=>c.command?.command==='quartoSlideDesigner.v3.insertChart'));
assert(completions.some(c=>c.command?.command==='quartoSlideDesigner.v3.insertDrawio'));
assert(handlers.has('quartoSlideDesigner.v3.overview'));
console.log('V4.3.0 native QMD slash completion, Overview priority, snippets and command routing passed');
